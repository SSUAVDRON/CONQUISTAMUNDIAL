<?php
// Registro de las partidas clasificatorias EN LÍNEA de Trinchera y su tabla
// oficial (Competitivo, entrega C5).
//
// Al acabar SU partida (eliminado, retirado o al final), cada participante
// manda un informe firmado con la clave de su navegador (la misma con la que
// firma su rango en la sala: ECDSA P-256, src/identidad.js). El servidor:
//
//   - comprueba la firma y que quien firma es uno de los jugadores que dice;
//   - guarda la partida (id, temporada, cola, reglas, compilación, jugadores,
//     MMR inicial de cada uno, resultado y estado) y el informe, UNA vez por
//     jugador y partida: un reenvío devuelve lo mismo y no cambia nada;
//   - coteja los informes entre sí (validación cruzada): un resultado solo
//     cuenta para la tabla oficial cuando lo confirma el informe de otro
//     participante. Si dos informes se contradicen y nadie más desempata,
//     quedan en disputa y no cuentan para ninguno de los dos;
//   - calcula él mismo los PL de la tabla oficial (partidas-formula.php: las
//     mismas cuentas que src/rangos.js) con el MMR que él guarda de cada
//     jugador. No se fía de los PL, las victorias ni el MMR que diga el
//     navegador: del informe solo usa los puestos, y solo si están confirmados.
//
//   POST { accion: 'informe', id, secreto, pub: { x, y }, firma, datos, tarjeta }
//        → { ok, estado, [repetido], oficial: { … } }
//   POST { accion: 'estado', clave, partidas: [ids], [id, secreto] }
//        → { partidas: { id: estado }, [oficial] }
//   POST { accion: 'borrar', id, secreto }   → { ok, borrada }
//   GET  ?temporada=2026-6                    → { filas: [ … ] } (los 100 primeros)
//
// `datos` es el texto JSON que se firma (se comprueba la firma sobre ese texto
// tal cual): { v: 1, partida, temporada, cola: 'online', reglas, build, yo,
// jugadores: [claves, ordenadas], naciones, tipo: 'fin' | 'retirada' |
// 'anulada', puesto, rivales: [{ id, puesto, vivo }], dur, motivo }.
// `estado`: 'pendiente' (falta que otro lo confirme), 'valida' (confirmada y
// aplicada a la tabla), 'disputa', 'anulada' o 'sinefecto' (confirmada, pero
// no mueve la tabla: demasiadas partidas seguidas contra los mismos rivales,
// o de una temporada ya cerrada).
//
// Lo que esto NO impide: dos jugadores (o dos navegadores de la misma
// persona) que se pongan de acuerdo para informar de un resultado falso. Lo
// frena (una partida cada dos minutos por fila, y contra un mismo rival solo
// cuentan PAR_MAX_DIA al día), pero para impedirlo haría falta que el
// servidor jugara o repitiera la partida. Por eso la cola sigue en beta.

declare(strict_types=1);

require __DIR__ . '/comun.php';
require __DIR__ . '/rangos-comun.php';
require __DIR__ . '/partidas-formula.php';

const FILAS_ONLINE = 100;
const JUGADORES_MAX = 8;
const DATOS_MAX = 4096;            // bytes del texto firmado
const PAR_MAX_DIA = 6;             // partidas al día que cuentan contra un mismo rival
const INFORMES_IP_HORA = 120;
const CONSULTAS_IP_HORA = 600;
const VIDA_PARTIDAS_S = 200 * 86400; // lo que se guarda el registro (más de tres temporadas)
// Lo menos que pasa entre dos partidas de una misma fila (en pruebas, TRINCHERA_SEG_INFORME)
define('INFORME_SEG', max(0, (int) (getenv('TRINCHERA_SEG_INFORME') ?: 120)));

const PENDIENTE = 0;
const VALIDA = 1;
const DISPUTA = 2;
const SIN_EFECTO = 3;
const ANULADA = 4;
const ESTADOS = ['pendiente', 'valida', 'disputa', 'sinefecto', 'anulada'];

function preparar_partidas(PDO $pdo): void {
    $mysql = es_mysql($pdo);
    $fin = $mysql ? ' DEFAULT CHARSET=utf8mb4' : '';
    // `clave` es la huella de lo que define la partida (id, temporada, cola,
    // reglas, jugadores y naciones): dos informes solo se cotejan si coinciden
    // en todo eso (con otra versión de las reglas, por ejemplo, no se cruzan)
    $pdo->exec('CREATE TABLE IF NOT EXISTS partidas (
        clave CHAR(32) PRIMARY KEY,
        id VARCHAR(64) NOT NULL,
        temporada VARCHAR(8) NOT NULL,
        cola VARCHAR(8) NOT NULL,
        reglas VARCHAR(40) NOT NULL,
        build VARCHAR(40) NOT NULL,
        jugadores TEXT NOT NULL,
        mmr TEXT NOT NULL,
        naciones INT NOT NULL,
        estado VARCHAR(10) NOT NULL,
        creada BIGINT NOT NULL,
        cerrada BIGINT NOT NULL DEFAULT 0' . ($mysql ? ', INDEX idx_partida_id (id), INDEX idx_partida_creada (creada)' : '') . '
    )' . $fin);
    $pdo->exec('CREATE TABLE IF NOT EXISTS partidas_informes (
        partida VARCHAR(64) NOT NULL,
        jugador CHAR(16) NOT NULL,
        clave CHAR(32) NOT NULL,
        fila VARCHAR(32) NOT NULL,
        tipo VARCHAR(8) NOT NULL,
        puesto INT NOT NULL,
        vista TEXT NOT NULL,
        dur INT NOT NULL,
        motivo VARCHAR(60) NOT NULL DEFAULT \'\',
        t BIGINT NOT NULL,
        validado INT NOT NULL DEFAULT 0,
        nota VARCHAR(16) NOT NULL DEFAULT \'\',
        delta INT NULL,
        puntos INT NULL,
        PRIMARY KEY (partida, jugador)' . ($mysql ? ', INDEX idx_informe_fila (fila, t), INDEX idx_informe_clave (clave)' : '') . '
    )' . $fin);
    $pdo->exec('CREATE TABLE IF NOT EXISTS rangos_online (
        id VARCHAR(32) PRIMARY KEY,
        secreto CHAR(64) NOT NULL,
        temporada VARCHAR(8) NOT NULL,
        nombre VARCHAR(40) NOT NULL,
        titulo VARCHAR(40) NOT NULL DEFAULT \'\',
        color CHAR(7) NOT NULL,
        emblema VARCHAR(255) NOT NULL,
        mmr DOUBLE NOT NULL,
        puntos INT NOT NULL,
        colocacion INT NOT NULL,
        escudo INT NOT NULL,
        partidas INT NOT NULL,
        victorias INT NOT NULL,
        mejor INT NOT NULL,
        disputas INT NOT NULL DEFAULT 0,
        actualizado BIGINT NOT NULL' . ($mysql ? ', INDEX idx_tabla_online (temporada, colocacion, puntos)' : '') . '
    )' . $fin);
    // Qué fila de la tabla usa cada clave de navegador (para saber el MMR de un rival)
    $pdo->exec('CREATE TABLE IF NOT EXISTS claves_online (
        clave CHAR(16) PRIMARY KEY,
        fila VARCHAR(32) NOT NULL,
        t BIGINT NOT NULL
    )' . $fin);
    if (!$mysql) {
        $pdo->exec('CREATE INDEX IF NOT EXISTS idx_partida_id ON partidas (id)');
        $pdo->exec('CREATE INDEX IF NOT EXISTS idx_partida_creada ON partidas (creada)');
        $pdo->exec('CREATE INDEX IF NOT EXISTS idx_informe_fila ON partidas_informes (fila, t)');
        $pdo->exec('CREATE INDEX IF NOT EXISTS idx_informe_clave ON partidas_informes (clave)');
        $pdo->exec('CREATE INDEX IF NOT EXISTS idx_tabla_online ON rangos_online (temporada, colocacion, puntos)');
    }
}

/** Borra el registro viejo (una petición de cada 200 pasa por aquí). */
function purgar_partidas(PDO $pdo): void {
    $antes = time() - VIDA_PARTIDAS_S;
    $pdo->prepare('DELETE FROM partidas_informes WHERE t < ?')->execute([$antes]);
    $pdo->prepare('DELETE FROM partidas WHERE creada < ?')->execute([$antes]);
}

// ---------------------------------------------------------------- firma

/** Bytes de un texto en base64url, solo si está escrito en su forma canónica (una clave, una sola escritura). */
function b64u_bytes($s, int $largo): ?string {
    if (!is_string($s) || !preg_match('/^[A-Za-z0-9_-]{1,200}$/', $s)) return null;
    $bin = base64_decode(strtr($s, '-_', '+/'), true);
    if ($bin === false || strlen($bin) !== $largo) return null;
    return rtrim(strtr(base64_encode($bin), '+/', '-_'), '=') === $s ? $bin : null;
}

/** Clave pública P-256 (sus coordenadas, 32 bytes cada una) en PEM, para openssl_verify. */
function clave_pem(string $x, string $y): string {
    $der = hex2bin('3059301306072a8648ce3d020106082a8648ce3d030107034200') . "\x04" . $x . $y;
    return "-----BEGIN PUBLIC KEY-----\n" . chunk_split(base64_encode($der), 64, "\n") . "-----END PUBLIC KEY-----\n";
}

/** Firma ECDSA «r‖s» (como la da WebCrypto) en DER (como la quiere OpenSSL). */
function firma_der(string $cruda): string {
    $entero = function (string $b): string {
        $b = ltrim($b, "\x00");
        if ($b === '' || (ord($b[0]) & 0x80)) $b = "\x00" . $b;
        return "\x02" . chr(strlen($b)) . $b;
    };
    $rs = $entero(substr($cruda, 0, 32)) . $entero(substr($cruda, 32, 32));
    return "\x30" . chr(strlen($rs)) . $rs;
}

/**
 * La clave (16 hex, como keyId() del juego) de quien firma `datos`, o null
 * si la clave pública o la firma no valen.
 */
function firmante($pub, $firma, string $datos): ?string {
    if (!is_array($pub)) return null;
    $x = b64u_bytes($pub['x'] ?? null, 32);
    $y = b64u_bytes($pub['y'] ?? null, 32);
    $f = b64u_bytes($firma, 64);
    if ($x === null || $y === null || $f === null) return null;
    $ok = @openssl_verify($datos, firma_der($f), clave_pem($x, $y), OPENSSL_ALGO_SHA256);
    if ($ok !== 1) return null;
    return substr(hash('sha256', $pub['x'] . '.' . $pub['y']), 0, 16);
}

// --------------------------------------------------------------- informe

/** El informe firmado, limpio; 400 si le falta o le sobra algo. */
function leer_informe(string $datos, string $yo): array {
    $mal = fn(string $que) => responder(400, ['error' => "Informe no válido ($que)."]);
    $d = json_decode($datos, true);
    if (!is_array($d) || ($d['v'] ?? null) !== 1) $mal('versión');
    $partida = $d['partida'] ?? null;
    if (!is_string($partida) || !preg_match('/^[A-Za-z0-9._-]{6,64}$/', $partida)) $mal('partida');
    if (!temporada_valida($d['temporada'] ?? null)) $mal('temporada');
    if (($d['cola'] ?? null) !== 'online') $mal('cola');
    $reglas = $d['reglas'] ?? null;
    if (!is_string($reglas) || !preg_match('/^[A-Za-z0-9._#-]{1,40}$/', $reglas)) $mal('reglas');
    $build = is_string($d['build'] ?? null) && preg_match('/^[A-Za-z0-9._-]{0,40}$/', $d['build']) ? $d['build'] : '';
    if (($d['yo'] ?? null) !== $yo) $mal('firmante');
    $jugadores = $d['jugadores'] ?? null;
    if (!is_array($jugadores) || count($jugadores) < 2 || count($jugadores) > JUGADORES_MAX) $mal('jugadores');
    foreach ($jugadores as $j) if (!is_string($j) || !preg_match('/^[0-9a-f]{16}$/', $j)) $mal('jugadores');
    $orden = array_values(array_unique($jugadores));
    sort($orden, SORT_STRING);
    if ($orden !== array_values($jugadores) || !in_array($yo, $orden, true)) $mal('jugadores');
    $naciones = $d['naciones'] ?? null;
    if (!is_int($naciones) || $naciones < 2 || $naciones > 400) $mal('naciones');
    $tipo = $d['tipo'] ?? null;
    if (!in_array($tipo, ['fin', 'retirada', 'anulada'], true)) $mal('tipo');
    $puesto = $d['puesto'] ?? null;
    if (!is_int($puesto) || $puesto < 0 || $puesto > $naciones) $mal('puesto');
    if ($tipo === 'fin' && $puesto < 1) $mal('puesto');
    $rivales = $d['rivales'] ?? null;
    if (!is_array($rivales) || count($rivales) !== count($orden) - 1) $mal('rivales');
    $vista = [];
    foreach ($rivales as $h) {
        $id = is_array($h) ? ($h['id'] ?? null) : null;
        $p = is_array($h) ? ($h['puesto'] ?? null) : null;
        if (!is_string($id) || $id === $yo || !in_array($id, $orden, true) || isset($vista[$id])) $mal('rivales');
        if (!is_int($p) || $p < 0 || $p > $naciones) $mal('rivales');
        $vista[$id] = [$p, !empty($h['vivo']) ? 1 : 0];
    }
    return [
        'partida' => $partida,
        'temporada' => $d['temporada'],
        'reglas' => $reglas,
        'build' => $build,
        'jugadores' => $orden,
        'naciones' => $naciones,
        'tipo' => $tipo,
        'puesto' => $puesto,
        'vista' => $vista,
        'dur' => entero($d['dur'] ?? 0, 0, 86400),
        'motivo' => $tipo === 'anulada' ? texto($d['motivo'] ?? '', 60) : '',
        // Lo que define la partida: los informes solo se cotejan si coinciden en todo esto
        'clave' => substr(hash('sha256', implode('|', [$partida, $d['temporada'], 'online', $reglas, implode(',', $orden), $naciones])), 0, 32),
    ];
}

/**
 * ¿Cuadra lo que `q` vio de `p` con lo que `p` dice de sí mismo?
 * - Quien se retira (rendirse aparte: eso es quedar eliminado) dice el puesto
 *   en que se va; su nación sigue en el mapa para los demás, que nunca la ven
 *   acabar peor que eso.
 * - Quien acaba (eliminado o al final) tiene el mismo puesto para todos; y si
 *   `q` acabó cuando `p` seguía en pie, `p` tiene que haber quedado por delante.
 * Un puesto 0 es «no lo sé»: ni confirma ni contradice.
 */
function vista_cuadra(array $p, array $q): bool {
    $v = $q['vista'][$p['jugador']] ?? null;
    if (!$v) return false;
    [$puesto, $vivo] = $v;
    if ($p['tipo'] === 'retirada') return $vivo || $puesto === 0 || $p['puesto'] === 0 || $puesto <= $p['puesto'];
    if ($vivo) return $q['puesto'] === 0 || ($q['tipo'] === 'retirada' ? $p['puesto'] <= $q['puesto'] : $p['puesto'] < $q['puesto']);
    return $puesto === 0 || $puesto === $p['puesto'];
}

/**
 * Validación cruzada de los informes de una partida (los anulados no dicen
 * nada: ni confirman ni contradicen). Devuelve [jugador => VALIDA | DISPUTA |
 * PENDIENTE]. Se descarta, por rondas, a quien tiene tantos informes en
 * contra como a favor (o más), empezando por quien más diferencia tiene: con
 * tres jugadores, uno que miente queda en disputa y los otros dos se
 * confirman entre sí; con dos que se contradicen, los dos quedan en disputa.
 */
function cotejar(array $informes): array {
    $activos = [];
    foreach ($informes as $i) if ($i['tipo'] !== 'anulada') $activos[$i['jugador']] = $i;
    $out = [];
    while (true) {
        $cuenta = [];
        $peor = 0;
        $hay = false;
        foreach ($activos as $j => $p) {
            $a = 0;
            $c = 0;
            foreach ($activos as $k => $q) {
                if ($j === $k) continue;
                if (vista_cuadra($p, $q) && vista_cuadra($q, $p)) $a++;
                else $c++;
            }
            $cuenta[$j] = [$a, $c];
            if ($c > 0 && $c >= $a) {
                $peor = $hay ? max($peor, $c - $a) : $c - $a;
                $hay = true;
            }
        }
        if (!$hay) break;
        foreach ($cuenta as $j => [$a, $c]) {
            if ($c > 0 && $c >= $a && $c - $a === $peor) {
                $out[$j] = DISPUTA;
                unset($activos[$j]);
            }
        }
    }
    foreach ($cuenta as $j => [$a, $c]) $out[$j] = $a >= 1 ? VALIDA : PENDIENTE;
    return $out;
}

/** La fila oficial de alguien, como números (o null). */
function fila_online(PDO $pdo, string $id, bool $bloquear = false) {
    $st = $pdo->prepare('SELECT * FROM rangos_online WHERE id = ?' . ($bloquear && es_mysql($pdo) ? ' FOR UPDATE' : ''));
    $st->execute([$id]);
    $f = una($st);
    if (!$f) return null;
    foreach (['puntos', 'colocacion', 'escudo', 'partidas', 'victorias', 'mejor', 'disputas', 'actualizado'] as $k) $f[$k] = (int) $f[$k];
    $f['mmr'] = (float) $f['mmr'];
    return $f;
}

/** Lo que se le cuenta a un jugador de su fila oficial. */
function oficial(?array $f): ?array {
    if (!$f) return null;
    return ['temporada' => $f['temporada'], 'puntos' => $f['puntos'], 'colocacion' => $f['colocacion'], 'partidas' => $f['partidas'], 'victorias' => $f['victorias'], 'mejor' => $f['mejor'], 'colocado' => $f['colocacion'] >= COLOCACION_PARTIDAS];
}

/** MMR que el servidor tiene de la clave `clave` para la temporada `temporada` (el de partida si no la conoce). */
function mmr_de_clave(PDO $pdo, string $clave, string $temporada): float {
    $st = $pdo->prepare('SELECT r.temporada, r.mmr FROM claves_online c JOIN rangos_online r ON r.id = c.fila WHERE c.clave = ?');
    $st->execute([$clave]);
    $f = una($st);
    if (!$f) return MMR_INICIAL;
    $mmr = (float) $f['mmr'];
    // (de una temporada anterior: el que tendrá al empezar esta)
    return $f['temporada'] === $temporada ? $mmr : MMR_INICIAL + ($mmr - MMR_INICIAL) * 0.5;
}

/**
 * Coteja la partida `clave` y aplica a la tabla oficial los resultados que
 * queden confirmados (cada uno, una sola vez). Dentro de una transacción.
 */
function resolver(PDO $pdo, string $clave): void {
    $st = $pdo->prepare('SELECT * FROM partidas WHERE clave = ?');
    $st->execute([$clave]);
    $partida = una($st);
    if (!$partida) return;
    $st = $pdo->prepare('SELECT * FROM partidas_informes WHERE clave = ? ORDER BY t, jugador');
    $st->execute([$clave]);
    $informes = [];
    foreach ($st->fetchAll() as $i) {
        $i['puesto'] = (int) $i['puesto'];
        $i['validado'] = (int) $i['validado'];
        $i['t'] = (int) $i['t'];
        $i['vista'] = json_decode($i['vista'], true) ?: [];
        $informes[] = $i;
    }
    $veredicto = cotejar($informes);
    $mmr = json_decode($partida['mmr'], true) ?: [];
    $fila_de = [];
    foreach ($informes as $i) $fila_de[$i['jugador']] = $i['fila'];
    $marcar = $pdo->prepare('UPDATE partidas_informes SET validado = ?, nota = ?, delta = ?, puntos = ? WHERE partida = ? AND jugador = ?');
    foreach ($informes as $i) {
        // Lo ya aplicado (o cerrado sin efecto) no se toca: un informe que llega tarde no deshace nada
        if (in_array($i['validado'], [VALIDA, SIN_EFECTO, ANULADA], true)) continue;
        $v = $i['tipo'] === 'anulada' ? ANULADA : ($veredicto[$i['jugador']] ?? PENDIENTE);
        if ($v === $i['validado']) continue;
        if ($v !== VALIDA) {
            $marcar->execute([$v, '', null, null, $i['partida'], $i['jugador']]);
            if ($v === DISPUTA) $pdo->prepare('UPDATE rangos_online SET disputas = disputas + 1 WHERE id = ?')->execute([$i['fila']]);
            continue;
        }
        // Confirmado: se aplica a su fila con las cuentas del servidor
        $f = fila_online($pdo, $i['fila'], true);
        if (!$f) continue;
        if (strcmp($partida['temporada'], $f['temporada']) < 0) {
            $marcar->execute([SIN_EFECTO, 'temporada', null, null, $i['partida'], $i['jugador']]);
            continue;
        }
        // Rivales: su puesto, el que vio este jugador; su MMR, el que tenía el
        // servidor al registrarse la partida. Contra un mismo rival solo
        // cuentan PAR_MAX_DIA partidas al día (cesión de victorias entre amigos)
        $rivales = [];
        $par = $pdo->prepare('SELECT COUNT(*) AS n FROM partidas_informes a JOIN partidas_informes b ON b.partida = a.partida AND b.clave = a.clave
            WHERE a.fila = ? AND a.validado = ' . VALIDA . ' AND a.t > ? AND (b.fila = ? OR b.jugador = ?) AND b.jugador <> a.jugador');
        foreach ($i['vista'] as $rival => [$puesto, $vivo]) {
            $par->execute([$i['fila'], time() - 86400, $fila_de[$rival] ?? '?', $rival]);
            if ((int) (una($par)['n'] ?? 0) >= PAR_MAX_DIA) continue;
            $rivales[] = ['mmr' => (float) ($mmr[$rival] ?? MMR_INICIAL), 'puesto' => (int) $puesto];
        }
        if (!$rivales) {
            $marcar->execute([SIN_EFECTO, 'repeticion', null, null, $i['partida'], $i['jugador']]);
            continue;
        }
        $rango = rango_temporada(['temporada' => $f['temporada'], 'mmr' => $f['mmr'], 'puntos' => $f['puntos'], 'colocacion' => $f['colocacion'], 'escudo' => $f['escudo'], 'partidas' => $f['partidas'], 'victorias' => $f['victorias'], 'mejor' => $f['mejor']], $partida['temporada']);
        [$rango, $cambio] = sala_resultado($rango, $i['puesto'], (int) $partida['naciones'], $rivales, $i['tipo'] === 'retirada');
        $pdo->prepare('UPDATE rangos_online SET temporada = ?, mmr = ?, puntos = ?, colocacion = ?, escudo = ?, partidas = ?, victorias = ?, mejor = ?, actualizado = ? WHERE id = ?')
            ->execute([$rango['temporada'], $rango['mmr'], $rango['puntos'], $rango['colocacion'], $rango['escudo'], $rango['partidas'], $rango['victorias'], $rango['mejor'], time(), $i['fila']]);
        $marcar->execute([VALIDA, '', $cambio['delta'], $rango['puntos'], $i['partida'], $i['jugador']]);
    }
    // Estado de la partida entera
    $st = $pdo->prepare('SELECT validado, COUNT(*) AS n FROM partidas_informes WHERE clave = ? GROUP BY validado');
    $st->execute([$clave]);
    $n = array_fill(0, count(ESTADOS), 0);
    foreach ($st->fetchAll() as $g) $n[(int) $g['validado']] = (int) $g['n'];
    $total = array_sum($n);
    $estado = $n[DISPUTA] ? 'disputa' : ($n[VALIDA] + $n[SIN_EFECTO] ? 'valida' : ($total && $n[ANULADA] === $total ? 'anulada' : 'pendiente'));
    $todos = $total >= count(json_decode($partida['jugadores'], true) ?: []);
    $pdo->prepare('UPDATE partidas SET estado = ?, cerrada = ? WHERE clave = ?')->execute([$estado, $todos ? ((int) $partida['cerrada'] ?: time()) : 0, $clave]);
}

/** El estado del informe de un jugador en una partida, para la respuesta. */
function estado_informe(PDO $pdo, string $partida, string $jugador): ?array {
    $st = $pdo->prepare('SELECT validado, nota, delta, puntos FROM partidas_informes WHERE partida = ? AND jugador = ?');
    $st->execute([$partida, $jugador]);
    $i = una($st);
    if (!$i) return null;
    $out = ['estado' => ESTADOS[(int) $i['validado']] ?? 'pendiente'];
    if ($i['nota'] !== '') $out['nota'] = $i['nota'];
    if ($i['delta'] !== null) $out['delta'] = (int) $i['delta'];
    if ($i['puntos'] !== null) $out['puntos'] = (int) $i['puntos'];
    return $out;
}

/** Comprueba el secreto de una fila (403 si es de otra persona). Devuelve la fila o null. */
function fila_propia(PDO $pdo, string $id, string $hash, bool $bloquear = false): ?array {
    $f = fila_online($pdo, $id, $bloquear);
    if ($f && !hash_equals($f['secreto'], $hash)) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        responder(403, ['error' => 'Esta fila es de otra persona.']);
    }
    return $f;
}

// ---------------------------------------------------------------- peticiones

$c = configuracion();
$pdo = conectar($c);
preparar_partidas($pdo);
if (random_int(1, 200) === 1) purgar_partidas($pdo);
$metodo = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($metodo === 'GET') {
    $t = $_GET['temporada'] ?? '';
    if (!temporada_valida($t)) responder(400, ['error' => 'Temporada no válida.']);
    $st = $pdo->prepare('SELECT id, nombre, titulo, color, emblema, puntos, partidas, victorias FROM rangos_online
        WHERE temporada = ? AND colocacion >= ' . COLOCACION_PARTIDAS . ' ORDER BY puntos DESC, partidas DESC LIMIT ' . FILAS_ONLINE);
    $st->execute([$t]);
    $filas = [];
    foreach ($st->fetchAll() as $f) {
        $f['emblema'] = json_decode($f['emblema'], true) ?: [];
        foreach (['puntos', 'partidas', 'victorias'] as $k) $f[$k] = (int) $f[$k];
        // El mismo id público que en la tabla contra la IA: basta para marcar «tú»
        $f['id'] = substr(hash('sha256', $f['id']), 0, 16);
        $f['temporada'] = $t;
        $filas[] = $f;
    }
    responder(200, ['filas' => $filas]);
}

if ($metodo !== 'POST') responder(405, ['error' => 'Método no permitido.']);

$cuerpo = leer_json(12288);
$accion = is_string($cuerpo['accion'] ?? null) ? $cuerpo['accion'] : '';
$ip = ip_hash($c);
$credencial = function () use ($cuerpo, $c): array {
    $id = $cuerpo['id'] ?? '';
    $secreto = $cuerpo['secreto'] ?? '';
    if (!is_string($id) || !preg_match('/^[0-9a-f]{32}$/', $id)) responder(400, ['error' => 'Id no válido.']);
    if (!is_string($secreto) || !preg_match('/^[0-9a-f]{64}$/', $secreto)) responder(400, ['error' => 'Secreto no válido.']);
    return [$id, hash('sha256', ($c['sal'] ?? '') . $secreto)];
};

switch ($accion) {
    case 'informe': {
        [$id, $hash] = $credencial();
        $datos = $cuerpo['datos'] ?? null;
        if (!is_string($datos) || strlen($datos) > DATOS_MAX) responder(400, ['error' => 'Informe no válido.']);
        if (!dentro_del_limite($pdo, 'inf:' . $ip, 3600, INFORMES_IP_HORA)) responder(429, ['error' => 'Demasiados informes desde esta conexión.']);
        // Sin una firma buena no se mira nada más: nadie informa por otro
        $yo = firmante($cuerpo['pub'] ?? null, $cuerpo['firma'] ?? null, $datos);
        if ($yo === null) responder(403, ['error' => 'La firma del informe no es válida.']);
        $inf = leer_informe($datos, $yo);
        if (!temporada_actual($inf['temporada'])) responder(400, ['error' => 'Esa temporada no es la de ahora.']);
        $tarjeta = is_array($cuerpo['tarjeta'] ?? null) ? $cuerpo['tarjeta'] : [];

        $pdo->beginTransaction();
        $f = fila_propia($pdo, $id, $hash, true);
        // Un informe por jugador y partida: el reenvío devuelve lo que ya había
        $ya = estado_informe($pdo, $inf['partida'], $yo);
        if ($ya) {
            $pdo->commit();
            responder(200, ['ok' => true, 'repetido' => true] + $ya + ['oficial' => oficial($f)]);
        }
        // Dos partidas de una misma fila no acaban con menos de INFORME_SEG entre ellas
        $st = $pdo->prepare('SELECT MAX(t) AS t FROM partidas_informes WHERE fila = ?');
        $st->execute([$id]);
        $ultima = (int) (una($st)['t'] ?? 0);
        if (INFORME_SEG > 0 && time() - $ultima < INFORME_SEG) {
            $pdo->rollBack();
            responder(429, ['error' => 'Demasiado seguido: se enviará más tarde.', 'espera' => INFORME_SEG - (time() - $ultima)]);
        }
        $nombre = texto($tarjeta['nombre'] ?? '', 18) ?: 'Jugador';
        $titulo = texto($tarjeta['titulo'] ?? '', 24);
        if ($f) {
            $pdo->prepare('UPDATE rangos_online SET nombre = ?, titulo = ?, color = ?, emblema = ? WHERE id = ?')
                ->execute([$nombre, $titulo, color($tarjeta['color'] ?? null), emblema($tarjeta['emblema'] ?? null), $id]);
        } else {
            $n = rango_nuevo($inf['temporada']);
            $pdo->prepare('INSERT INTO rangos_online (id, secreto, temporada, nombre, titulo, color, emblema, mmr, puntos, colocacion, escudo, partidas, victorias, mejor, disputas, actualizado) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 0, 0, 0, 0, ?)')
                ->execute([$id, $hash, $n['temporada'], $nombre, $titulo, color($tarjeta['color'] ?? null), emblema($tarjeta['emblema'] ?? null), $n['mmr'], time()]);
        }
        // Esta clave de navegador juega para esta fila (la última que lo diga, firmado)
        $st = $pdo->prepare('SELECT fila FROM claves_online WHERE clave = ?');
        $st->execute([$yo]);
        $mapa = una($st);
        if (!$mapa) $pdo->prepare('INSERT INTO claves_online (clave, fila, t) VALUES (?, ?, ?)')->execute([$yo, $id, time()]);
        elseif ($mapa['fila'] !== $id) $pdo->prepare('UPDATE claves_online SET fila = ?, t = ? WHERE clave = ?')->execute([$id, time(), $yo]);
        // La partida: la registra el primer informe, con el MMR que el servidor tiene de cada jugador
        $st = $pdo->prepare('SELECT clave FROM partidas WHERE clave = ?');
        $st->execute([$inf['clave']]);
        if (!una($st)) {
            $mmr = [];
            foreach ($inf['jugadores'] as $j) $mmr[$j] = round(mmr_de_clave($pdo, $j, $inf['temporada']), 3);
            $pdo->prepare('INSERT INTO partidas (clave, id, temporada, cola, reglas, build, jugadores, mmr, naciones, estado, creada, cerrada) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)')
                ->execute([$inf['clave'], $inf['partida'], $inf['temporada'], 'online', $inf['reglas'], $inf['build'], json_encode($inf['jugadores']), json_encode($mmr), $inf['naciones'], 'pendiente', time()]);
        }
        $pdo->prepare('INSERT INTO partidas_informes (partida, jugador, clave, fila, tipo, puesto, vista, dur, motivo, t, validado) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
            ->execute([$inf['partida'], $yo, $inf['clave'], $id, $inf['tipo'], $inf['puesto'], json_encode($inf['vista']), $inf['dur'], $inf['motivo'], time(), PENDIENTE]);
        resolver($pdo, $inf['clave']);
        $ya = estado_informe($pdo, $inf['partida'], $yo) ?? ['estado' => 'pendiente'];
        $f = fila_online($pdo, $id);
        $pdo->commit();
        responder(200, ['ok' => true] + $ya + ['oficial' => oficial($f)]);
    }

    case 'estado': {
        if (!dentro_del_limite($pdo, 'est:' . $ip, 3600, CONSULTAS_IP_HORA)) responder(429, ['error' => 'Demasiadas consultas.']);
        $clave = $cuerpo['clave'] ?? '';
        $lista = $cuerpo['partidas'] ?? [];
        if (!is_string($clave) || !preg_match('/^[0-9a-f]{16}$/', $clave) || !is_array($lista) || count($lista) > 40) responder(400, ['error' => 'Consulta no válida.']);
        $out = [];
        foreach ($lista as $p) {
            if (!is_string($p) || !preg_match('/^[A-Za-z0-9._-]{6,64}$/', $p)) continue;
            $e = estado_informe($pdo, $p, $clave);
            if ($e) $out[$p] = $e;
        }
        $resp = ['partidas' => (object) $out];
        if (isset($cuerpo['id'], $cuerpo['secreto'])) {
            [$id, $hash] = $credencial();
            $resp['oficial'] = oficial(fila_propia($pdo, $id, $hash));
        }
        responder(200, $resp);
    }

    case 'borrar': {
        // Tu fila oficial y tus informes fuera del servidor (al borrar la cuenta)
        [$id, $hash] = $credencial();
        if (!dentro_del_limite($pdo, 'inf:' . $ip, 3600, INFORMES_IP_HORA)) responder(429, ['error' => 'Demasiadas peticiones desde esta conexión.']);
        $pdo->beginTransaction();
        $f = fila_propia($pdo, $id, $hash, true);
        if ($f) {
            $pdo->prepare('DELETE FROM partidas_informes WHERE fila = ?')->execute([$id]);
            $pdo->prepare('DELETE FROM claves_online WHERE fila = ?')->execute([$id]);
            $pdo->prepare('DELETE FROM rangos_online WHERE id = ?')->execute([$id]);
        }
        $pdo->commit();
        responder(200, ['ok' => true, 'borrada' => (bool) $f]);
    }

    default:
        responder(400, ['error' => 'Acción desconocida.']);
}
