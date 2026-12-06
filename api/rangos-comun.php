<?php
// Piezas que comparten la tabla de rangos contra la IA (rangos.php) y el
// registro de partidas en línea (partidas.php): temporadas y limpieza de lo
// que se enseña de cada jugador. No se sirve solo (api/.htaccess lo bloquea).

declare(strict_types=1);

function temporada_valida($t): bool {
    return is_string($t) && preg_match('/^\d{4}-[1-6]$/', $t) === 1;
}

/** Temporada de un momento (dos meses: ene-feb = 1 … nov-dic = 6), como seasonOf() del juego. */
function temporada_de(int $t): string {
    return gmdate('Y', $t) . '-' . (intdiv((int) gmdate('n', $t) - 1, 2) + 1);
}

/** ¿Es la temporada de ahora, o la de al lado? (el reloj del jugador puede ir un día por delante o por detrás) */
function temporada_actual(string $t): bool {
    $ahora = time();
    return in_array($t, [temporada_de($ahora), temporada_de($ahora - 2 * 86400), temporada_de($ahora + 2 * 86400)], true);
}

function color($v): string {
    return is_string($v) && preg_match('/^#[0-9a-fA-F]{6}$/', $v) ? strtolower($v) : '#888888';
}

function emblema($e): string {
    $e = is_array($e) ? $e : [];
    $palabra = fn($v, $d) => is_string($v) && preg_match('/^[a-z]{2,12}$/', $v) ? $v : $d;
    $limpio = [
        'shape' => $palabra($e['shape'] ?? null, 'escudo'),
        'symbol' => $palabra($e['symbol'] ?? null, 'estrella'),
        'bg' => color($e['bg'] ?? null),
        'fg' => color($e['fg'] ?? null),
        'flag' => is_string($e['flag'] ?? null) && preg_match('/^[a-z]{2,3}(-[a-z0-9]{2,5})?$/', $e['flag']) ? $e['flag'] : '',
    ];
    return json_encode($limpio);
}

function entero($v, int $min, int $max): int {
    return is_numeric($v) ? max($min, min($max, (int) $v)) : $min;
}
