<?php
// Piezas comunes de la API de Trinchera (rangos.php y cuentas.php): dónde está
// la base de datos, cómo se abre, la respuesta en JSON y los límites de uso.
// No se sirve sola (api/.htaccess la bloquea).
//
// Base de datos: sin configurar nada, una SQLite que se crea sola FUERA de
// public_html (junto a esa carpeta, donde la web no la puede servir):
// trinchera-rangos.sqlite (y trinchera-rangos-prueba.sqlite para …/prueba/).
// Para MySQL: `trinchera-config.php` fuera de public_html (ver rangos.php).
// En pruebas: variable de entorno TRINCHERA_DSN=sqlite:/ruta/base.db.

declare(strict_types=1);

// Los errores de PHP van al registro del servidor, nunca a la respuesta (que
// es JSON y la lee el juego; y un aviso con rutas del servidor no es para nadie)
ini_set('display_errors', '0');

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
// Qué copia de la API contesta (la pone herramientas/hostinger.sh al publicar):
// para comprobar desde fuera que producción sirve la suya y no la de desarrollo
if (is_file(__DIR__ . '/version.txt')) header('X-Trinchera-Api: ' . preg_replace('/[^A-Za-z0-9 .:_-]/', '', substr((string) @file_get_contents(__DIR__ . '/version.txt'), 0, 60)));

function responder(int $codigo, array $cuerpo): void {
    http_response_code($codigo);
    echo json_encode($cuerpo, JSON_UNESCAPED_UNICODE);
    exit;
}

// Cualquier fallo sin capturar responde JSON (el cliente siempre lee un
// mensaje): un duplicado por dos peticiones a la vez es un 409, lo demás un 500
set_exception_handler(function (Throwable $e): void {
    if ($e instanceof PDOException && str_starts_with((string) $e->getCode(), '23')) {
        responder(409, ['error' => 'Eso acaba de cambiar: vuelve a intentarlo.']);
    }
    error_log('[trinchera] ' . $e->getMessage());
    responder(500, ['error' => 'Algo ha fallado en el servidor. Inténtalo de nuevo.']);
});

function configuracion(): array {
    $dsn = getenv('TRINCHERA_DSN');
    if ($dsn) {
        return ['dsn' => $dsn, 'user' => null, 'pass' => null, 'sal' => getenv('TRINCHERA_SAL') ?: 'pruebas'];
    }
    foreach ([dirname(__DIR__, 2) . '/trinchera-config.php', dirname(__DIR__, 3) . '/trinchera-config.php'] as $ruta) {
        if (is_file($ruta)) {
            $c = require $ruta;
            if (is_array($c) && !empty($c['dsn'])) return $c + ['user' => null, 'pass' => null, 'sal' => ''];
        }
    }
    // Sin configuración: SQLite fuera de public_html
    $sqlite = ruta_sqlite();
    if ($sqlite && in_array('sqlite', PDO::getAvailableDrivers(), true)) {
        return ['dsn' => 'sqlite:' . $sqlite, 'user' => null, 'pass' => null, 'sal' => sal_local(dirname($sqlite)), 'sqlite' => true];
    }
    responder(503, ['error' => 'El servidor no tiene base de datos configurada.']);
}

/**
 * Dónde guardar la SQLite: en la carpeta que contiene public_html (fuera de
 * la web). Cada despliegue en una subcarpeta (p. ej. …/prueba/) tiene la suya.
 * null si no se encuentra public_html o no se puede escribir allí.
 */
function ruta_sqlite(): ?string {
    $dir = __DIR__;
    $sub = [];
    while ($dir !== dirname($dir)) {
        if (basename($dir) === 'public_html') {
            $fuera = dirname($dir);
            if (!is_writable($fuera)) return null;
            array_shift($sub); // la carpeta «api»
            // web/ es la copia publicada de producción (…/web/api/, que la
            // raíz sirve como /api/): su base de datos es la de la raíz
            if ($sub === ['web']) $sub = [];
            $sufijo = $sub ? '-' . preg_replace('/[^a-z0-9]+/', '-', strtolower(implode('-', array_reverse($sub)))) : '';
            return $fuera . '/trinchera-rangos' . $sufijo . '.sqlite';
        }
        $sub[] = basename($dir);
        $dir = dirname($dir);
    }
    return null;
}

/** Sal para los hashes (secretos e IP): se crea una vez, junto a la base de datos. */
function sal_local(string $dir): string {
    $ruta = $dir . '/trinchera-rangos.sal';
    $sal = is_file($ruta) ? trim((string) file_get_contents($ruta)) : '';
    if (strlen($sal) < 32) {
        $sal = bin2hex(random_bytes(32));
        @file_put_contents($ruta, $sal, LOCK_EX);
        @chmod($ruta, 0600);
    }
    return $sal;
}

/**
 * SQLite: las transacciones empiezan con BEGIN IMMEDIATE, que toma el cerrojo
 * de escritura al principio y espera (busy_timeout) si otro escribe. Una
 * transacción diferida que lee y después escribe falla al momento («database
 * is locked») si otra petición ha escrito entre medias.
 */
final class BdSqlite extends PDO {
    private bool $enTx = false;
    public function beginTransaction(): bool {
        $this->exec('BEGIN IMMEDIATE');
        return $this->enTx = true;
    }
    public function commit(): bool {
        $this->exec('COMMIT');
        $this->enTx = false;
        return true;
    }
    public function rollBack(): bool {
        $this->exec('ROLLBACK');
        $this->enTx = false;
        return true;
    }
    public function inTransaction(): bool {
        return $this->enTx;
    }
}

/**
 * La primera fila de una consulta (o false), cerrando el cursor: en SQLite un
 * cursor abierto mantiene la lectura y la siguiente escritura fallaría.
 */
function una(PDOStatement $st) {
    $f = $st->fetch();
    $st->closeCursor();
    return $f;
}

function conectar(array $c): PDO {
    try {
        $clase = str_starts_with((string) $c['dsn'], 'sqlite:') ? BdSqlite::class : PDO::class;
        $pdo = new $clase($c['dsn'], $c['user'], $c['pass'], [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
    } catch (Throwable $e) {
        responder(503, ['error' => 'No se puede abrir la base de datos.']);
    }
    $mysql = $pdo->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql';
    if (!$mysql) {
        // SQLite: varios lectores a la vez y espera corta si otro escribe
        $pdo->exec('PRAGMA journal_mode = WAL');
        $pdo->exec('PRAGMA busy_timeout = 3000');
    }
    // Límites de uso (de todas las API). `t` es la última vez que se tocó la
    // fila: las que llevan días sin usarse se borran (antes se quedaban para
    // siempre, una por cada conexión que hubiera pasado por aquí)
    $pdo->exec('CREATE TABLE IF NOT EXISTS limites (
        clave VARCHAR(80) PRIMARY KEY,
        ventana BIGINT NOT NULL,
        n INT NOT NULL,
        t BIGINT NOT NULL
    )');
    if (random_int(1, 300) === 1) purgar_limites($pdo);
    if (!$mysql) programar_copia($c);
    return $pdo;
}

// Copias de la base de datos: una al día y las dos últimas semanas
const COPIAS_QUE_QUEDAN = 14;
// Si una falla, cuánto se espera para volver a intentarlo
const COPIA_REINTENTO_S = 1800;

/**
 * Dónde van las copias de esta base de datos: [carpeta, nombre] (una carpeta
 * «trinchera-copias» junto a ella, fuera de la web), o null si no se copia
 * (MySQL, la de las salas en directo —se rehace sola— o las pruebas).
 */
function lugar_copias(array $c): ?array {
    if (empty($c['sqlite']) && !getenv('TRINCHERA_COPIAS')) return null;
    if (!preg_match('~^sqlite:(.+)/(trinchera-rangos(?:-[a-z0-9-]+)?)\.sqlite$~', (string) $c['dsn'], $m)) return null;
    return [$m[1] . '/trinchera-copias', $m[2]];
}

/** Las copias que hay de esta base de datos, de la más nueva a la más vieja (rutas). */
function copias_de(string $carpeta, string $nombre): array {
    $l = array_filter(glob("$carpeta/$nombre-*.sqlite") ?: [], fn($r) => (bool) preg_match('/^' . preg_quote($nombre, '/') . '-\d{4}-\d\d-\d\d\.sqlite$/', basename($r)));
    rsort($l);
    return array_values($l);
}

/** Para la página del dueño: qué copias hay y si la última falló. */
function estado_copias(array $c): array {
    $lugar = lugar_copias($c);
    if (!$lugar) return ['hechas' => [], 'fallo' => false, 'activas' => false];
    [$carpeta, $nombre] = $lugar;
    $hechas = array_map(fn($r) => ['dia' => substr(basename($r, '.sqlite'), -10), 'bytes' => (int) @filesize($r)], copias_de($carpeta, $nombre));
    return ['hechas' => $hechas, 'fallo' => is_file("$carpeta/$nombre.fallo"), 'activas' => true];
}

/**
 * La primera petición del día hace la copia, cuando ya ha contestado (no hace
 * falta una tarea programada en el servidor). Se copia con VACUUM INTO, que da
 * un archivo entero aunque otros estén escribiendo, y se comprueba antes de
 * darla por buena. Cómo se restaura: docs/copias.md.
 */
function programar_copia(array $c): void {
    $lugar = lugar_copias($c);
    if (!$lugar) return;
    [$carpeta, $nombre] = $lugar;
    $destino = "$carpeta/$nombre-" . gmdate('Y-m-d') . '.sqlite';
    $aviso = "$carpeta/$nombre.fallo";
    $hecha = is_file($destino);
    $fallo = !$hecha && is_file($aviso);
    // Para comprobar desde fuera, al publicar, que el servidor sabe hacerlas
    header('X-Trinchera-Copia: ' . ($hecha ? 'hecha' : ($fallo ? 'fallo' : 'pendiente')));
    if ($hecha || ($fallo && time() - (int) @filemtime($aviso) < COPIA_REINTENTO_S)) return;
    register_shutdown_function(function () use ($c, $carpeta, $nombre, $destino, $aviso): void {
        foreach (['fastcgi_finish_request', 'litespeed_finish_request'] as $f) if (function_exists($f)) $f();
        ignore_user_abort(true);
        $mascara = umask(0077);
        $parcial = "$destino.parcial";
        $cerrojo = null;
        try {
            if (!is_dir($carpeta)) @mkdir($carpeta, 0700);
            $cerrojo = @fopen("$carpeta/.$nombre.cerrojo", 'c');
            // (otra petición la está haciendo, o la acaba de hacer)
            if (!$cerrojo || !flock($cerrojo, LOCK_EX | LOCK_NB)) return;
            clearstatcache();
            if (is_file($destino)) return;
            @unlink($parcial);
            $opciones = [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC];
            $origen = new PDO((string) $c['dsn'], null, null, $opciones);
            $origen->exec('PRAGMA busy_timeout = 5000');
            $origen->exec('VACUUM INTO ' . $origen->quote($parcial));
            $copia = new PDO("sqlite:$parcial", null, null, $opciones);
            $bien = una($copia->query('PRAGMA quick_check(1)'));
            $copia = null;
            if (!$bien || reset($bien) !== 'ok') throw new RuntimeException('la copia no ha pasado la comprobación');
            chmod($parcial, 0600);
            if (!rename($parcial, $destino)) throw new RuntimeException('no se ha podido guardar la copia');
            // La sal va con las copias: sin ella no valdrían ni las sesiones ni los secretos
            $sal = dirname($carpeta) . '/trinchera-rangos.sal';
            if (is_file($sal)) @copy($sal, "$carpeta/trinchera-rangos.sal");
            foreach (array_slice(copias_de($carpeta, $nombre), COPIAS_QUE_QUEDAN) as $vieja) @unlink($vieja);
            @unlink($aviso);
        } catch (Throwable $e) {
            error_log('[trinchera] copia: ' . $e->getMessage());
            @unlink($parcial);
            @touch($aviso);
        } finally {
            if ($cerrojo) fclose($cerrojo);
            umask($mascara);
        }
    });
}

/** Borra los límites que llevan días sin usarse (una petición de cada 300 pasa por aquí). */
function purgar_limites(PDO $pdo): void {
    $pdo->prepare('DELETE FROM limites WHERE t < ?')->execute([time() - LIMITE_VIDA_S]);
    // (la tabla de antes, sin fecha: ya no se usa)
    $pdo->exec('DROP TABLE IF EXISTS rangos_limite');
}

// Lo que vive una fila de límites sin usarse (la ventana más larga es de un día)
const LIMITE_VIDA_S = 8 * 86400;

/** ¿Es MySQL? (si no, SQLite) */
function es_mysql(PDO $pdo): bool {
    return $pdo->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql';
}

/** Cuerpo JSON de la petición (como mucho `max` bytes); 400 si no es un objeto. */
function leer_json(int $max): array {
    $raw = (string) file_get_contents('php://input', false, null, 0, $max + 1);
    if (strlen($raw) > $max) responder(413, ['error' => 'Demasiados datos.']);
    $cuerpo = json_decode($raw, true);
    if (!is_array($cuerpo)) responder(400, ['error' => 'Cuerpo no válido.']);
    return $cuerpo;
}

/** Texto limpio: sin controles ni < >, recortado. */
function texto($v, int $max): string {
    $s = is_string($v) ? $v : '';
    $s = preg_replace('/[\x00-\x1F\x7F<>]/u', '', $s) ?? '';
    return mb_substr(trim($s), 0, $max);
}

/**
 * La conexión de quien llama, para los límites: su IPv4 o, en IPv6, su red
 * /64 (una casa o un móvil tienen una /64 entera: contando por dirección,
 * bastaba cambiar de dirección dentro de ella para saltarse cualquier límite).
 */
function conexion(): string {
    $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? '');
    $bin = @inet_pton($ip);
    if ($bin === false || strlen($bin) !== 16) return $ip;
    // Una IPv4 escrita como IPv6 (::ffff:a.b.c.d) es esa IPv4
    if (substr($bin, 0, 12) === "\0\0\0\0\0\0\0\0\0\0\xff\xff") return (string) inet_ntop(substr($bin, 12));
    return inet_ntop(substr($bin, 0, 8) . str_repeat("\0", 8)) . '/64';
}

/** Hash de la conexión (con la sal), para los límites. */
function ip_hash(array $c): string {
    return substr(hash('sha256', ($c['sal'] ?? '') . conexion()), 0, 40);
}

/** ¿Han pasado `segundos` desde la última escritura de `clave`? (y la anota) */
function tras_espera(PDO $pdo, string $clave, int $segundos): bool {
    $ahora = time();
    $st = $pdo->prepare('SELECT ventana FROM limites WHERE clave = ?');
    $st->execute([$clave]);
    $fila = una($st);
    if ($fila && $ahora - (int) $fila['ventana'] < $segundos) return false;
    if ($fila) $pdo->prepare('UPDATE limites SET ventana = ?, n = 1, t = ? WHERE clave = ?')->execute([$ahora, $ahora, $clave]);
    else $pdo->prepare('INSERT INTO limites (clave, ventana, n, t) VALUES (?, ?, 1, ?)')->execute([$clave, $ahora, $ahora]);
    return true;
}

/** Cuenta una escritura en la ventana de `clave`; false si se pasa del límite. */
function dentro_del_limite(PDO $pdo, string $clave, int $segundos, int $maximo): bool {
    $ahora = time();
    $ventana = intdiv($ahora, $segundos);
    $st = $pdo->prepare('SELECT ventana, n FROM limites WHERE clave = ?');
    $st->execute([$clave]);
    $fila = una($st);
    if (!$fila) {
        try {
            $pdo->prepare('INSERT INTO limites (clave, ventana, n, t) VALUES (?, ?, 1, ?)')->execute([$clave, $ventana, $ahora]);
            return true;
        } catch (PDOException $e) {
            // Otra petición la ha creado a la vez (dos primeras a la vez): se
            // cuenta sobre la suya en vez de responder un 409
            if (!str_starts_with((string) $e->getCode(), '23')) throw $e;
            $st->execute([$clave]);
            $fila = una($st);
            if (!$fila) throw $e;
        }
    }
    if ((int) $fila['ventana'] !== $ventana) {
        $pdo->prepare('UPDATE limites SET ventana = ?, n = 1, t = ? WHERE clave = ?')->execute([$ventana, $ahora, $clave]);
        return true;
    }
    if ((int) $fila['n'] >= $maximo) return false;
    $pdo->prepare('UPDATE limites SET n = n + 1, t = ? WHERE clave = ?')->execute([$ahora, $clave]);
    return true;
}

/** Cuántas lleva `clave` en su ventana actual (sin contar otra). */
function usados(PDO $pdo, string $clave, int $segundos): int {
    $st = $pdo->prepare('SELECT ventana, n FROM limites WHERE clave = ?');
    $st->execute([$clave]);
    $fila = una($st);
    return $fila && (int) $fila['ventana'] === intdiv(time(), $segundos) ? (int) $fila['n'] : 0;
}

