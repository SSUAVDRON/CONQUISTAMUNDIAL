<?php
// Estadísticas anónimas de Trinchera (plan de pulido P2-02): solo recuentos
// agregados por día de cómo empiezan las partidas, para equilibrar el juego.
// Desde la fase 6, también el rendimiento en los minutos 1, 5, 10 y 15
// (fps_mN, lento_mN y turno_mN), con el valor «dispositivo.papel.tramo»
// (movil|tableta|pc . ia|anf|inv . tramo) para ver dónde y cuándo hay lag, y
// los humanos de cada sala (sala). Desde C5, la cola en línea: cuánto se espera
// hasta encontrar partida o dejar de buscar, y por qué se anula una clasificatoria.
// No se guarda quién: ni cuenta, ni nombre, ni dirección IP, ni identificador
// de dispositivo; solo (día, evento, tramo) → cuántas veces.
//
// Plan de lanzamiento 0.4: los pasos de cada visita, lo que tarda en cargar,
// el regreso en días y cómo acaba cada modo; y los fallos del juego, agrupados
// por (día, versión, dónde, mensaje, sitio del código, familia de navegador).
// Los lee solo el dueño, con su cuenta (panel.php y panel.html).
//
//   POST api/telemetria.php { accion: 'contar', eventos: [{ e, v }, …] }  → { ok }
//   POST api/telemetria.php { accion: 'fallo', fallo: { version, donde, mensaje, sitio, nav } } → { ok }
//
// Eventos y tramos permitidos (lo demás se descarta): ver EVENTOS. Como mucho
// 12 eventos por petición y 60 peticiones por hora desde una conexión (el
// límite usa el hash con sal de la IP —de su red /64 en IPv6—, que no se
// guarda junto a los recuentos y se borra a los 8 días sin uso: comun.php).

declare(strict_types=1);

require __DIR__ . '/comun.php';
require __DIR__ . '/telemetria-comun.php';

const TRAMOS_S = ['0-30', '30-60', '60-120', '120-300', '300+', 'nunca'];
const DISPOSITIVOS = ['movil', 'tableta', 'pc'];
const PAPELES = ['ia', 'anf', 'inv'];
const TRAMOS_FPS = ['<20', '20-30', '30-45', '45-55', '55+'];
const TRAMOS_LENTO = ['<25', '25-40', '40-70', '70-120', '120+'];
const TRAMOS_TURNO = ['<2', '2-5', '5-10', '10-20', '20+'];
const TRAMOS_COLA = ['0-15', '15-30', '30-60', '60-120', '120+'];

const TRAMOS_CARGA = ['0-3', '3-5', '5-10', '10-20', '20-40', '40+'];
const TRAMOS_MIN = ['0-2', '2-5', '5-10', '10-15', '15+'];
const MODOS = ['rapida', 'ia', 'tuto', 'reto', 'diario', 'clas', 'online'];
// Fallos: los que caben por conexión y hora, y los distintos que se guardan al día
const FALLOS_HORA = 40;
const FALLOS_DISTINTOS_DIA = 300;

/** «a.b» (o «a.b.c») para cada combinación. */
function cruzar(array ...$listas): array {
    $r = [''];
    foreach ($listas as $l) {
        $s = [];
        foreach ($r as $a) foreach ($l as $b) $s[] = $a === '' ? $b : "$a.$b";
        $r = $s;
    }
    return $r;
}

/** «dispositivo.papel.tramo» para cada combinación. */
function combinar(array $tramos): array {
    $r = [];
    foreach (DISPOSITIVOS as $d) foreach (PAPELES as $p) foreach ($tramos as $t) $r[] = "$d.$p.$t";
    return $r;
}

$EVENTOS = [
    'partida' => ['rapida', 'ia', 'tutorial', 'reto', 'diario', 'clasificatoria', 'online'],
    'sala' => ['1', '2', '3-4', '5-8', '9+'],
    'salida' => ['auto', '0-5', '5-10', '10-20', '20+'],
    'expansion60' => ['<100', '100-300', '300-1000', '1000-3000', '3000+'],
    'fundacion' => TRAMOS_S,
    'reserva' => TRAMOS_S,
    'mejora' => TRAMOS_S,
    'fin' => ['victoria', 'derrota', 'abandono', 'tiempo'],
    // La cola en línea (C5): cuánto se espera hasta encontrar partida o hasta
    // dejar de buscar, si se quedó sin rivales, y por qué se anula una clasificatoria
    'cola_espera' => TRAMOS_COLA,
    'cola_cancela' => TRAMOS_COLA,
    'cola_fin' => ['sin_rivales'],
    'anulada' => ['anfitrion', 'desinc'],
    // Plan 0.4: la visita paso a paso, la carga, el regreso y cómo acaba cada modo
    'visita' => cruzar(DISPOSITIVOS, ['entra', 'portada', 'juega', 'acaba']),
    'carga_portada' => cruzar(DISPOSITIVOS, TRAMOS_CARGA),
    'carga_partida' => cruzar(DISPOSITIVOS, TRAMOS_CARGA),
    'regreso' => ['d0', 'd1', 'd2-6', 'd7', 'd8-29', 'd30+'],
    'acaba' => cruzar(MODOS, ['victoria', 'derrota', 'abandono', 'tiempo'], TRAMOS_MIN),
    'fallo_partida' => DISPOSITIVOS,
    // Plan 0.2: se sigue una partida que al cerrar la página se contó como abandono
    'retoma' => cruzar(MODOS, TRAMOS_MIN),
];
foreach ([1, 5, 10, 15] as $m) {
    $EVENTOS["fps_m$m"] = combinar(TRAMOS_FPS);
    $EVENTOS["lento_m$m"] = combinar(TRAMOS_LENTO);
    $EVENTOS["turno_m$m"] = combinar(TRAMOS_TURNO);
}

/** Texto de un fallo: lo limpia el juego, y otra vez aquí (lo manda cualquiera): ni direcciones, ni correos, ni claves. */
function texto_fallo($v, int $max): string {
    $s = is_string($v) ? substr($v, 0, 2000) : '';
    $s = preg_replace(['~\b(?:https?|wss?|blob|file|data):[^\s\'")]*~iu', '~[^\s@\'"]+@[^\s@\'"]+~u', '~\b\d{1,3}(?:\.\d{1,3}){3}\b~u', '~\b[0-9a-f]{16,}\b~iu'], ['(dirección)', '(correo)', '(ip)', '(clave)'], $s) ?? '';
    return texto(preg_replace('/\s+/u', ' ', $s) ?? '', $max);
}

$c = configuracion();
$pdo = conectar($c);
preparar_telemetria($pdo);
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') responder(405, ['error' => 'Método no permitido.']);
$cuerpo = leer_json(4096);
$accion = is_string($cuerpo['accion'] ?? null) ? $cuerpo['accion'] : '';

switch ($accion) {
    case 'contar': {
        $lista = $cuerpo['eventos'] ?? null;
        if (!is_array($lista) || count($lista) > 12) responder(400, ['error' => 'Eventos no válidos.']);
        if (!dentro_del_limite($pdo, 'tel:' . ip_hash($c), 3600, 240)) responder(429, ['error' => 'Demasiadas peticiones.']);
        $dia = gmdate('Y-m-d');
        $mysql = es_mysql($pdo);
        $sql = $mysql
            ? 'INSERT INTO telemetria (dia, evento, valor, n) VALUES (?, ?, ?, 1) ON DUPLICATE KEY UPDATE n = n + 1'
            : 'INSERT INTO telemetria (dia, evento, valor, n) VALUES (?, ?, ?, 1) ON CONFLICT(dia, evento, valor) DO UPDATE SET n = n + 1';
        $st = $pdo->prepare($sql);
        $contados = 0;
        foreach ($lista as $ev) {
            if (!is_array($ev)) continue;
            $e = $ev['e'] ?? null;
            $v = $ev['v'] ?? null;
            if (!is_string($e) || !is_string($v) || !isset($EVENTOS[$e]) || !in_array($v, $EVENTOS[$e], true)) continue;
            $st->execute([$dia, $e, $v]);
            $contados++;
        }
        responder(200, ['ok' => true, 'contados' => $contados]);
    }

    case 'fallo': {
        $f = $cuerpo['fallo'] ?? null;
        if (!is_array($f)) responder(400, ['error' => 'Fallo no válido.']);
        $version = $f['version'] ?? '';
        $nav = $f['nav'] ?? '';
        $mensaje = texto_fallo($f['mensaje'] ?? '', 160);
        if (!is_string($version) || !preg_match('/^([0-9a-f]{7,12}(-dirty)?|desarrollo)$/', $version)) responder(400, ['error' => 'Fallo no válido.']);
        if (!is_string($nav) || !preg_match('/^(ios|android|pc)\.(chrome|safari|firefox|edge|samsung|otro)$/', $nav) || $mensaje === '') responder(400, ['error' => 'Fallo no válido.']);
        if (!dentro_del_limite($pdo, 'telf:' . ip_hash($c), 3600, FALLOS_HORA)) responder(429, ['error' => 'Demasiadas peticiones.']);
        $donde = texto_fallo($f['donde'] ?? '', 32) ?: 'desconocido';
        $sitio = texto_fallo($f['sitio'] ?? '', 60);
        $dia = gmdate('Y-m-d');
        $huella = substr(hash('sha256', json_encode([$version, $donde, $mensaje, $sitio, $nav])), 0, 32);
        $st = $pdo->prepare('UPDATE fallos SET n = n + 1 WHERE dia = ? AND huella = ?');
        $st->execute([$dia, $huella]);
        if ($st->rowCount() === 0) {
            // Uno nuevo: con un tope al día, para que nadie llene la tabla
            $st = $pdo->prepare('SELECT COUNT(*) AS n FROM fallos WHERE dia = ?');
            $st->execute([$dia]);
            if ((int) una($st)['n'] >= FALLOS_DISTINTOS_DIA) responder(200, ['ok' => true, 'guardado' => false]);
            $pdo->prepare('DELETE FROM fallos WHERE dia < ?')->execute([gmdate('Y-m-d', time() - FALLOS_VIDA_DIAS * 86400)]);
            $pdo->prepare('INSERT INTO fallos (dia, huella, version, donde, mensaje, sitio, nav, n) VALUES (?, ?, ?, ?, ?, ?, ?, 1)')->execute([$dia, $huella, $version, $donde, $mensaje, $sitio, $nav]);
        }
        responder(200, ['ok' => true]);
    }

    default:
        responder(400, ['error' => 'Acción desconocida.']);
}
