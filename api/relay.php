<?php
// Repetidor de mensajes de Trinchera para el multijugador (en la propia web).
//
// Los jugadores se hablan por servidores MQTT públicos; este repetidor es una
// vía más que siempre funciona si la web carga (mismo sitio, puerto 443): a un
// móvil o una wifi que no llega a ningún servidor público le basta con él.
// Cada jugador anuncia su presencia también por aquí; si alguien solo se oye
// por aquí, los demás le mandan todo por aquí (src/relay.js y src/net.js).
//
//   POST api/relay.php  { "tx": [[canal, datos], …] }
//        → { "top": <último id> }                 (publica)
//   POST api/relay.php  { "rx": { canal: desde, … }, "w": ms }
//        → { "m": [[canal, id, datos], …], "top": <último id> }
//        Mensajes de esos canales con id > desde. Si no hay ninguno, espera
//        hasta `w` ms (como mucho 6 s) a que llegue alguno.
//   GET  api/relay.php?esperan=1
//        → { "salas": [[id de la partida pública, jugadores, versión], …] }
//        Cuántos esperan en cada partida pública, según lo que anuncian sus
//        anfitriones en el vestíbulo. Es lo que enseña la portada, que así no
//        tiene que conectarse a nada (src/esperan.js).
//
// Nada se guarda más de 2 minutos. Base de datos: una SQLite propia junto a
// la de los rangos (trinchera-relay*.sqlite, fuera de public_html), aparte
// para que el ir y venir de mensajes no toque las tablas de verdad.

declare(strict_types=1);

require __DIR__ . '/comun.php';

const RELAY_MAX_CUERPO = 262144;   // bytes por petición
const RELAY_MAX_DATOS = 65536;     // bytes por mensaje
const RELAY_MAX_TX = 64;           // mensajes por petición
const RELAY_MAX_CANALES = 8;
const RELAY_ESPERA_MAX_MS = 6000;
const RELAY_VIDA_S = 120;
// El vestíbulo (TOPIC_PREFIX de src/net.js) y cuánto vale un anuncio: por aquí
// se repite cada 4,5 s como mucho
const RELAY_VESTIBULO = 'trinchera-ssuav/v1/c/vestibulo';
const RELAY_ANUNCIO_S = 10;
// Peticiones por IP en ventanas de 10 s (varios amigos en la misma wifi
// comparten IP: en partida cada uno hace unas 10-20 por segundo)
define('RELAY_PETICIONES_IP', max(10, (int) (getenv('TRINCHERA_RELAY_IP') ?: 1500)));

$pregunta = ($_SERVER['REQUEST_METHOD'] ?? '') === 'GET' && isset($_GET['esperan']);
if (!$pregunta && ($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') responder(405, ['error' => 'Solo POST.']);

$c = configuracion();
$pdo = conectar(relay_config($c));
if (es_mysql($pdo)) {
    $pdo->exec('CREATE TABLE IF NOT EXISTS relay_mensajes (
        id BIGINT PRIMARY KEY AUTO_INCREMENT,
        canal VARCHAR(100) NOT NULL,
        datos MEDIUMTEXT NOT NULL,
        t BIGINT NOT NULL,
        INDEX relay_canal_id (canal, id)
    )');
} else {
    $pdo->exec('CREATE TABLE IF NOT EXISTS relay_mensajes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        canal VARCHAR(100) NOT NULL,
        datos TEXT NOT NULL,
        t BIGINT NOT NULL
    )');
    $pdo->exec('CREATE INDEX IF NOT EXISTS relay_canal_id ON relay_mensajes (canal, id)');
    $pdo->exec('PRAGMA synchronous = OFF');
}

if ($pregunta) {
    header('Cache-Control: public, max-age=5');
    responder(200, ['salas' => esperan($pdo)]);
}

$cuerpo = leer_json(RELAY_MAX_CUERPO);
if (!dentro_del_limite($pdo, 'relay:' . ip_hash($c), 10, RELAY_PETICIONES_IP)) {
    responder(429, ['error' => 'Demasiadas peticiones.']);
}

// Limpieza de vez en cuando (los mensajes solo sirven unos segundos)
if (random_int(1, 25) === 1) {
    $pdo->prepare('DELETE FROM relay_mensajes WHERE t < ?')->execute([time() - RELAY_VIDA_S]);
}

// Publicar
if (isset($cuerpo['tx'])) {
    if (!is_array($cuerpo['tx']) || count($cuerpo['tx']) > RELAY_MAX_TX) responder(400, ['error' => 'tx no válido.']);
    $ins = $pdo->prepare('INSERT INTO relay_mensajes (canal, datos, t) VALUES (?, ?, ?)');
    $ahora = time();
    $pdo->beginTransaction();
    foreach ($cuerpo['tx'] as $par) {
        if (!is_array($par) || count($par) !== 2) continue;
        [$canal, $datos] = $par;
        if (!canal_valido($canal) || !is_string($datos) || $datos === '' || strlen($datos) > RELAY_MAX_DATOS) continue;
        $ins->execute([$canal, $datos, $ahora]);
    }
    $pdo->commit();
    if (!isset($cuerpo['rx'])) responder(200, ['top' => ultimo_id($pdo)]);
}

// Leer (con espera)
$rx = $cuerpo['rx'] ?? [];
if (!is_array($rx) || count($rx) > RELAY_MAX_CANALES) responder(400, ['error' => 'rx no válido.']);
$desde = [];
foreach ($rx as $canal => $d) {
    if (!canal_valido($canal) || !is_int($d)) continue;
    $desde[$canal] = $d;
}
$top = ultimo_id($pdo);
if (!$desde) responder(200, ['m' => [], 'top' => $top]);
// «-1»: desde ahora
foreach ($desde as $canal => $d) if ($d < 0) $desde[$canal] = $top;

$espera = max(0, min(RELAY_ESPERA_MAX_MS, (int) ($cuerpo['w'] ?? 0)));
$fin = microtime(true) + $espera / 1000;
set_time_limit(20);
$visto = -1;
do {
    // Solo se buscan mensajes si el último id ha cambiado
    if ($top !== $visto) {
        $visto = $top;
        $m = leer($pdo, $desde);
        if ($m) responder(200, ['m' => $m, 'top' => $top]);
    }
    if (microtime(true) >= $fin) break;
    usleep(90000);
    if (connection_aborted()) exit;
    $top = ultimo_id($pdo);
} while (true);
responder(200, ['m' => [], 'top' => $top]);

// ------------------------------------------------------------------

/** La base del repetidor: una SQLite propia junto a la de los rangos (o la configurada, si es MySQL). */
function relay_config(array $c): array {
    $dsn = (string) $c['dsn'];
    if (str_starts_with($dsn, 'sqlite:')) {
        $ruta = substr($dsn, 7);
        $propia = str_contains($ruta, 'trinchera-rangos')
            ? str_replace('trinchera-rangos', 'trinchera-relay', $ruta)
            : preg_replace('/(\.[a-z]+)?$/i', '-relay$1', $ruta, 1);
        return ['dsn' => 'sqlite:' . $propia] + $c;
    }
    return $c;
}

/** Cuántos hay en cada partida pública: [[id, jugadores, versión], …]. De cada anfitrión, lo último que ha dicho. */
function esperan(PDO $pdo): array {
    $st = $pdo->prepare("SELECT datos FROM relay_mensajes WHERE canal = ? AND t >= ? AND datos LIKE '%\"publica\":\"_%' ORDER BY id DESC LIMIT 300");
    $st->execute([RELAY_VESTIBULO, time() - RELAY_ANUNCIO_S]);
    $vistos = [];
    $salas = [];
    foreach ($st->fetchAll() as $f) {
        $m = json_decode($f['datos'], true, 8);
        $par = is_array($m) ? ($m['peer'] ?? null) : null;
        if (!is_string($par) || isset($vistos[$par])) continue;
        $vistos[$par] = true;
        $s = $m['presence']['sala'] ?? null;
        if (!is_array($s) || ($s['abierta'] ?? false) !== true || ($s['visibilidad'] ?? '') !== 'publica') continue;
        $id = $s['publica'] ?? '';
        $v = $s['version'] ?? '';
        if (!is_string($id) || preg_match('/^[a-z]{3,16}-\d{1,10}$/', $id) !== 1 || !is_string($v) || strlen($v) > 200) continue;
        $n = is_int($s['jugadores'] ?? null) ? max(1, min(64, $s['jugadores'])) : 1;
        $k = $id . ' ' . $v;
        if (!isset($salas[$k]) || $salas[$k][1] < $n) $salas[$k] = [$id, $n, $v];
    }
    return array_values($salas);
}

function canal_valido($canal): bool {
    return is_string($canal) && preg_match('#^[A-Za-z0-9/_:.\-]{1,100}$#', $canal) === 1;
}

function ultimo_id(PDO $pdo): int {
    $f = una($pdo->query('SELECT MAX(id) AS m FROM relay_mensajes'));
    return $f && $f['m'] !== null ? (int) $f['m'] : 0;
}

/** Mensajes de los canales pedidos con id mayor que su cursor, en orden. */
function leer(PDO $pdo, array $desde): array {
    $canales = array_keys($desde);
    $min = min($desde);
    $marcas = implode(',', array_fill(0, count($canales), '?'));
    $st = $pdo->prepare("SELECT id, canal, datos FROM relay_mensajes WHERE canal IN ($marcas) AND id > ? ORDER BY id LIMIT 400");
    $st->execute([...$canales, $min]);
    $out = [];
    foreach ($st->fetchAll() as $f) {
        $id = (int) $f['id'];
        if ($id > $desde[$f['canal']]) $out[] = [$f['canal'], $id, $f['datos']];
    }
    $st->closeCursor();
    return $out;
}
