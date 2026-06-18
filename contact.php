<?php
/**
 * Tuxxar — Contact Form Handler
 * Validates input, verifies hCaptcha, sends email to info@tuxxar.com.ar
 */

declare(strict_types=1);

header('Content-Type: application/json; charset=UTF-8');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');

// Only accept POST
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['success' => false, 'error' => 'Method not allowed']);
    exit;
}

// ---- Config ----
define('HCAPTCHA_SECRET',   getenv('HCAPTCHA_SECRET') ?: 'YOUR_HCAPTCHA_SECRET_KEY');
define('HCAPTCHA_VERIFY',   'https://hcaptcha.com/siteverify');
define('RECIPIENT_EMAIL',   'info@tuxxar.com.ar');
define('SENDER_NAME',       'Web Tuxxar');
define('SENDER_EMAIL',      'noreply@tuxxar.com.ar');
define('MAX_INPUT_LEN',     2000);

// ---- Rate limiting via session ----
session_start();
$now = time();
if (!isset($_SESSION['form_requests'])) {
    $_SESSION['form_requests'] = [];
}
// Keep only requests in the last 10 minutes
$_SESSION['form_requests'] = array_filter($_SESSION['form_requests'], fn($t) => ($now - $t) < 600);
if (count($_SESSION['form_requests']) >= 5) {
    http_response_code(429);
    echo json_encode(['success' => false, 'error' => 'Too many requests. Please try again later.']);
    exit;
}
$_SESSION['form_requests'][] = $now;

// ---- Helper: sanitize ----
function clean(string $input): string {
    return htmlspecialchars(strip_tags(trim($input)), ENT_QUOTES | ENT_HTML5, 'UTF-8');
}

function sanitizeEmail(string $input): string {
    return filter_var(trim($input), FILTER_SANITIZE_EMAIL);
}

// ---- Collect and validate fields ----
$errors = [];

$nombre   = clean(substr($_POST['nombre']   ?? '', 0, MAX_INPUT_LEN));
$empresa  = clean(substr($_POST['empresa']  ?? '', 0, MAX_INPUT_LEN));
$email    = sanitizeEmail(substr($_POST['email']    ?? '', 0, 320));
$telefono = clean(substr($_POST['telefono'] ?? '', 0, 30));
$servicio = clean(substr($_POST['servicio'] ?? '', 0, 100));
$mensaje  = clean(substr($_POST['mensaje']  ?? '', 0, MAX_INPUT_LEN));
$captcha  = $_POST['h-captcha-response'] ?? '';

if (strlen($nombre) < 2)  $errors[] = 'Nombre inválido';
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) $errors[] = 'Email inválido';
if (strlen($mensaje) < 10) $errors[] = 'Mensaje demasiado corto';

$allowed_services = ['seguridad', 'cloud', 'microservicios', 'profesionales', 'otro'];
if (!in_array($servicio, $allowed_services, true)) $errors[] = 'Servicio inválido';

if (!empty($errors)) {
    http_response_code(422);
    echo json_encode(['success' => false, 'errors' => $errors]);
    exit;
}

// ---- Verify hCaptcha ----
if (empty($captcha)) {
    http_response_code(422);
    echo json_encode(['success' => false, 'error' => 'CAPTCHA requerido']);
    exit;
}

$verify_data = http_build_query([
    'secret'   => HCAPTCHA_SECRET,
    'response' => $captcha,
    'remoteip' => $_SERVER['REMOTE_ADDR'] ?? '',
]);

$verify_opts = [
    'http' => [
        'method'  => 'POST',
        'header'  => "Content-Type: application/x-www-form-urlencoded\r\n",
        'content' => $verify_data,
        'timeout' => 10,
    ],
    'ssl' => ['verify_peer' => true],
];

$verify_ctx = stream_context_create($verify_opts);
$verify_res = @file_get_contents(HCAPTCHA_VERIFY, false, $verify_ctx);

if ($verify_res === false) {
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => 'Error verificando captcha']);
    exit;
}

$verify_json = json_decode($verify_res, true);
if (empty($verify_json['success'])) {
    http_response_code(422);
    echo json_encode(['success' => false, 'error' => 'CAPTCHA inválido']);
    exit;
}

// ---- Build email ----
$service_labels = [
    'seguridad'       => 'Consultoría en Seguridad',
    'cloud'           => 'Cloud AWS',
    'microservicios'  => 'Microservicios',
    'profesionales'   => 'Servicios Profesionales',
    'otro'            => 'Otro / Consulta general',
];

$service_label = $service_labels[$servicio] ?? $servicio;
$ip            = $_SERVER['REMOTE_ADDR'] ?? 'desconocida';
$date          = date('d/m/Y H:i:s T');

$body = "Nuevo contacto desde tuxxar.com.ar\n";
$body .= str_repeat('=', 50) . "\n\n";
$body .= "Nombre:   $nombre\n";
$body .= "Empresa:  " . ($empresa ?: '-') . "\n";
$body .= "Email:    $email\n";
$body .= "Teléfono: " . ($telefono ?: '-') . "\n";
$body .= "Servicio: $service_label\n";
$body .= "\nMensaje:\n" . str_repeat('-', 30) . "\n$mensaje\n";
$body .= str_repeat('-', 30) . "\n\n";
$body .= "IP:   $ip\n";
$body .= "Fecha: $date\n";

$subject = "Nuevo contacto web: $service_label - $nombre";

$headers  = "From: " . SENDER_NAME . " <" . SENDER_EMAIL . ">\r\n";
$headers .= "Reply-To: $nombre <$email>\r\n";
$headers .= "X-Mailer: TuxxarWebForm/1.0\r\n";
$headers .= "MIME-Version: 1.0\r\n";
$headers .= "Content-Type: text/plain; charset=UTF-8\r\n";
$headers .= "Content-Transfer-Encoding: 8bit\r\n";
$headers .= "X-Priority: 3\r\n";

// ---- Send ----
$sent = mail(RECIPIENT_EMAIL, $subject, $body, $headers);

if ($sent) {
    echo json_encode(['success' => true]);
} else {
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => 'Error enviando el email']);
}
