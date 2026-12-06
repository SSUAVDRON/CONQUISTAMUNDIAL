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
//   POST api/telemetria.php { accion: 'contar', eventos: [{ e, v }, …] }  → { ok }
//   POST api/telemetria.php { accion: 'resumen', dias: 1-90 }            → { dias, filas: [{ dia, evento, valor, n }] }
//
// Eventos y tramos permitidos (lo demás se descarta): ver EVENTOS. Como mucho
// 12 eventos por petición y 60 peticiones por hora desde una conexión (el
// límite usa el hash con sal de la IP —de su red /64 en IPv6—, que no se
// guarda junto a los recuentos y se borra a los 8 días sin uso: comun.php).

declare(strict_types=1);

require __DIR__ . '/comun.php';

const TRAMOS_S = ['0-30', '30-60', '60-120', '120-300', '300+', 'nunca'];
const DISPOSITIVOS = ['movil', 'tableta', 'pc'];
const PAPELES = ['ia', 'anf', 'inv'];
const TRAMOS_FPS = ['<20', '20-30', '30-45', '45-55', '55+'];
const TRAMOS_LENTO = ['<25', '25-40', '40-70', '70-120', '120+'];
const TRAMOS_TURNO = ['<2', '2-5', '5-10', '10-20', '20+'];
const TRAMOS_COLA = ['0-15', '15-30', '30-60', '60-120', '120+'];

/** «dispositivo.papel.tramo» para cada combinación. */
function combinar(array $tramos): array {
    $r = [];
    foreach (DISPOSITIVOS as $d) foreach (PAPELES as $p) foreach ($tramos as $t) $r[] = "$d.$p.$t";
    return $r;
}

$EVENTOS = [
    'partida' => ['rapida', 'ia', 'tutorial', 'reto', 'clasificatoria', 'online'],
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
];
foreach ([1, 5, 10, 15] as $m) {
    $EVENTOS["fps_m$m"] = combinar(TRAMOS_FPS);
    $EVENTOS["lento_m$m"] = combinar(TRAMOS_LENTO);
    $EVENTOS["turno_m$m"] = combinar(TRAMOS_TURNO);
}

function preparar_telemetria(PDO $pdo): void {
    $charset = es_mysql($pdo) ? ' DEFAULT CHARSET=utf8mb4' : '';
    $pdo->exec("CREATE TABLE IF NOT EXISTS telemetria (
        dia CHAR(10) NOT NULL,
        evento VARCHAR(24) NOT NULL,
        valor VARCHAR(24) NOT NULL,
        n BIGINT NOT NULL,
        PRIMARY KEY (dia, evento, valor)
    )$charset");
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
        if (!dentro_del_limite($pdo, 'tel:' . ip_hash($c), 3600, 60)) responder(429, ['error' => 'Demasiadas peticiones.']);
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

    case 'resumen': {
        $dias = (int) ($cuerpo['dias'] ?? 30);
        $dias = max(1, min(90, $dias));
        $desde = gmdate('Y-m-d', time() - ($dias - 1) * 86400);
        $st = $pdo->prepare('SELECT dia, evento, valor, n FROM telemetria WHERE dia >= ? ORDER BY dia, evento, valor');
        $st->execute([$desde]);
        $filas = [];
        foreach ($st->fetchAll(PDO::FETCH_ASSOC) as $f) $filas[] = ['dia' => $f['dia'], 'evento' => $f['evento'], 'valor' => $f['valor'], 'n' => (int) $f['n']];
        responder(200, ['dias' => $dias, 'filas' => $filas]);
    }

    default:
        responder(400, ['error' => 'Acción desconocida.']);
}
