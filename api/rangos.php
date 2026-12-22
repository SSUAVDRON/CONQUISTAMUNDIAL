<?php
// Tabla global de rangos de Trinchera (para la web de Hostinger).
//
//   GET  api/rangos.php?temporada=2026-6
//        → { "filas": [ { id, nombre, titulo, color, emblema, puntos, partidas, victorias } ] }
//          los 100 primeros con la colocación terminada, por puntos.
//   POST api/rangos.php   { "id": "<32 hex>", "secreto": "<64 hex>", "fila": { … } }
//        → { "ok": true }  (crea o actualiza tu fila; con "recortado": true y
//          "puntos": N si pedías más puntos de los que cuadran: se guardan esos N)
//   POST api/rangos.php   { "id": "…", "secreto": "…", "borrar": true }
//        → { "ok": true }  (quita tu fila de la tabla: al borrar la cuenta)
//
// Identidad: un id y un secreto aleatorios que crea el navegador. El servidor
// guarda solo el hash del secreto: quien no lo tenga no puede tocar esa fila.
// Límite de escrituras por id y por IP. Los datos se validan (longitudes,
// colores, emblema) y el rango tiene que ser plausible: la temporada es la de
// ahora (o la de al lado, por si el reloj del jugador va un día distinto), y
// los puntos solo suben lo que dan las partidas jugadas desde la última vez,
// a razón de una partida cada cinco minutos como mucho; una fila nueva entra,
// como mucho, con lo que da la colocación. Lo que pase de ahí no
// se rechaza: se recorta (rechazarlo dejaba atascado para siempre a quien
// llegara con un rango alto de verdad a una fila nueva; recortado, se pone al
// día jugando). Bajar más de lo que cuadra, o tener menos partidas que
// antes, sí se rechaza (422). El resultado de cada partida lo sigue diciendo
// el navegador: esto frena, no impide, a quien mande peticiones a mano (para
// impedirlo hay que validar las partidas en el servidor).
//
// Base de datos: sin configurar nada, una SQLite que se crea sola FUERA de
// public_html (junto a esa carpeta, donde la web no la puede servir):
// trinchera-rangos.sqlite (y trinchera-rangos-prueba.sqlite para …/prueba/).
//
// Para usar MySQL en su lugar: `trinchera-config.php` FUERA de public_html
// (no se puede descargar), en la carpeta de tu usuario:
//
//   <?php return [
//     'dsn'  => 'mysql:host=localhost;dbname=uXXXX_trinchera;charset=utf8mb4',
//     'user' => 'uXXXX_trinchera',
//     'pass' => '…',
//     'sal'  => '…una cadena larga al azar…',
//   ];
//
// En pruebas: variable de entorno TRINCHERA_DSN=sqlite:/ruta/rangos.db.

declare(strict_types=1);

require __DIR__ . '/comun.php';
require __DIR__ . '/rangos-comun.php';

const MAX_FILAS = 100;
// Una escritura cada 8 s por jugador (en pruebas, TRINCHERA_ESPERA_ID)
define('ESCRITURA_ID_SEG', max(1, (int) (getenv('TRINCHERA_ESPERA_ID') ?: 8)));
const ESCRITURAS_IP_HORA = 120;  // y 120 por hora desde una misma IP
const MAX_PUNTOS = 5000;
// Los topes, según la fórmula del juego (src/rangos.js; lo comprueba
// tests/api-rangos.test.js): quien juega de verdad no los nota
const ENTRADA_MAX = 950;          // lo más que da la colocación: ganar las cinco (923)
const COLOCACION_CORTA_MAX = 300; // y lo más que sube la de una temporada nueva (dos partidas)
const PL_MAX_PARTIDA = 50;        // lo más que sube el rango en una partida
const PL_BAJA_PARTIDA = 60;       // y lo más que baja
const PARTIDAS_DE_ENTRADA = 10;   // partidas que cuentan al cambiar de temporada
// Lo menos que dura una partida que suma puntos: van a velocidad normal y
// ganar una lleva más de diez minutos (en pruebas, TRINCHERA_SEG_PARTIDA)
define('SEG_POR_PARTIDA', max(1, (int) (getenv('TRINCHERA_SEG_PARTIDA') ?: 300)));

/** Orden de las temporadas («2026-6» → 12161): las hay de dos meses. */
function orden_temporada(string $t): int {
    [$a, $n] = array_map('intval', explode('-', $t));
    return $a * 6 + $n;
}

/** Tabla de rangos (se crea la primera vez). */
function preparar_rangos(PDO $pdo): void {
    $mysql = es_mysql($pdo);
    $pdo->exec('CREATE TABLE IF NOT EXISTS rangos (
        id VARCHAR(32) PRIMARY KEY,
        secreto CHAR(64) NOT NULL,
        temporada VARCHAR(8) NOT NULL,
        nombre VARCHAR(40) NOT NULL,
        titulo VARCHAR(40) NOT NULL DEFAULT \'\',
        color CHAR(7) NOT NULL,
        emblema VARCHAR(255) NOT NULL,
        puntos INT NOT NULL,
        partidas INT NOT NULL,
        victorias INT NOT NULL,
        colocado INT NOT NULL,
        actualizado BIGINT NOT NULL' . ($mysql ? ', INDEX idx_tabla (temporada, colocado, puntos)' : '') . '
    )' . ($mysql ? ' DEFAULT CHARSET=utf8mb4' : ''));
    if (!$mysql) $pdo->exec('CREATE INDEX IF NOT EXISTS idx_tabla ON rangos (temporada, colocado, puntos)');
}

$c = configuracion();
$pdo = conectar($c);
preparar_rangos($pdo);
$metodo = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($metodo === 'GET') {
    $t = $_GET['temporada'] ?? '';
    if (!temporada_valida($t)) responder(400, ['error' => 'Temporada no válida.']);
    $st = $pdo->prepare('SELECT id, nombre, titulo, color, emblema, puntos, partidas, victorias FROM rangos
        WHERE temporada = ? AND colocado = 1 ORDER BY puntos DESC, partidas DESC LIMIT ' . MAX_FILAS);
    $st->execute([$t]);
    $filas = [];
    foreach ($st->fetchAll() as $f) {
        $f['emblema'] = json_decode($f['emblema'], true) ?: [];
        foreach (['puntos', 'partidas', 'victorias'] as $k) $f[$k] = (int) $f[$k];
        // El id público no es el secreto, pero tampoco hace falta entero: basta para marcar «tú»
        $f['id'] = substr(hash('sha256', $f['id']), 0, 16);
        $f['temporada'] = $t;
        $filas[] = $f;
    }
    responder(200, ['filas' => $filas]);
}

if ($metodo !== 'POST') responder(405, ['error' => 'Método no permitido.']);

$cuerpo = leer_json(8192);
$id = $cuerpo['id'] ?? '';
$secreto = $cuerpo['secreto'] ?? '';
$fila = $cuerpo['fila'] ?? null;
$borrar = !empty($cuerpo['borrar']);
if (!is_string($id) || !preg_match('/^[0-9a-f]{32}$/', $id)) responder(400, ['error' => 'Id no válido.']);
if (!is_string($secreto) || !preg_match('/^[0-9a-f]{64}$/', $secreto)) responder(400, ['error' => 'Secreto no válido.']);
if (!$borrar && (!is_array($fila) || !temporada_valida($fila['temporada'] ?? null))) responder(400, ['error' => 'Fila no válida.']);
if (!$borrar && !temporada_actual($fila['temporada'])) responder(400, ['error' => 'Esa temporada no es la de ahora.']);

$ip = ip_hash($c);
if (!tras_espera($pdo, 'id:' . $id, ESCRITURA_ID_SEG)) responder(429, ['error' => 'Demasiado seguido: inténtalo en unos segundos.']);
if (!dentro_del_limite($pdo, 'ip:' . $ip, 3600, ESCRITURAS_IP_HORA)) responder(429, ['error' => 'Demasiadas escrituras desde esta conexión.']);

$hash = hash('sha256', ($c['sal'] ?? '') . $secreto);

if ($borrar) {
    // Tu fila fuera de la tabla (al borrar la cuenta, o porque no quieres salir)
    $st = $pdo->prepare('SELECT secreto FROM rangos WHERE id = ?');
    $st->execute([$id]);
    $vieja = una($st);
    if ($vieja && !hash_equals($vieja['secreto'], $hash)) responder(403, ['error' => 'Esta fila es de otra persona.']);
    if ($vieja) $pdo->prepare('DELETE FROM rangos WHERE id = ?')->execute([$id]);
    responder(200, ['ok' => true, 'borrada' => (bool) $vieja]);
}
$nueva = [
    'temporada' => $fila['temporada'],
    'nombre' => texto($fila['nombre'] ?? '', 18) ?: 'Jugador',
    'titulo' => texto($fila['titulo'] ?? '', 24),
    'color' => color($fila['color'] ?? null),
    'emblema' => emblema($fila['emblema'] ?? null),
    'puntos' => entero($fila['puntos'] ?? 0, 0, MAX_PUNTOS),
    'partidas' => entero($fila['partidas'] ?? 0, 0, 100000),
    'victorias' => entero($fila['victorias'] ?? 0, 0, 100000),
    'colocado' => !empty($fila['colocado']) ? 1 : 0,
];
if ($nueva['victorias'] > $nueva['partidas']) $nueva['victorias'] = $nueva['partidas'];

$recortado = false;
$pdo->beginTransaction();
$st = $pdo->prepare('SELECT secreto, temporada, puntos, partidas, colocado, actualizado FROM rangos WHERE id = ?');
$st->execute([$id]);
$vieja = una($st);
if ($vieja) {
    if (!hash_equals($vieja['secreto'], $hash)) {
        $pdo->rollBack();
        responder(403, ['error' => 'Esta fila es de otra persona.']);
    }
    // Plausible: el rango no puede moverse más de lo que permiten las
    // partidas jugadas desde la última vez.
    // Volver a cero sin colocar (las colas separadas, DEV07) siempre vale: no da nada
    $reinicio = $nueva['puntos'] === 0 && $nueva['colocado'] === 0;
    if (!$reinicio) {
        $misma = $vieja['temporada'] === $nueva['temporada'];
        // Se avanza de temporada, no se vuelve; y en la misma, quien ya está
        // colocado lo sigue estando: colocarse cuantas veces se quiera era
        // otra forma de subir sin jugar
        if (orden_temporada($nueva['temporada']) < orden_temporada($vieja['temporada'])) {
            $pdo->rollBack();
            responder(422, ['error' => 'Esa temporada ya pasó.']);
        }
        if ($misma && (int) $vieja['colocado']) $nueva['colocado'] = 1;
        // Temporada nueva: las partidas empiezan de cero y los puntos, de los
        // de antes hacia abajo (reinicio suave). Antes no se miraba nada al
        // cambiar de temporada: bastaba mandar otra para ponerse el primero
        $jugadas = $misma ? $nueva['partidas'] - (int) $vieja['partidas'] : min(PARTIDAS_DE_ENTRADA, $nueva['partidas']);
        // Para subir, además, hace falta el tiempo de jugarlas: una partida
        // cada SEG_POR_PARTIDA desde la última escritura
        $contables = min(max(0, $jugadas), intdiv(max(0, time() - (int) $vieja['actualizado']), SEG_POR_PARTIDA));
        // Al terminar la colocación se llega HASTA ENTRADA_MAX (no se suma a lo
        // que hubiera), y la corta de una temporada nueva sube lo suyo sobre
        // los puntos del reinicio suave
        $base = (int) $vieja['puntos'];
        if ($nueva['colocado'] && !(int) $vieja['colocado']) $base = max(ENTRADA_MAX, $base + COLOCACION_CORTA_MAX);
        $baja = $misma ? PL_BAJA_PARTIDA * max(0, $jugadas) : MAX_PUNTOS;
        if ($jugadas < 0 || $nueva['puntos'] < (int) $vieja['puntos'] - $baja) {
            $pdo->rollBack();
            responder(422, ['error' => 'El cambio de rango no cuadra con las partidas jugadas.']);
        }
        $tope = $base + PL_MAX_PARTIDA * $contables;
        if ($nueva['puntos'] > $tope) {
            $nueva['puntos'] = $tope;
            $recortado = true;
        }
    }
    $pdo->prepare('UPDATE rangos SET temporada = ?, nombre = ?, titulo = ?, color = ?, emblema = ?, puntos = ?, partidas = ?, victorias = ?, colocado = ?, actualizado = ? WHERE id = ?')
        ->execute([$nueva['temporada'], $nueva['nombre'], $nueva['titulo'], $nueva['color'], $nueva['emblema'], $nueva['puntos'], $nueva['partidas'], $nueva['victorias'], $nueva['colocado'], time(), $id]);
} else {
    // Fila nueva: empieza, como mucho, con lo que da la colocación. Las
    // partidas que diga llevar no cuentan (el servidor no las ha visto): si
    // tenía más de verdad, se pone al día jugando
    if ($nueva['puntos'] > ENTRADA_MAX) {
        $nueva['puntos'] = ENTRADA_MAX;
        $recortado = true;
    }
    $pdo->prepare('INSERT INTO rangos (id, secreto, temporada, nombre, titulo, color, emblema, puntos, partidas, victorias, colocado, actualizado) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        ->execute([$id, $hash, $nueva['temporada'], $nueva['nombre'], $nueva['titulo'], $nueva['color'], $nueva['emblema'], $nueva['puntos'], $nueva['partidas'], $nueva['victorias'], $nueva['colocado'], time()]);
}
$pdo->commit();
responder(200, ['ok' => true, 'id' => substr(hash('sha256', $id), 0, 16)] + ($recortado ? ['puntos' => $nueva['puntos'], 'recortado' => true] : []));
