<?php
// La página del dueño (panel.html): cómo va el juego, qué falla y las copias.
//
//   POST api/panel.php { token, dias: 1-90 }
//        → { dias, hoy, eventos: [{ dia, evento, valor, n }], fallos: [{ version, donde, mensaje, sitio, nav, n, primero, ultimo }],
//            cuentas: { total, nuevas, activas }, copias: { hechas: [{ dia, bytes }], fallo } }
//        403 { error, codigo } si esa cuenta no está en duenos.php
//
// Solo recuentos: ni correos, ni nombres, ni nada de una persona en concreto.
declare(strict_types=1);

require __DIR__ . '/comun.php';
require __DIR__ . '/sesion.php';
require __DIR__ . '/telemetria-comun.php';
require __DIR__ . '/duenos.php';

/**
 * Código de una cuenta en ESTA base de datos (la de prueba y la de verdad
 * comparten la sal: el nombre de la base evita que un código de una valga en
 * la otra).
 */
function codigo_dueno(array $c, int $cuenta): string {
    $h = strtoupper(substr(hash_hmac('sha256', 'dueno:' . basename((string) $c['dsn']) . ':' . $cuenta, (string) ($c['sal'] ?? '')), 0, 16));
    return implode('-', str_split($h, 4));
}

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') responder(405, ['error' => 'Método no permitido.']);
$c = configuracion();
$pdo = conectar($c);
preparar_cuentas($pdo);
preparar_telemetria($pdo);
$cuerpo = leer_json(2048);
if (!dentro_del_limite($pdo, 'panel:' . ip_hash($c), 3600, 240)) responder(429, ['error' => 'Demasiadas peticiones: espera un rato.']);
$yo = cuenta_de($pdo, $c, $cuerpo['token'] ?? null);
$codigo = codigo_dueno($c, $yo['id']);
$duenos = array_merge(DUENOS, array_filter(explode(',', (string) getenv('TRINCHERA_DUENOS'))));
$permitido = false;
foreach ($duenos as $d) if (hash_equals((string) $d, $codigo)) $permitido = true;
if (!$permitido) responder(403, ['error' => 'Esta página es solo para quien lleva el juego.', 'codigo' => $codigo]);

$dias = max(1, min(90, (int) ($cuerpo['dias'] ?? 30)));
$ahora = time();
$desde = gmdate('Y-m-d', $ahora - ($dias - 1) * 86400);
$st = $pdo->prepare('SELECT dia, evento, valor, n FROM telemetria WHERE dia >= ? ORDER BY dia, evento, valor');
$st->execute([$desde]);
$eventos = [];
foreach ($st->fetchAll() as $f) $eventos[] = ['dia' => $f['dia'], 'evento' => $f['evento'], 'valor' => $f['valor'], 'n' => (int) $f['n']];
$st = $pdo->prepare('SELECT version, donde, mensaje, sitio, nav, SUM(n) AS n, MIN(dia) AS primero, MAX(dia) AS ultimo FROM fallos
    WHERE dia >= ? GROUP BY version, donde, mensaje, sitio, nav ORDER BY MAX(dia) DESC, SUM(n) DESC LIMIT 200');
$st->execute([$desde]);
$fallos = [];
foreach ($st->fetchAll() as $f) $fallos[] = ['n' => (int) $f['n']] + $f;
$cuantas = function (string $sql, array $v = []) use ($pdo): int {
    $st = $pdo->prepare($sql);
    $st->execute($v);
    return (int) una($st)['n'];
};
$t = $ahora - $dias * 86400;
responder(200, [
    'dias' => $dias,
    'hoy' => gmdate('Y-m-d', $ahora),
    'eventos' => $eventos,
    'fallos' => $fallos,
    'cuentas' => [
        'total' => $cuantas('SELECT COUNT(*) AS n FROM cuentas'),
        'nuevas' => $cuantas('SELECT COUNT(*) AS n FROM cuentas WHERE creado >= ?', [$t]),
        'activas' => $cuantas('SELECT COUNT(DISTINCT cuenta_id) AS n FROM sesiones WHERE usado >= ?', [$t]),
    ],
    'copias' => estado_copias($c),
]);
