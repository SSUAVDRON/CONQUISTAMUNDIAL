<?php
// Entrar con Google y con Apple: qué proveedores están activos y cómo se
// comprueba el «token de identidad» (un JWT firmado por Google o por Apple)
// que el navegador recibe al pulsar su botón. Lo usa cuentas.php. No se sirve
// solo (api/.htaccess lo bloquea).
//
// Activarlos: el identificador público de cada uno (no es secreto: va en la
// página) en api/proveedores.json { "google": "….apps.googleusercontent.com",
// "apple": "com.ejemplo.web" }, o en trinchera-config.php (google_cliente,
// apple_cliente), o en TRINCHERA_GOOGLE_CLIENTE / TRINCHERA_APPLE_CLIENTE.
// Sin identificador, ese botón no sale. No hace falta ninguna clave secreta:
// solo se usa el token de identidad, nunca el código de autorización.
//
// Comprobación del token:
// - firma RS256 con las claves públicas del proveedor (JWKS), que se guardan
//   en la base de datos 6 horas y se vuelven a pedir si llega una clave nueva
//   (como mucho cada 5 minutos);
// - emisor (iss), destinatario (aud = nuestro identificador), caducidad (exp,
//   con un minuto de margen) y fecha de emisión (iat, no del futuro);
// - nonce de un solo uso que antes ha dado el servidor (acción «nonce»):
//   un token copiado de otro sitio no sirve dos veces.
// En pruebas: TRINCHERA_PROVEEDORES=/ruta.json y TRINCHERA_JWKS_GOOGLE /
// TRINCHERA_JWKS_APPLE=/ruta/claves.json (archivo local en vez de la URL).
declare(strict_types=1);

const PROVEEDORES = [
    'google' => ['nombre' => 'Google', 'iss' => ['https://accounts.google.com', 'accounts.google.com'], 'jwks' => 'https://www.googleapis.com/oauth2/v3/certs'],
    'apple' => ['nombre' => 'Apple', 'iss' => ['https://appleid.apple.com'], 'jwks' => 'https://appleid.apple.com/auth/keys'],
];
const JWKS_HORAS = 6;                  // claves públicas guardadas
const JWKS_REINTENTO = 300;            // segundos entre dos descargas por una clave desconocida
const NONCE_MIN = 15;                  // minutos que vale un nonce
const TOKEN_MAX = 8192;                // bytes de un token de identidad
// Correo de relleno para las cuentas sin correo (Apple puede no darlo): .invalid
// es un dominio reservado que nunca existe
const SIN_CORREO = '@sin-correo.invalid';

/** Identificadores públicos de los proveedores activos: ['google' => '…', 'apple' => '…']. */
function proveedores_activos(array $c): array {
    $archivo = getenv('TRINCHERA_PROVEEDORES') ?: __DIR__ . '/proveedores.json';
    $json = is_file($archivo) ? json_decode((string) file_get_contents($archivo), true) : null;
    $out = [];
    foreach (array_keys(PROVEEDORES) as $p) {
        $id = getenv('TRINCHERA_' . strtoupper($p) . '_CLIENTE') ?: ($c[$p . '_cliente'] ?? '') ?: (is_array($json) ? ($json[$p] ?? '') : '');
        if (is_string($id) && preg_match('/^[A-Za-z0-9._-]{3,200}$/', $id)) $out[$p] = $id;
    }
    return $out;
}

/** Tablas de los nonces y de las claves públicas (se crean la primera vez). */
function preparar_identidad(PDO $pdo): void {
    $charset = es_mysql($pdo) ? ' DEFAULT CHARSET=utf8mb4' : '';
    $pdo->exec("CREATE TABLE IF NOT EXISTS nonces (
        h CHAR(64) PRIMARY KEY,
        caduca BIGINT NOT NULL
    )$charset");
    $pdo->exec('CREATE TABLE IF NOT EXISTS claves_proveedor (
        proveedor VARCHAR(20) PRIMARY KEY,
        jwks ' . (es_mysql($pdo) ? 'MEDIUMTEXT' : 'TEXT') . " NOT NULL,
        pedido BIGINT NOT NULL
    )$charset");
}

function hash_nonce(array $c, string $nonce): string {
    return hash('sha256', ($c['sal'] ?? '') . 'nonce:' . $nonce);
}

/** Un nonce nuevo (el navegador se lo pasa a Google o Apple, y vuelve dentro del token). */
function nuevo_nonce(PDO $pdo, array $c): string {
    $nonce = bin2hex(random_bytes(24));
    $ahora = time();
    $pdo->prepare('INSERT INTO nonces (h, caduca) VALUES (?, ?)')->execute([hash_nonce($c, $nonce), $ahora + NONCE_MIN * 60]);
    if (random_int(0, 19) === 0) $pdo->prepare('DELETE FROM nonces WHERE caduca < ?')->execute([$ahora]);
    return $nonce;
}

/** Gasta el nonce: true si existía y no había caducado (solo vale una vez). */
function gastar_nonce(PDO $pdo, array $c, $nonce): bool {
    if (!is_string($nonce) || !preg_match('/^[0-9a-f]{48}$/', $nonce)) return false;
    $st = $pdo->prepare('DELETE FROM nonces WHERE h = ? AND caduca >= ?');
    $st->execute([hash_nonce($c, $nonce), time()]);
    return $st->rowCount() === 1;
}

function b64url(string $s): string {
    $s = strtr($s, '-_', '+/');
    $r = base64_decode($s . str_repeat('=', (4 - strlen($s) % 4) % 4), true);
    return $r === false ? '' : $r;
}

/** Un trozo DER (etiqueta, longitud y valor). */
function der(int $etiqueta, string $valor): string {
    $l = strlen($valor);
    if ($l < 0x80) $len = chr($l);
    else {
        $b = ltrim(pack('N', $l), "\x00");
        $len = chr(0x80 | strlen($b)) . $b;
    }
    return chr($etiqueta) . $len . $valor;
}

/** Clave pública RSA de un JWK (n, e) en PEM, para openssl_verify. */
function jwk_pem(array $k): ?string {
    if (($k['kty'] ?? '') !== 'RSA' || !is_string($k['n'] ?? null) || !is_string($k['e'] ?? null)) return null;
    $n = b64url($k['n']);
    $e = b64url($k['e']);
    if (strlen($n) < 128 || $e === '') return null;
    $entero = fn(string $b): string => der(0x02, ord($b[0]) > 0x7f ? "\x00" . $b : $b);
    $rsa = der(0x30, $entero($n) . $entero($e));
    // rsaEncryption (1.2.840.113549.1.1.1) y NULL
    $algoritmo = der(0x30, der(0x06, "\x2a\x86\x48\x86\xf7\x0d\x01\x01\x01") . der(0x05, ''));
    $spki = der(0x30, $algoritmo . der(0x03, "\x00" . $rsa));
    return "-----BEGIN PUBLIC KEY-----\n" . chunk_split(base64_encode($spki), 64, "\n") . "-----END PUBLIC KEY-----\n";
}

/** Descarga las claves públicas del proveedor (o las lee de un archivo, en pruebas). */
function descargar_jwks(string $proveedor): ?array {
    $url = getenv('TRINCHERA_JWKS_' . strtoupper($proveedor)) ?: PROVEEDORES[$proveedor]['jwks'];
    if (!str_starts_with($url, 'https://')) {
        $raw = is_file($url) ? (string) file_get_contents($url) : '';
    } elseif (function_exists('curl_init')) {
        $h = curl_init($url);
        curl_setopt_array($h, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 6, CURLOPT_CONNECTTIMEOUT => 4, CURLOPT_FOLLOWLOCATION => false]);
        $raw = (string) curl_exec($h);
        if (curl_getinfo($h, CURLINFO_HTTP_CODE) !== 200) $raw = '';
        curl_close($h);
    } else {
        $raw = (string) @file_get_contents($url, false, stream_context_create(['http' => ['timeout' => 6]]));
    }
    $j = json_decode($raw, true);
    return is_array($j) && is_array($j['keys'] ?? null) ? $j : null;
}

/** La clave pública `kid` del proveedor (en PEM), o null si no existe. */
function clave_publica(PDO $pdo, string $proveedor, string $kid): ?string {
    $st = $pdo->prepare('SELECT jwks, pedido FROM claves_proveedor WHERE proveedor = ?');
    $st->execute([$proveedor]);
    $f = una($st);
    $ahora = time();
    $jwks = $f ? json_decode($f['jwks'], true) : null;
    $buscar = function ($jwks) use ($kid): ?array {
        foreach (is_array($jwks) ? ($jwks['keys'] ?? []) : [] as $k) {
            if (is_array($k) && ($k['kid'] ?? null) === $kid) return $k;
        }
        return null;
    };
    $k = $buscar($jwks);
    $viejas = !$f || (int) $f['pedido'] < $ahora - JWKS_HORAS * 3600;
    // Claves viejas, o una clave nueva que aún no tenemos (Google las cambia cada pocos días)
    if ($viejas || (!$k && (int) $f['pedido'] < $ahora - JWKS_REINTENTO)) {
        $nuevas = descargar_jwks($proveedor);
        if ($nuevas) {
            $json = json_encode($nuevas);
            if ($f) $pdo->prepare('UPDATE claves_proveedor SET jwks = ?, pedido = ? WHERE proveedor = ?')->execute([$json, $ahora, $proveedor]);
            else {
                try {
                    $pdo->prepare('INSERT INTO claves_proveedor (proveedor, jwks, pedido) VALUES (?, ?, ?)')->execute([$proveedor, $json, $ahora]);
                } catch (PDOException $e) {
                    // Otra petición las guardó a la vez: da igual cuál quede
                    if (!str_starts_with((string) $e->getCode(), '23')) throw $e;
                }
            }
            $k = $buscar($nuevas);
        }
    }
    return $k ? jwk_pem($k) : null;
}

/**
 * Comprueba el token de identidad de `proveedor` y devuelve sus datos (sub,
 * email…). Responde 401 si no vale (firma, emisor, destinatario, caducidad o nonce).
 */
function verificar_identidad(PDO $pdo, array $c, string $proveedor, string $cliente, $jwt): array {
    $nombre = PROVEEDORES[$proveedor]['nombre'];
    $mal = fn(string $por) => responder(401, ['error' => "No se ha podido comprobar tu cuenta de $nombre. Vuelve a intentarlo.", 'motivo' => $por]);
    if (!is_string($jwt) || strlen($jwt) > TOKEN_MAX || substr_count($jwt, '.') !== 2) $mal('formato');
    [$h64, $p64, $f64] = explode('.', $jwt);
    $cab = json_decode(b64url($h64), true);
    $p = json_decode(b64url($p64), true);
    $firma = b64url($f64);
    if (!is_array($cab) || !is_array($p) || $firma === '') $mal('formato');
    // Solo RS256 (nunca «none» ni HS256 con la clave pública como secreto)
    if (($cab['alg'] ?? '') !== 'RS256' || !is_string($cab['kid'] ?? null) || strlen($cab['kid']) > 100) $mal('algoritmo');
    $pem = clave_publica($pdo, $proveedor, $cab['kid']);
    if (!$pem) $mal('clave');
    if (openssl_verify("$h64.$p64", $firma, $pem, OPENSSL_ALGO_SHA256) !== 1) $mal('firma');
    if (!in_array($p['iss'] ?? null, PROVEEDORES[$proveedor]['iss'], true)) $mal('emisor');
    $aud = $p['aud'] ?? null;
    if (!(is_string($aud) ? hash_equals($cliente, $aud) : is_array($aud) && in_array($cliente, $aud, true))) $mal('destinatario');
    $ahora = time();
    if (!is_numeric($p['exp'] ?? null) || (int) $p['exp'] < $ahora - 60) responder(401, ['error' => "El inicio con $nombre ha caducado. Vuelve a intentarlo.", 'motivo' => 'caducado']);
    if (is_numeric($p['iat'] ?? null) && (int) $p['iat'] > $ahora + 300) $mal('fecha');
    if (!is_string($p['sub'] ?? null) || $p['sub'] === '' || strlen($p['sub']) > 190) $mal('sujeto');
    if (!gastar_nonce($pdo, $c, $p['nonce'] ?? null)) responder(401, ['error' => "El inicio con $nombre ha caducado. Vuelve a intentarlo.", 'motivo' => 'nonce']);
    return $p;
}

/** El correo del token si el proveedor dice que está verificado (en minúsculas), o ''. */
function correo_verificado(array $p): string {
    $v = $p['email_verified'] ?? false;
    $e = is_string($p['email'] ?? null) ? mb_strtolower(trim($p['email'])) : '';
    return ($v === true || $v === 'true') && $e !== '' && strlen($e) <= 190 && filter_var($e, FILTER_VALIDATE_EMAIL) ? $e : '';
}

/** Correo de relleno, único por proveedor y sujeto, para las cuentas sin correo. */
function correo_relleno(array $c, string $proveedor, string $sub): string {
    return $proveedor . '.' . substr(hash('sha256', ($c['sal'] ?? '') . "$proveedor:$sub"), 0, 20) . SIN_CORREO;
}

/** Cómo entra la cuenta: si tiene contraseña y con qué proveedores. */
function acceso(PDO $pdo, int $cuentaId): array {
    $st = $pdo->prepare('SELECT hash FROM cuentas WHERE id = ?');
    $st->execute([$cuentaId]);
    $f = una($st);
    $st = $pdo->prepare('SELECT proveedor FROM cuenta_proveedores WHERE cuenta_id = ? ORDER BY proveedor');
    $st->execute([$cuentaId]);
    $prov = array_values(array_filter(array_column($st->fetchAll(), 'proveedor'), fn($x) => isset(PROVEEDORES[$x])));
    $st->closeCursor();
    return ['clave' => $f ? tiene_clave($f['hash']) : false, 'proveedores' => $prov];
}

/** ¿El hash guardado es de una contraseña de verdad? (las cuentas de Google o Apple guardan «!») */
function tiene_clave(string $hash): bool {
    return $hash !== '' && $hash[0] !== '!';
}
