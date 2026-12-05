<?php
// Cuentas de Trinchera (para la web de Hostinger): crear cuenta, entrar con
// correo y contraseña y guardar el perfil entero en el servidor.
//
//   POST api/cuentas.php  { "accion": "…", … }   (siempre JSON; el token va en
//   el cuerpo porque Hostinger quita la cabecera Authorization)
//
//   registro       { email, password, nombre }      → { token, cuenta }
//   entrar         { email, password }              → { token, cuenta }
//   salir          { token }                        → { ok }
//   yo             { token }                        → { cuenta }
//   perfil_leer    { token }                        → { perfil|null, version }
//   perfil_guardar { token, perfil, version }       → { ok, version }
//                  409 { perfil, version } si otro dispositivo guardó antes
//   proveedores    {}                               → { proveedores: [{ id, cliente }] }  (Google y Apple activos)
//   nonce          {}                               → { nonce }  (de un uso, 15 min: va dentro del token del proveedor)
//   proveedor      { proveedor, credencial, nombre } → { token, cuenta, acceso, nueva, vinculada }
//                  (entrar con Google o Apple: credencial = su token de identidad)
//   borrar_cuenta  { token, password }              → { ok }  (todo lo de la cuenta, también amigos, clan y cartera;
//                  las cuentas sin contraseña, de Google o Apple, confirman con { confirmar: "BORRAR" })
//   recuperar      { email }                        → { ok, mensaje }  (siempre la misma respuesta: no
//                  dice si la cuenta existe; si existe, manda por correo un enlace #/recuperar/<token>)
//   restablecer    { token, password }              → { token, cuenta, mensaje }  (contraseña nueva;
//                  el enlace vale una vez y 30 minutos, y se cierran las demás sesiones)
//
// Amigos y clanes: social.php. Monedas y objetos de la cuenta: progreso.php.
//
// Seguridad: contraseñas con password_hash (bcrypt) y de 8 caracteres como
// mínimo; el token de sesión es aleatorio (32 bytes) y se guarda solo su
// sha-256 con la sal; las sesiones caducan a los 180 días sin uso. Límites
// por IP y por correo para registros y entradas. Perfil de 64 KB como mucho.
//
// Recuperar la contraseña: token aleatorio de 32 bytes del que se guarda solo
// su sha-256 con la sal, de un uso, que caduca a los 30 minutos (pedir otro
// anula el anterior); límites por conexión y por correo; el enlace se arma
// con la dirección pública configurada (nunca con la cabecera Host que manda
// el navegador) y el correo sale con mail() del servidor. En pruebas,
// TRINCHERA_CORREO_ARCHIVO=/ruta guarda los correos en ese archivo.
//
// Google y Apple (identidad.php): el navegador recibe del proveedor un token
// de identidad firmado y lo manda aquí, que comprueba la firma, el destinatario
// y el nonce. La tabla cuenta_proveedores une (proveedor, sujeto) → cuenta. La
// primera vez: si el proveedor da un correo verificado que ya tiene cuenta, se
// vincula a ella, y la contraseña que tuviera DEJA de valer y se cierran sus
// sesiones: al registrarse con correo no se comprueba que el correo sea de
// quien lo escribe, así que esa contraseña pudo ponerla otra persona antes
// (y se quedaría dentro de la cuenta del dueño del correo). Se puede poner
// otra con «¿Olvidaste la contraseña?», que sí pasa por el correo. Si no
// había cuenta, una nueva sin contraseña (hash «!») y, si no hay correo, con
// uno de relleno que no existe (…@sin-correo.invalid).
//
// En pruebas: TRINCHERA_DSN=sqlite:/ruta/base.db (ver comun.php).

declare(strict_types=1);

require __DIR__ . '/comun.php';
require __DIR__ . '/sesion.php';
require __DIR__ . '/social-comun.php';
require __DIR__ . '/progreso-comun.php';
require __DIR__ . '/identidad.php';

const PERFIL_MAX = 65536;              // bytes del perfil en JSON
define('REGISTROS_IP_HORA', max(1, (int) (getenv('TRINCHERA_REGISTROS_HORA') ?: 10)));
const ENTRADAS_IP_HORA = 60;
// Intentos de entrar con un correo: 10 cada 15 minutos desde una misma
// conexión (quien falla se bloquea a sí mismo, no al dueño de la cuenta, que
// entra desde otra) y 100 desde donde sea (contra quien prueba desde muchas)
const ENTRADAS_CORREO_15MIN = 10;
const ENTRADAS_CORREO_TOTAL_15MIN = 100;
// Hash de relleno (de una contraseña que nadie tiene) para los correos que no existen
const DUMMY_HASH = '$2y$10$YZkO2steD8kdIz.v/Z9htuMas/IOsQp2FoSaydnQAr3DeoAmh3lLe';
define('GUARDADOS_CUENTA_HORA', max(1, (int) (getenv('TRINCHERA_GUARDADOS_HORA') ?: 240)));
const RECUPERAR_MIN = 30;              // minutos que vale un enlace para cambiar la contraseña
const RECUPERAR_IP_HORA = 10;
const RECUPERAR_CORREO_HORA = 3;
const RESTABLECER_IP_HORA = 20;
const NONCES_IP_HORA = 120;
const RECUPERAR_MENSAJE = 'Si hay una cuenta con ese correo, te hemos enviado un enlace para elegir otra contraseña. Caduca en 30 minutos; mira también en «correo no deseado».';

/** Tabla de los enlaces para cambiar la contraseña (solo el hash del token). */
function preparar_recuperacion(PDO $pdo): void {
    $charset = es_mysql($pdo) ? ' DEFAULT CHARSET=utf8mb4' : '';
    $pdo->exec("CREATE TABLE IF NOT EXISTS recuperaciones (
        token CHAR(64) PRIMARY KEY,
        cuenta_id BIGINT NOT NULL,
        creado BIGINT NOT NULL,
        caduca BIGINT NOT NULL
    )$charset");
}

function hash_recuperacion(array $c, string $token): string {
    return hash('sha256', ($c['sal'] ?? '') . 'recuperar:' . $token);
}

/**
 * Dirección pública del juego para los enlaces del correo: la configurada
 * (`url` en trinchera-config.php o TRINCHERA_URL) o la de este servidor si su
 * nombre está en la lista de permitidos. Nunca una que pueda inventar quien
 * hace la petición (la cabecera Host), para que nadie mande enlaces a su web.
 */
function url_publica(array $c): string {
    $fija = !empty($c['url']) ? $c['url'] : (getenv('TRINCHERA_URL') ?: '');
    if ($fija) return rtrim($fija, '/') . '/';
    $hosts = ['blue-snake-656209.hostingersite.com'];
    if (!empty($c['hosts']) && is_array($c['hosts'])) $hosts = array_merge($hosts, $c['hosts']);
    $host = strtolower((string) ($_SERVER['HTTP_HOST'] ?? ''));
    if (!in_array($host, $hosts, true)) $host = $hosts[0];
    // La carpeta del juego: la de api/ hacia arriba (…/prueba/ en la de pruebas)
    $dir = rtrim(str_replace('\\', '/', dirname(dirname((string) ($_SERVER['SCRIPT_NAME'] ?? '/api/cuentas.php')))), '/');
    // …/web/api/ es la copia publicada de producción: el juego está en la raíz
    if ($dir === '/web') $dir = '';
    return 'https://' . $host . $dir . '/';
}

/** Manda un correo de texto (o lo guarda en un archivo, en pruebas). */
function enviar_correo(array $c, string $para, string $asunto, string $texto): bool {
    $archivo = getenv('TRINCHERA_CORREO_ARCHIVO');
    if ($archivo) {
        return file_put_contents($archivo, json_encode(['para' => $para, 'asunto' => $asunto, 'texto' => $texto], JSON_UNESCAPED_UNICODE) . "\n", FILE_APPEND | LOCK_EX) !== false;
    }
    if (!function_exists('mail')) return false;
    $host = parse_url(url_publica($c), PHP_URL_HOST) ?: 'localhost';
    $de = !empty($c['correo']) ? $c['correo'] : 'Trinchera <no-responder@' . $host . '>';
    $cabeceras = implode("\r\n", [
        'From: ' . $de,
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: 8bit',
        'Auto-Submitted: auto-generated',
    ]);
    return @mail($para, '=?UTF-8?B?' . base64_encode($asunto) . '?=', $texto, $cabeceras);
}

function correo_valido($v): string {
    $e = is_string($v) ? mb_strtolower(trim($v)) : '';
    if (strlen($e) > 190 || !filter_var($e, FILTER_VALIDATE_EMAIL)) responder(400, ['error' => 'Ese correo no parece válido.', 'campo' => 'email']);
    return $e;
}

function contrasena($v, bool $nueva): string {
    $p = is_string($v) ? $v : '';
    if ($nueva && mb_strlen($p) < 8) responder(400, ['error' => 'La contraseña tiene que tener al menos 8 caracteres.', 'campo' => 'password']);
    if (strlen($p) > 200) responder(400, ['error' => 'La contraseña es demasiado larga.', 'campo' => 'password']);
    if ($p === '') responder(400, ['error' => 'Escribe tu contraseña.', 'campo' => 'password']);
    return $p;
}

$c = configuracion();
$pdo = conectar($c);
preparar_cuentas($pdo);
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') responder(405, ['error' => 'Método no permitido.']);
$cuerpo = leer_json(PERFIL_MAX + 4096);
$accion = is_string($cuerpo['accion'] ?? null) ? $cuerpo['accion'] : '';
$ip = ip_hash($c);

switch ($accion) {
    case 'proveedores': {
        // Google y Apple, los que tengan su identificador configurado
        $lista = [];
        foreach (proveedores_activos($c) as $id => $cliente) $lista[] = ['id' => $id, 'cliente' => $cliente];
        responder(200, ['proveedores' => $lista]);
    }

    case 'nonce': {
        if (!proveedores_activos($c)) responder(400, ['error' => 'Este servidor no tiene Google ni Apple.']);
        if (!dentro_del_limite($pdo, 'non:' . $ip, 3600, NONCES_IP_HORA)) responder(429, ['error' => 'Demasiados intentos desde esta conexión. Prueba más tarde.']);
        preparar_identidad($pdo);
        responder(200, ['nonce' => nuevo_nonce($pdo, $c)]);
    }

    case 'proveedor': {
        // Entrar (o crear la cuenta) con Google o Apple
        $activos = proveedores_activos($c);
        $prov = is_string($cuerpo['proveedor'] ?? null) ? $cuerpo['proveedor'] : '';
        if (!isset($activos[$prov])) responder(400, ['error' => 'Esa forma de entrar no está disponible.']);
        if (!dentro_del_limite($pdo, 'ent:' . $ip, 3600, ENTRADAS_IP_HORA)) responder(429, ['error' => 'Demasiados intentos desde esta conexión. Prueba más tarde.']);
        preparar_identidad($pdo);
        $datos = verificar_identidad($pdo, $c, $prov, $activos[$prov], $cuerpo['credencial'] ?? null);
        $sub = $datos['sub'];
        $email = correo_verificado($datos);
        $nueva = false;
        $vinculada = false;
        $claveRetirada = false;
        $pdo->beginTransaction();
        try {
            $st = $pdo->prepare('SELECT cuenta_id FROM cuenta_proveedores WHERE proveedor = ? AND sujeto = ?');
            $st->execute([$prov, $sub]);
            $f = una($st);
            $id = $f ? (int) $f['cuenta_id'] : 0;
            $unida = $id > 0;
            if (!$id && $email !== '') {
                // Ya tenía cuenta con ese correo (verificado por el proveedor): se vincula
                $st = $pdo->prepare('SELECT id, hash FROM cuentas WHERE email = ?');
                $st->execute([$email]);
                $f = una($st);
                if ($f) {
                    $id = (int) $f['id'];
                    $vinculada = true;
                    if (tiene_clave($f['hash'])) {
                        // Esa contraseña se puso sin comprobar el correo: pudo
                        // ser de otra persona. Deja de valer, y sus sesiones también
                        $pdo->prepare('UPDATE cuentas SET hash = ? WHERE id = ?')->execute(['!', $id]);
                        $pdo->prepare('DELETE FROM sesiones WHERE cuenta_id = ?')->execute([$id]);
                        $claveRetirada = true;
                    }
                }
            }
            if (!$id) {
                if (!dentro_del_limite($pdo, 'reg:' . $ip, 3600, REGISTROS_IP_HORA)) {
                    $pdo->rollBack();
                    responder(429, ['error' => 'Demasiadas cuentas nuevas desde esta conexión. Prueba más tarde.']);
                }
                $nombre = texto($cuerpo['nombre'] ?? '', 18) ?: 'Comandante';
                // Sin correo verificado (o con uno que ya usa otra cuenta): uno de relleno
                $libre = $email !== '';
                if ($libre) {
                    $st = $pdo->prepare('SELECT id FROM cuentas WHERE email = ?');
                    $st->execute([$email]);
                    $libre = !una($st);
                }
                $pdo->prepare('INSERT INTO cuentas (email, nombre, hash, creado) VALUES (?, ?, ?, ?)')
                    ->execute([$libre ? $email : correo_relleno($c, $prov, $sub), $nombre, '!', time()]);
                $id = (int) $pdo->lastInsertId();
                $nueva = true;
            }
            if (!$unida) {
                $pdo->prepare('INSERT INTO cuenta_proveedores (proveedor, sujeto, cuenta_id, creado) VALUES (?, ?, ?, ?)')->execute([$prov, $sub, $id, time()]);
            }
            $token = nueva_sesion($pdo, $c, $id);
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            throw $e;
        }
        $st = $pdo->prepare('SELECT email, nombre FROM cuentas WHERE id = ?');
        $st->execute([$id]);
        responder(200, ['token' => $token, 'cuenta' => publica(una($st)), 'acceso' => acceso($pdo, $id), 'nueva' => $nueva, 'vinculada' => $vinculada, 'clave_retirada' => $claveRetirada]);
    }

    case 'registro': {
        $email = correo_valido($cuerpo['email'] ?? null);
        $password = contrasena($cuerpo['password'] ?? null, true);
        $nombre = texto($cuerpo['nombre'] ?? '', 18) ?: texto(explode('@', $email)[0], 18) ?: 'Jugador';
        if (!dentro_del_limite($pdo, 'reg:' . $ip, 3600, REGISTROS_IP_HORA)) responder(429, ['error' => 'Demasiadas cuentas nuevas desde esta conexión. Prueba más tarde.']);
        $st = $pdo->prepare('SELECT id, hash FROM cuentas WHERE email = ?');
        $st->execute([$email]);
        $ya = una($st);
        if ($ya) responder(409, ['error' => tiene_clave($ya['hash']) ? 'Ya hay una cuenta con ese correo. ¿Quieres entrar?' : 'Ya hay una cuenta con ese correo: entra con Google o Apple.', 'campo' => 'email']);
        $pdo->beginTransaction();
        try {
            $pdo->prepare('INSERT INTO cuentas (email, nombre, hash, creado) VALUES (?, ?, ?, ?)')
                ->execute([$email, $nombre, password_hash($password, PASSWORD_DEFAULT), time()]);
            $id = (int) $pdo->lastInsertId();
            $token = nueva_sesion($pdo, $c, $id);
            $pdo->commit();
        } catch (Throwable $e) {
            $pdo->rollBack();
            // Dos registros a la vez con el mismo correo: el segundo choca con UNIQUE
            responder(409, ['error' => 'Ya hay una cuenta con ese correo. ¿Quieres entrar?', 'campo' => 'email']);
        }
        responder(200, ['token' => $token, 'cuenta' => ['email' => $email, 'nombre' => $nombre]]);
    }

    case 'entrar': {
        $email = correo_valido($cuerpo['email'] ?? null);
        $password = contrasena($cuerpo['password'] ?? null, false);
        if (!dentro_del_limite($pdo, 'ent:' . $ip, 3600, ENTRADAS_IP_HORA)) responder(429, ['error' => 'Demasiados intentos desde esta conexión. Prueba más tarde.']);
        if (!dentro_del_limite($pdo, 'entc:' . substr(hash('sha256', $email . '|' . $ip), 0, 40), 900, ENTRADAS_CORREO_15MIN)) responder(429, ['error' => 'Demasiados intentos con este correo. Espera unos minutos.']);
        if (!dentro_del_limite($pdo, 'entt:' . substr(hash('sha256', $email), 0, 40), 900, ENTRADAS_CORREO_TOTAL_15MIN)) responder(429, ['error' => 'Demasiados intentos con este correo. Espera unos minutos.']);
        $st = $pdo->prepare('SELECT id, email, nombre, hash FROM cuentas WHERE email = ?');
        $st->execute([$email]);
        $f = una($st);
        // Mismo trabajo si el correo no existe (no se distingue por el tiempo)
        $ok = password_verify($password, $f && tiene_clave($f['hash']) ? $f['hash'] : DUMMY_HASH);
        if ($f && !tiene_clave($f['hash'])) responder(401, ['error' => 'Esta cuenta entra con Google o Apple: usa su botón. Si quieres también una contraseña, pídela con «¿Olvidaste la contraseña?».', 'codigo' => 'sin_clave']);
        if (!$f || !$ok) responder(401, ['error' => 'Correo o contraseña incorrectos.']);
        if (password_needs_rehash($f['hash'], PASSWORD_DEFAULT)) {
            $pdo->prepare('UPDATE cuentas SET hash = ? WHERE id = ?')->execute([password_hash($password, PASSWORD_DEFAULT), $f['id']]);
        }
        $token = nueva_sesion($pdo, $c, (int) $f['id']);
        responder(200, ['token' => $token, 'cuenta' => publica($f), 'acceso' => acceso($pdo, (int) $f['id'])]);
    }

    case 'salir': {
        $token = $cuerpo['token'] ?? '';
        if (is_string($token) && preg_match('/^[0-9a-f]{64}$/', $token)) {
            $pdo->prepare('DELETE FROM sesiones WHERE token = ?')->execute([hash_token($c, $token)]);
        }
        responder(200, ['ok' => true]);
    }

    case 'yo': {
        $cuenta = cuenta_de($pdo, $c, $cuerpo['token'] ?? null);
        responder(200, ['cuenta' => publica($cuenta), 'acceso' => acceso($pdo, $cuenta['id'])]);
    }

    case 'perfil_leer': {
        $cuenta = cuenta_de($pdo, $c, $cuerpo['token'] ?? null);
        $st = $pdo->prepare('SELECT perfil, version FROM perfiles WHERE cuenta_id = ?');
        $st->execute([$cuenta['id']]);
        $f = una($st);
        responder(200, ['perfil' => $f ? json_decode($f['perfil'], true) : null, 'version' => $f ? (int) $f['version'] : 0, 'cuenta' => publica($cuenta), 'acceso' => acceso($pdo, $cuenta['id'])]);
    }

    case 'perfil_guardar': {
        $cuenta = cuenta_de($pdo, $c, $cuerpo['token'] ?? null);
        $perfil = $cuerpo['perfil'] ?? null;
        $version = $cuerpo['version'] ?? null;
        if (!is_array($perfil) || !is_int($version) || $version < 0) responder(400, ['error' => 'Perfil no válido.']);
        $json = json_encode($perfil, JSON_UNESCAPED_UNICODE);
        if ($json === false || strlen($json) > PERFIL_MAX) responder(413, ['error' => 'El perfil es demasiado grande.']);
        if (!dentro_del_limite($pdo, 'perfil:' . $cuenta['id'], 3600, GUARDADOS_CUENTA_HORA)) responder(429, ['error' => 'Demasiados guardados seguidos: se guardará en un rato.']);
        $pdo->beginTransaction();
        $st = $pdo->prepare('SELECT perfil, version FROM perfiles WHERE cuenta_id = ?');
        $st->execute([$cuenta['id']]);
        $f = una($st);
        $actual = $f ? (int) $f['version'] : 0;
        if ($actual !== $version) {
            // Otro dispositivo guardó antes: el cliente une los dos y vuelve a guardar
            $pdo->rollBack();
            responder(409, ['error' => 'El perfil cambió en otro dispositivo.', 'perfil' => $f ? json_decode($f['perfil'], true) : null, 'version' => $actual]);
        }
        if ($f) {
            $pdo->prepare('UPDATE perfiles SET perfil = ?, version = ?, actualizado = ? WHERE cuenta_id = ? AND version = ?')
                ->execute([$json, $actual + 1, time(), $cuenta['id'], $actual]);
        } else {
            $pdo->prepare('INSERT INTO perfiles (cuenta_id, perfil, version, actualizado) VALUES (?, ?, ?, ?)')
                ->execute([$cuenta['id'], $json, 1, time()]);
        }
        $pdo->commit();
        responder(200, ['ok' => true, 'version' => $actual + 1]);
    }

    case 'borrar_cuenta': {
        // Borra la cuenta y todo lo suyo; pide otra vez la contraseña (o, si
        // entra solo con Google o Apple, que escriba BORRAR)
        $cuenta = cuenta_de($pdo, $c, $cuerpo['token'] ?? null);
        if (!dentro_del_limite($pdo, 'ent:' . $ip, 3600, ENTRADAS_IP_HORA)) responder(429, ['error' => 'Demasiados intentos desde esta conexión. Prueba más tarde.']);
        $st = $pdo->prepare('SELECT hash FROM cuentas WHERE id = ?');
        $st->execute([$cuenta['id']]);
        $f = una($st);
        if (!$f) responder(401, ['error' => 'Inicia sesión de nuevo.']);
        if (tiene_clave($f['hash'])) {
            $password = contrasena($cuerpo['password'] ?? null, false);
            if (!password_verify($password, $f['hash'])) responder(401, ['error' => 'La contraseña no es correcta.', 'campo' => 'password']);
        } elseif (mb_strtoupper(trim((string) ($cuerpo['confirmar'] ?? ''))) !== 'BORRAR') {
            responder(400, ['error' => 'Escribe BORRAR para confirmar.', 'campo' => 'confirmar']);
        }
        // Las tablas sociales y las de la cartera se crean fuera de la
        // transacción: en MySQL un CREATE TABLE la confirma por su cuenta y el
        // commit fallaría
        preparar_social($pdo);
        preparar_progreso($pdo);
        preparar_recuperacion($pdo);
        $pdo->beginTransaction();
        foreach (['perfiles', 'sesiones', 'cuenta_proveedores', 'recuperaciones'] as $tabla) $pdo->prepare("DELETE FROM $tabla WHERE cuenta_id = ?")->execute([$cuenta['id']]);
        // Y lo social: amigos, invitaciones, su ficha y su clan (que pasa a otro o se disuelve)
        borrar_social($pdo, $cuenta['id']);
        // Y su cartera: monedas, movimientos y objetos
        borrar_progreso($pdo, $cuenta['id']);
        $pdo->prepare('DELETE FROM cuentas WHERE id = ?')->execute([$cuenta['id']]);
        $pdo->commit();
        responder(200, ['ok' => true]);
    }

    case 'recuperar': {
        // La misma respuesta exista o no la cuenta (no se puede averiguar quién juega)
        $email = correo_valido($cuerpo['email'] ?? null);
        if (!dentro_del_limite($pdo, 'rec:' . $ip, 3600, RECUPERAR_IP_HORA)) responder(429, ['error' => 'Demasiadas peticiones desde esta conexión. Prueba más tarde.']);
        $neutral = ['ok' => true, 'mensaje' => RECUPERAR_MENSAJE];
        if (!dentro_del_limite($pdo, 'recc:' . substr(hash('sha256', $email), 0, 40), 3600, RECUPERAR_CORREO_HORA)) responder(200, $neutral);
        preparar_recuperacion($pdo);
        $st = $pdo->prepare('SELECT id, nombre FROM cuentas WHERE email = ?');
        $st->execute([$email]);
        $f = una($st);
        $token = bin2hex(random_bytes(32));
        $h = hash_recuperacion($c, $token);
        if ($f) {
            $ahora = time();
            // Un enlace nuevo anula los anteriores (y de paso se limpian los caducados)
            $pdo->prepare('DELETE FROM recuperaciones WHERE cuenta_id = ? OR caduca < ?')->execute([$f['id'], $ahora]);
            $pdo->prepare('INSERT INTO recuperaciones (token, cuenta_id, creado, caduca) VALUES (?, ?, ?, ?)')->execute([$h, $f['id'], $ahora, $ahora + RECUPERAR_MIN * 60]);
            $url = url_publica($c) . '#/recuperar/' . $token;
            $texto = "Hola, {$f['nombre']}:\n\nAlguien (seguramente tú) ha pedido cambiar la contraseña de tu cuenta de Trinchera.\n\nPara elegir una nueva, abre este enlace en los próximos " . RECUPERAR_MIN . " minutos:\n\n$url\n\nSolo sirve una vez. Al cambiarla se cerrará la sesión en tus otros dispositivos.\n\nSi no lo has pedido tú, no hagas nada: tu contraseña sigue igual.\n\n— Trinchera";
            if (!enviar_correo($c, $email, 'Cambia tu contraseña de Trinchera', $texto)) error_log('[trinchera] no se pudo enviar el correo de recuperación');
        }
        responder(200, $neutral);
    }

    case 'restablecer': {
        $token = $cuerpo['token'] ?? '';
        if (!is_string($token) || !preg_match('/^[0-9a-f]{64}$/', $token)) responder(400, ['error' => 'Ese enlace no es válido: pide otro.', 'codigo' => 'enlace']);
        $password = contrasena($cuerpo['password'] ?? null, true);
        if (!dentro_del_limite($pdo, 'res:' . $ip, 3600, RESTABLECER_IP_HORA)) responder(429, ['error' => 'Demasiados intentos desde esta conexión. Prueba más tarde.']);
        preparar_recuperacion($pdo);
        $h = hash_recuperacion($c, $token);
        $ahora = time();
        $pdo->beginTransaction();
        $st = $pdo->prepare('SELECT cuenta_id, caduca FROM recuperaciones WHERE token = ?');
        $st->execute([$h]);
        $f = una($st);
        // De un solo uso: se gasta al borrarlo (si dos peticiones llegan a la vez, solo una lo borra)
        $gastado = $f ? $pdo->prepare('DELETE FROM recuperaciones WHERE token = ?') : null;
        if ($gastado) $gastado->execute([$h]);
        if (!$f || $gastado->rowCount() !== 1 || (int) $f['caduca'] < $ahora) {
            $pdo->commit();
            responder(400, ['error' => 'El enlace ha caducado o ya se usó: pide otro desde «¿Olvidaste la contraseña?».', 'codigo' => 'caducado']);
        }
        $id = (int) $f['cuenta_id'];
        // Los demás enlaces de la cuenta dejan de valer, y también todas sus sesiones
        $pdo->prepare('DELETE FROM recuperaciones WHERE cuenta_id = ?')->execute([$id]);
        $pdo->prepare('UPDATE cuentas SET hash = ? WHERE id = ?')->execute([password_hash($password, PASSWORD_DEFAULT), $id]);
        $pdo->prepare('DELETE FROM sesiones WHERE cuenta_id = ?')->execute([$id]);
        $nuevo = nueva_sesion($pdo, $c, $id);
        $pdo->commit();
        $st = $pdo->prepare('SELECT email, nombre FROM cuentas WHERE id = ?');
        $st->execute([$id]);
        $cu = una($st);
        responder(200, ['token' => $nuevo, 'cuenta' => publica($cu), 'mensaje' => 'Contraseña cambiada. Se ha cerrado la sesión en tus otros dispositivos.']);
    }

    default:
        responder(400, ['error' => 'Acción desconocida.']);
}
