<?php
// Las cuentas del rango EN LÍNEA, en el servidor: las mismas que hace el juego
// en src/rangos.js (applyRoomResult, plParts, applyChange y ensureSeason), para
// que la tabla oficial la calcule el servidor con los resultados validados y
// no con los PL que diga cada navegador. No se sirve solo (api/.htaccess).
//
// Si cambia la fórmula del juego, cambia aquí igual: tests/api-partidas.test.js
// pasa las mismas partidas por las dos y comprueba que dan lo mismo.

declare(strict_types=1);

// Primer punto de cada liga (las dos últimas, Maestro y Challenger, sin divisiones)
const LIGA_BASES = [0, 400, 800, 1200, 1600, 2000, 2400, 2800];
const LIGAS_SIN_DIVISION = 6;      // índice de la primera liga sin divisiones
const PUNTOS_MAX = 5000;
const COLOCACION_PARTIDAS = 5;
const ESCUDO_PARTIDAS = 3;
const MMR_INICIAL = 1000.0;

function f_entre(float $v, float $a, float $b): float {
    return max($a, min($b, $v));
}

/** Math.round de JavaScript: al entero más cercano, y los medios hacia arriba (round() de PHP los aleja de cero). */
function f_redondeo(float $v): int {
    $b = floor($v);
    return (int) ($v - $b >= 0.5 ? $b + 1 : $b);
}

/** Índice de la liga de unos puntos (0 = Hierro … 7 = Challenger). */
function f_liga(int $puntos): int {
    $i = count(LIGA_BASES) - 1;
    while ($i > 0 && $puntos < LIGA_BASES[$i]) $i--;
    return $i;
}

/** Índice de división (para saber si se sube): 0 = Hierro IV … 23 = Diamante I, 24+ las ligas sin división. */
function f_division(int $puntos): int {
    $p = (int) f_entre($puntos, 0, PUNTOS_MAX);
    $i = f_liga($p);
    return $i >= LIGAS_SIN_DIVISION ? 24 + ($i - LIGAS_SIN_DIVISION) : intdiv($p, 100);
}

/** Primer punto de la división de `puntos` (lo que protege el escudo). */
function f_suelo(int $puntos): int {
    $p = (int) f_entre($puntos, 0, PUNTOS_MAX);
    $i = f_liga($p);
    return $i >= LIGAS_SIN_DIVISION ? LIGA_BASES[$i] : intdiv($p, 100) * 100;
}

/** Puntos con los que se sale de la colocación, según el MMR. */
function f_puntos_de_mmr(float $mmr): int {
    return (int) f_entre(f_redondeo(($mmr - 700) * 2), 0, 2300);
}

/** MMR que corresponde a unos puntos. */
function f_mmr_de_puntos(int $puntos): float {
    return $puntos / 2 + 700;
}

/** Rango en línea de alguien que aún no ha jugado esta temporada. */
function rango_nuevo(string $temporada): array {
    return ['temporada' => $temporada, 'mmr' => MMR_INICIAL, 'puntos' => 0, 'colocacion' => 0, 'escudo' => 0, 'partidas' => 0, 'victorias' => 0, 'mejor' => 0];
}

/**
 * Cambio de temporada (reinicio suave, como ensureSeason del juego): el MMR
 * se acerca a la mitad al de partida, quien jugó la anterior repite solo dos
 * partidas de colocación y los puntos salen de ese MMR, 200 por debajo.
 */
function rango_temporada(array $r, string $temporada): array {
    if ($r['temporada'] === $temporada) return $r;
    $jugo = $r['partidas'] > 0;
    $r['temporada'] = $temporada;
    $r['mmr'] = MMR_INICIAL + ($r['mmr'] - MMR_INICIAL) * 0.5;
    $r['colocacion'] = $jugo ? COLOCACION_PARTIDAS - 2 : 0;
    $r['puntos'] = $jugo ? max(0, f_puntos_de_mmr($r['mmr']) - 200) : 0;
    $r['mejor'] = $r['puntos'];
    $r['partidas'] = 0;
    $r['victorias'] = 0;
    $r['escudo'] = 0;
    return $r;
}

/**
 * Resultado de una sala clasificatoria para el rango `$r`: `$puesto` de `$de`
 * naciones (0 = sin puesto: el último) y los demás jugadores
 * `$rivales` = [['mmr' => float, 'puesto' => int], …] (puesto 0 = sin puesto,
 * por detrás). Devuelve [rango nuevo, ['delta' => PL, 'mmr' => cambio de MMR,
 * 'colocacion' => bool, 'victoria' => bool]].
 */
function sala_resultado(array $r, int $puesto, int $de, array $rivales, bool $abandono): array {
    $perf = $puesto <= 0 ? 0.0 : ($de <= 1 ? 1.0 : 1 - ($puesto - 1) / ($de - 1));
    $mio = $puesto > 0 ? (float) $puesto : INF;
    $s = 0.0;
    $e = 0.0;
    $eRango = 0.0;
    foreach ($rivales as $h) {
        $suyo = ($h['puesto'] ?? 0) > 0 ? (float) $h['puesto'] : INF;
        $s += $mio < $suyo ? 1.0 : ($mio == $suyo ? 0.5 : 0.0);
        $su = (float) ($h['mmr'] ?? MMR_INICIAL);
        $e += 1 / (1 + 10 ** (($su - $r['mmr']) / 400));
        $eRango += 1 / (1 + 10 ** (($su - f_mmr_de_puntos($r['puntos'])) / 400));
    }
    $n = max(1, count($rivales));
    $elo = ($s - $e) / $n;
    $eloRango = ($s - $eRango) / $n;
    $naciones = $perf - 0.75;
    $victoria = !$abandono && $puesto === 1;
    $enColocacion = $r['colocacion'] < COLOCACION_PARTIDAS;
    $k = $enColocacion ? 96 : 48;
    // Los PL: lo que diste frente a los demás y entre las naciones, el ajuste
    // por tu nivel y el extra por ganar, dentro de los límites por partida
    $retraso = f_entre(($r['mmr'] - f_mmr_de_puntos($r['puntos'])) / 50, -10, 10);
    $ganado = 45 * $eloRango + 12 * $naciones;
    $pl = f_entre($ganado + $retraso + ($victoria ? 8 : 0), -35, 50);
    if ($ganado >= 0 && $pl < 1) $pl = 1; // hacerlo mejor de lo esperado nunca resta
    $pl = f_redondeo($pl);

    $antes = $r['puntos'];
    $cambioMmr = $k * $elo + 20 * $naciones;
    $r['mmr'] = f_entre($r['mmr'] + $cambioMmr, 0, 4000);
    $r['partidas']++;
    if ($victoria) $r['victorias']++;
    if ($enColocacion) {
        $r['colocacion']++;
        if ($r['colocacion'] >= COLOCACION_PARTIDAS) $r['puntos'] = max($r['puntos'], f_puntos_de_mmr($r['mmr']));
    } else {
        $despues = (int) f_entre($antes + $pl, 0, PUNTOS_MAX);
        if ($r['escudo'] > 0) {
            $suelo = f_suelo($antes);
            if ($despues < $suelo) $despues = $suelo;
            $r['escudo']--;
        }
        if (f_division($despues) > f_division($antes)) $r['escudo'] = ESCUDO_PARTIDAS;
        $r['puntos'] = $despues;
    }
    $r['mejor'] = max($r['mejor'], $r['puntos']);
    return [$r, ['delta' => $r['puntos'] - $antes, 'mmr' => $cambioMmr, 'colocacion' => $enColocacion, 'victoria' => $victoria]];
}
