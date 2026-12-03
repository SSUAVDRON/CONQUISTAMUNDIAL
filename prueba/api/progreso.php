<?php
// Cartera de la cuenta de Trinchera (para la web de Hostinger): las monedas,
// los objetos y los movimientos de cada cuenta, guardados en el servidor y con
// su hora. Todo pide sesión (el token de cuentas.php) salvo «hora».
//
//   POST api/progreso.php  { "accion": "…", "token": "…", … }
//
//   hora     {}                                 → { ahora }  (sin token: hora del servidor en ms)
//   cartera  {}                                 → { saldo, migrado, movimientos, inventario, cofre, economia, ahora }
//              movimientos: los 50 últimos, el más nuevo primero: { importe, motivo, ref, objeto, creado }
//              inventario: las claves de los objetos («marco:laurel»)
//              cofre: { ultimo, listo_en, espera_ms } del cofre de suministros (ms; listo_en 0 = ya)
//   migrar   { saldo, objetos }                 → la cartera. Solo la primera vez: trae las monedas
//              (hasta limites.migracion) y los objetos conocidos de este dispositivo;
//              después no cambia nada
//   reclamar { ref, importe, motivo, objeto? }  → { ok, saldo, ahora }  ({ ok, repetida, saldo } si esa ref ya estaba)
//              ref «tipo:…» (tipo: una clave de limites salvo «migracion»); importe de 0 a limites[tipo]
//              409 { error, espera_ms } si el cofre de suministros («cofre:suministros:…») no está lleno
//   comprar  { ref, objeto, motivo? }           → { ok, saldo, ahora }  ({ ok, repetida, saldo } si esa ref ya estaba)
//              ref «tipo:…» con un tipo que no sea de reclamación (p. ej. «compra:…»)
//              400 si no se vende; 409 si ya lo tienes (los «impulso:…» y los «cofre:…» se repiten);
//              402 { error, saldo } si no te llega. → { ok, saldo, objeto, ahora }
//              La oferta del día: objeto y ref «oferta:<dia>:<slot>» (la elige
//              y le pone precio el servidor, como src/tienda.js; 410 si ya ha
//              terminado; una vez por cuenta: repetirla da { repetida })
//
// Las cifras (límites, precios, objetos y el cofre) salen de economia.json,
// que herramientas/economia.js genera desde el catálogo del juego.
//
// Seguridad: cada reclamación o compra se apunta una sola vez por cuenta (la
// `ref` es la clave: reintentar nunca suma ni cobra dos veces), todo en una
// transacción, y el saldo nunca baja de 0 (UPDATE … WHERE saldo >= precio,
// y un CHECK debajo). La hora es la del servidor. Límites de uso por cuenta.
//
// En pruebas: TRINCHERA_DSN=sqlite:/ruta/base.db (ver comun.php).

declare(strict_types=1);

require __DIR__ . '/comun.php';
require __DIR__ . '/sesion.php';
require __DIR__ . '/progreso-comun.php';

const MOVIMIENTOS_VISTOS = 50;
const REF_MIGRACION = 'migracion:1';
define('OPERACIONES_CUENTA_HORA', max(1, (int) (getenv('TRINCHERA_PROGRESO_HORA') ?: 600)));
define('LECTURAS_CUENTA_HORA', 2 * OPERACIONES_CUENTA_HORA);

/** Hora del servidor en milisegundos. */
function ahora_ms(): int {
    return (int) floor(microtime(true) * 1000);
}

/** Lo de economia.json, listo para comprobar (503 si falta o está roto). */
function economia(): array {
    $raw = @file_get_contents(__DIR__ . '/economia.json');
    $d = is_string($raw) ? json_decode($raw, true) : null;
    if (!is_array($d) || !is_array($d['limites'] ?? null) || !is_array($d['precios'] ?? null) || !is_array($d['objetos'] ?? null)) {
        responder(503, ['error' => 'Al servidor le falta la economía del juego (api/economia.json).']);
    }
    return [
        'version' => (string) ($d['version'] ?? ''),
        'limites' => array_map('intval', $d['limites']),
        'precios' => array_map('intval', $d['precios']),
        'objetos' => array_fill_keys(array_map('strval', $d['objetos']), true),
        'cofre_ms' => max(0, (int) ($d['cofres']['suministros']['cadaMs'] ?? 0)),
        'tienda' => tienda_de($d['tienda'] ?? null),
    ];
}

/** Las reglas de las ofertas del día de economia.json (vacías si faltan). */
function tienda_de($t): array {
    $ofertas = [];
    if (is_array($t) && is_array($t['ofertas'] ?? null)) {
        foreach ($t['ofertas'] as $o) {
            $lista = is_array($o['lista'] ?? null) ? array_values(array_map('strval', $o['lista'])) : [];
            $desc = is_array($o['descuentos'] ?? null) ? array_values(array_map('intval', $o['descuentos'])) : [];
            $ofertas[] = ['lista' => $lista, 'descuentos' => $desc ?: [0]];
        }
    }
    return ['desfase' => (int) (is_array($t) ? ($t['desfaseMs'] ?? 0) : 0), 'ofertas' => $ofertas];
}

const DIA_MS = 86400000;

/** a·b en 32 bits sin signo (sin pasar de 64 bits). */
function mul32(int $a, int $b): int {
    return ((($a & 0xFFFF) * $b) + (((($a >> 16) * $b) & 0xFFFF) << 16)) & 0xFFFFFFFF;
}

/** Lo mismo que semillaTienda() de src/tienda.js: FNV-1a y la mezcla final de MurmurHash3. */
function semilla_tienda(string $texto): int {
    $h = 0x811c9dc5;
    $n = strlen($texto);
    for ($i = 0; $i < $n; $i++) {
        $h ^= ord($texto[$i]);
        $h = ($h * 16777619) & 0xFFFFFFFF;
    }
    $h ^= $h >> 16;
    $h = mul32($h, 0x85ebca6b);
    $h ^= $h >> 13;
    $h = mul32($h, 0xc2b2ae35);
    $h ^= $h >> 16;
    return $h;
}

/** Las ofertas del día `dia` como en tiendaDelDia() de src/tienda.js: [slot => [objeto, precio]]. */
function ofertas_del_dia(array $eco, int $dia): array {
    $usados = [];
    $out = [];
    foreach ($eco['tienda']['ofertas'] as $slot => $o) {
        $lista = $o['lista'];
        $n = count($lista);
        if ($n === 0) continue;
        $i = semilla_tienda("tienda:$dia:o$slot") % $n;
        $elegido = null;
        for ($k = 0; $k < $n; $k++) {
            $key = $lista[($i + $k) % $n];
            if (!isset($usados[$key])) {
                $elegido = $key;
                break;
            }
        }
        if ($elegido === null) continue;
        $usados[$elegido] = true;
        $desc = $o['descuentos'][semilla_tienda("tienda:$dia:o$slot:d") % count($o['descuentos'])];
        $base = max(0, $eco['precios'][$elegido] ?? 0);
        $out[$slot] = [$elegido, intdiv($base * (100 - $desc) + 500, 1000) * 10];
    }
    return $out;
}

/**
 * Una oferta del día («oferta:<dia>:<slot>»): [lo que se recibe, precio].
 * Solo la del día de hoy en el servidor (y la de ayer durante 2 minutos tras
 * el cambio, por si el reloj del cliente va un poco atrasado); 410 si ya ha
 * terminado, 400 si no existe.
 */
function oferta(string $objeto, array $eco, int $ahora): array {
    if (!preg_match('/^oferta:(\d{1,7}):(\d{1,2})$/', $objeto, $m)) responder(400, ['error' => 'Eso no está a la venta.']);
    $dia = (int) $m[1];
    $local = $ahora + $eco['tienda']['desfase'];
    $hoy = intdiv($local, DIA_MS);
    if ($dia !== $hoy && !($dia === $hoy - 1 && $local % DIA_MS < 120000)) {
        responder(410, ['error' => 'Esa oferta ya ha terminado: la tienda ha cambiado.']);
    }
    $o = ofertas_del_dia($eco, $dia)[(int) $m[2]] ?? null;
    if ($o === null) responder(400, ['error' => 'Eso no está a la venta.']);
    return $o;
}

/** Límite de uso por cuenta (o 429). */
function limite(PDO $pdo, string $clave, int $max): void {
    if (!dentro_del_limite($pdo, $clave, 3600, $max)) responder(429, ['error' => 'Vas muy rápido: espera un poco.']);
}

/** La `ref` de una reclamación o compra («tipo:…»): [ref, tipo]; 400 si no lo parece. */
function ref_de($v): array {
    if (!is_string($v) || strlen($v) > 120 || !preg_match('/^([a-z][a-z0-9-]{0,30}):[A-Za-z0-9_.:@#+-]{1,100}$/', $v, $m)) {
        responder(400, ['error' => 'Referencia no válida.']);
    }
    return [$v, $m[1]];
}

/** Un objeto del catálogo («marco:laurel»), o null si no viene; 400 si no existe. */
function objeto_de($v, array $eco): ?string {
    if ($v === null || $v === '') return null;
    if (!is_string($v) || !isset($eco['objetos'][$v])) responder(400, ['error' => 'Ese objeto no existe.']);
    return $v;
}

/** ¿Es un choque con una clave única (la misma ref, o el mismo objeto, a la vez)? */
function es_duplicado(Throwable $e): bool {
    return $e instanceof PDOException && str_starts_with((string) $e->getCode(), '23');
}

/** INSERT que no hace nada si la fila ya está. */
function insertar_si_falta(PDO $pdo, string $resto, array $valores): void {
    $pdo->prepare((es_mysql($pdo) ? 'INSERT IGNORE INTO ' : 'INSERT OR IGNORE INTO ') . $resto)->execute($valores);
}

/** La cartera de la cuenta existe (con 0) antes de tocarla. Fuera de la transacción. */
function asegurar_cartera(PDO $pdo, int $id): void {
    insertar_si_falta($pdo, 'carteras (cuenta_id, saldo, migrado, cofre_suministros, actualizado) VALUES (?, 0, 0, 0, ?)', [$id, ahora_ms()]);
}

/** La fila de la cartera (con ceros si aún no tiene). */
function fila_cartera(PDO $pdo, int $id): array {
    $st = $pdo->prepare('SELECT saldo, migrado, cofre_suministros FROM carteras WHERE cuenta_id = ?');
    $st->execute([$id]);
    $f = una($st);
    return ['saldo' => $f ? (int) $f['saldo'] : 0, 'migrado' => $f && (int) $f['migrado'] === 1, 'cofre' => $f ? (int) $f['cofre_suministros'] : 0];
}

/** La cartera entera, como la ve el cliente. */
function cartera(PDO $pdo, int $id, array $eco): array {
    $f = fila_cartera($pdo, $id);
    $st = $pdo->prepare('SELECT importe, motivo, ref, objeto, creado FROM movimientos WHERE cuenta_id = ? ORDER BY id DESC LIMIT ' . MOVIMIENTOS_VISTOS);
    $st->execute([$id]);
    $movimientos = array_map(fn($m) => [
        'importe' => (int) $m['importe'],
        'motivo' => $m['motivo'],
        'ref' => $m['ref'],
        'objeto' => $m['objeto'],
        'creado' => (int) $m['creado'],
    ], $st->fetchAll());
    $st = $pdo->prepare('SELECT objeto FROM inventario WHERE cuenta_id = ? ORDER BY creado, objeto');
    $st->execute([$id]);
    $inventario = array_map(fn($x) => $x['objeto'], $st->fetchAll());
    $ahora = ahora_ms();
    $listo = $f['cofre'] ? $f['cofre'] + $eco['cofre_ms'] : 0;
    return [
        'saldo' => $f['saldo'],
        'migrado' => $f['migrado'],
        'movimientos' => $movimientos,
        'inventario' => $inventario,
        'cofre' => ['ultimo' => $f['cofre'], 'listo_en' => $listo, 'espera_ms' => max(0, $listo - $ahora)],
        'economia' => $eco['version'],
        'ahora' => $ahora,
    ];
}

/**
 * Apunta un movimiento (la ref es única por cuenta). false si esa ref ya
 * estaba: la misma petición dos veces, quizá a la vez.
 */
function apuntar(PDO $pdo, int $id, int $importe, string $motivo, string $ref, ?string $objeto, int $ahora): bool {
    try {
        $pdo->prepare('INSERT INTO movimientos (cuenta_id, importe, motivo, ref, objeto, creado) VALUES (?, ?, ?, ?, ?, ?)')
            ->execute([$id, $importe, $motivo, $ref, $objeto, $ahora]);
        return true;
    } catch (PDOException $e) {
        if (es_duplicado($e)) return false;
        throw $e;
    }
}

/** Esa ref ya estaba apuntada: no cambia nada (deshace la transacción) y lo dice. */
function repetida(PDO $pdo, int $id): void {
    $pdo->rollBack();
    responder(200, ['ok' => true, 'repetida' => true, 'saldo' => fila_cartera($pdo, $id)['saldo'], 'ahora' => ahora_ms()]);
}

function lo_tiene(PDO $pdo, int $id, string $objeto): bool {
    $st = $pdo->prepare('SELECT 1 FROM inventario WHERE cuenta_id = ? AND objeto = ?');
    $st->execute([$id, $objeto]);
    return (bool) una($st);
}

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') responder(405, ['error' => 'Método no permitido.']);
$cuerpo = leer_json(32768);
$accion = is_string($cuerpo['accion'] ?? null) ? $cuerpo['accion'] : '';
// La hora del servidor no necesita ni sesión ni base de datos
if ($accion === 'hora') responder(200, ['ahora' => ahora_ms()]);
if (!in_array($accion, ['cartera', 'migrar', 'reclamar', 'comprar'], true)) responder(400, ['error' => 'Acción desconocida.']);

$eco = economia();
$c = configuracion();
$pdo = conectar($c);
preparar_cuentas($pdo);
preparar_progreso($pdo);
$yo = cuenta_de($pdo, $c, $cuerpo['token'] ?? null)['id'];

switch ($accion) {
    case 'cartera':
        limite($pdo, "progl:$yo", LECTURAS_CUENTA_HORA);
        responder(200, cartera($pdo, $yo, $eco));

    case 'migrar': {
        // Las monedas y los objetos que el jugador tenía en este dispositivo
        // antes de tener cuenta (o de que hubiera cartera en el servidor)
        $saldo = $cuerpo['saldo'] ?? 0;
        if (!is_int($saldo) && !(is_float($saldo) && is_finite($saldo))) responder(400, ['error' => 'Saldo no válido.']);
        $saldo = (int) max(0, min($eco['limites']['migracion'] ?? 0, $saldo));
        $lista = $cuerpo['objetos'] ?? [];
        if (!is_array($lista)) responder(400, ['error' => 'Lista de objetos no válida.']);
        $objetos = [];
        foreach ($lista as $o) if (is_string($o) && isset($eco['objetos'][$o])) $objetos[$o] = true;
        limite($pdo, "prog:$yo", OPERACIONES_CUENTA_HORA);
        asegurar_cartera($pdo, $yo);
        $ahora = ahora_ms();
        $pdo->beginTransaction();
        $st = $pdo->prepare('UPDATE carteras SET migrado = 1, saldo = ?, actualizado = ? WHERE cuenta_id = ? AND migrado = 0');
        $st->execute([$saldo, $ahora, $yo]);
        if ($st->rowCount() === 0) {
            // Ya se hizo (en este dispositivo o en otro): no cambia nada
            $pdo->rollBack();
            responder(200, cartera($pdo, $yo, $eco));
        }
        // El movimiento es lo que cambia el saldo: los movimientos siempre suman el saldo
        $st = $pdo->prepare('SELECT COALESCE(SUM(importe), 0) AS s FROM movimientos WHERE cuenta_id = ?');
        $st->execute([$yo]);
        $antes = (int) una($st)['s'];
        apuntar($pdo, $yo, $saldo - $antes, 'Traído de este dispositivo', REF_MIGRACION, null, $ahora);
        foreach (array_keys($objetos) as $o) {
            insertar_si_falta($pdo, 'inventario (cuenta_id, objeto, origen, creado) VALUES (?, ?, ?, ?)', [$yo, $o, 'migracion', $ahora]);
        }
        $pdo->commit();
        responder(200, cartera($pdo, $yo, $eco));
    }

    case 'reclamar': {
        [$ref, $tipo] = ref_de($cuerpo['ref'] ?? null);
        if ($tipo === 'migracion' || !array_key_exists($tipo, $eco['limites'])) responder(400, ['error' => 'Esa recompensa no existe.']);
        $maximo = $eco['limites'][$tipo];
        $importe = $cuerpo['importe'] ?? null;
        if (!is_int($importe) || $importe < 0 || $importe > $maximo) responder(400, ['error' => 'Esa cantidad de monedas no vale para esta recompensa.', 'maximo' => $maximo]);
        $motivo = texto($cuerpo['motivo'] ?? '', 80) ?: $tipo;
        $objeto = objeto_de($cuerpo['objeto'] ?? null, $eco);
        limite($pdo, "prog:$yo", OPERACIONES_CUENTA_HORA);
        asegurar_cartera($pdo, $yo);
        $ahora = ahora_ms();
        $pdo->beginTransaction();
        if (!apuntar($pdo, $yo, $importe, $motivo, $ref, $objeto, $ahora)) repetida($pdo, $yo);
        if (str_starts_with($ref, 'cofre:suministros:')) {
            // El cofre gratis: solo si ya se ha llenado (con la hora del servidor)
            $st = $pdo->prepare('UPDATE carteras SET cofre_suministros = ? WHERE cuenta_id = ? AND cofre_suministros <= ?');
            $st->execute([$ahora, $yo, $ahora - $eco['cofre_ms']]);
            if ($st->rowCount() === 0) {
                $pdo->rollBack();
                $f = fila_cartera($pdo, $yo);
                responder(409, ['error' => 'El cofre de suministros todavía no está lleno.', 'espera_ms' => max(0, $f['cofre'] + $eco['cofre_ms'] - $ahora), 'saldo' => $f['saldo'], 'ahora' => $ahora]);
            }
        }
        $pdo->prepare('UPDATE carteras SET saldo = saldo + ?, actualizado = ? WHERE cuenta_id = ?')->execute([$importe, $ahora, $yo]);
        if ($objeto !== null) {
            // Si ya lo tenía, se queda como estaba (el cliente lo cambia por monedas)
            insertar_si_falta($pdo, 'inventario (cuenta_id, objeto, origen, creado) VALUES (?, ?, ?, ?)', [$yo, $objeto, $tipo, $ahora]);
        }
        $saldo = fila_cartera($pdo, $yo)['saldo'];
        $pdo->commit();
        responder(200, ['ok' => true, 'saldo' => $saldo, 'ahora' => $ahora]);
    }

    case 'comprar': {
        [$ref, $tipo] = ref_de($cuerpo['ref'] ?? null);
        // Las refs de compra no pueden chocar con las de las reclamaciones
        if (array_key_exists($tipo, $eco['limites'])) responder(400, ['error' => 'Referencia no válida para una compra.']);
        $objeto = is_string($cuerpo['objeto'] ?? null) ? $cuerpo['objeto'] : '';
        if (str_starts_with($objeto, 'oferta:')) {
            // La oferta del día: su precio lo calcula el servidor y su ref es
            // ella misma, así que cada cuenta la compra una sola vez
            if ($ref !== $objeto) responder(400, ['error' => 'Referencia no válida para una oferta.']);
            [$objeto, $precio] = oferta($objeto, $eco, ahora_ms());
            $motivoBase = 'Oferta del día';
        } else {
            if ($objeto === '' || !array_key_exists($objeto, $eco['precios'])) responder(400, ['error' => 'Eso no está a la venta.']);
            $precio = max(0, $eco['precios'][$objeto]);
            $motivoBase = 'Compra';
        }
        // Los impulsos se gastan: se pueden comprar otra vez y no van al inventario
        $consumible = str_starts_with($objeto, 'impulso:') || str_starts_with($objeto, 'cofre:');
        $motivo = texto($cuerpo['motivo'] ?? '', 80) ?: $motivoBase;
        limite($pdo, "prog:$yo", OPERACIONES_CUENTA_HORA);
        asegurar_cartera($pdo, $yo);
        $ahora = ahora_ms();
        $pdo->beginTransaction();
        if (!apuntar($pdo, $yo, -$precio, $motivo, $ref, $objeto, $ahora)) repetida($pdo, $yo);
        if (!$consumible && lo_tiene($pdo, $yo, $objeto)) {
            $pdo->rollBack();
            responder(409, ['error' => 'Ya tienes ese objeto.', 'saldo' => fila_cartera($pdo, $yo)['saldo']]);
        }
        if ($precio > 0) {
            // Solo si llega: dos compras a la vez nunca dejan el saldo en negativo
            $st = $pdo->prepare('UPDATE carteras SET saldo = saldo - ?, actualizado = ? WHERE cuenta_id = ? AND saldo >= ?');
            $st->execute([$precio, $ahora, $yo, $precio]);
            if ($st->rowCount() === 0) {
                $pdo->rollBack();
                responder(402, ['error' => 'No tienes monedas suficientes.', 'saldo' => fila_cartera($pdo, $yo)['saldo'], 'precio' => $precio]);
            }
        }
        if (!$consumible) {
            try {
                $pdo->prepare('INSERT INTO inventario (cuenta_id, objeto, origen, creado) VALUES (?, ?, ?, ?)')->execute([$yo, $objeto, 'compra', $ahora]);
            } catch (PDOException $e) {
                if (!es_duplicado($e)) throw $e;
                // El mismo objeto comprado a la vez con otra ref: solo cuenta (y cobra) una
                $pdo->rollBack();
                responder(409, ['error' => 'Ya tienes ese objeto.', 'saldo' => fila_cartera($pdo, $yo)['saldo']]);
            }
        }
        $saldo = fila_cartera($pdo, $yo)['saldo'];
        $pdo->commit();
        responder(200, ['ok' => true, 'saldo' => $saldo, 'objeto' => $objeto, 'ahora' => $ahora]);
    }
}
