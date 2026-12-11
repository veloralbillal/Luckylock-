<?php
/**
 * sms-receiver.php — SMS Forwarder app theke SMS neyar PHP endpoint
 *
 * Install: cPanel > api.veloralbillal.top-er document root-e file-ta upload koro.
 * URL hobe: https://api.veloralbillal.top/sms-receiver.php
 *
 * App theke JSON asbe:
 *   { "sender": "16247", "message": "You have received...", "timestamp": 1732..., "received_at": "2026-11-29 21:30:00", "device": "Pixel 7" }
 *
 * Security: SECRET_KEY app-er Secret Key field-er sathe milate hobe.
 * Key bodlate hobe na — eita age thekei php/sms-receiver.php, php/sms-view.php
 * ar app — tin jaigatei eki vabe bosano ache. Sudhu ekhane bodle dile app-er
 * key-er sathe milbe na, tokhon Test FAIL / 403 asbe.
 * Agent key-o accept kore: sms-view.php theke generate kora ACTIVE agent key
 * (agent_keys.json registry) diyeo SMS pathano jay; log-e agent name tag hoy.
 */

define('SECRET_KEY', 'HSJZzuaM-FqvesVRdZszidpf_unwf86m');
define('LOG_FILE', __DIR__ . '/sms_log.txt');   // sob SMS ekhane line-by-line save hobe
define('AGENT_KEYS_FILE', __DIR__ . '/agent_keys.json'); // agent key registry

// --- Agent key registry helpers (file lock soho) ---
function agent_keys_load() {
    if (!file_exists(AGENT_KEYS_FILE)) return [];
    $fp = fopen(AGENT_KEYS_FILE, 'r');
    if (!$fp) return [];
    flock($fp, LOCK_SH);
    $raw = stream_get_contents($fp);
    flock($fp, LOCK_UN);
    fclose($fp);
    $data = json_decode($raw, true);
    return is_array($data) ? $data : [];
}

// Key khujo (timing-safe compare); pawa gele [index, entry] return kore
function agent_keys_find(array $keys, $key) {
    if (!is_string($key) || strlen($key) !== 32) return [null, null];
    foreach ($keys as $i => $e) {
        if (!is_array($e) || !isset($e['key']) || !is_string($e['key'])) continue;
        if (hash_equals($e['key'], $key)) return [$i, $e];
    }
    return [null, null];
}

header('Content-Type: application/json');

// Sudhu POST allow
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['success' => false, 'error' => 'POST only']);
    exit;
}

// Key check (timing-safe): master key, othoba ACTIVE agent key
// App X-Api-Key header pathay. Blocked / vul key -> 403.
$apiKey = trim((string)($_SERVER['HTTP_X_API_KEY'] ?? ''));
$agentName = null; // master-key submission-e null thakbe
$isMaster = $apiKey !== '' && hash_equals(SECRET_KEY, $apiKey);
if (!$isMaster) {
    $keys = agent_keys_load();
    list($idx, $entry) = agent_keys_find($keys, $apiKey);
    if ($entry === null || ($entry['status'] ?? '') !== 'active') {
        http_response_code(403);
        echo json_encode(['success' => false, 'error' => 'Wrong secret key']);
        exit;
    }
    $agentName = $entry['agent_name'] ?? '';
}

// JSON body poro
$raw = file_get_contents('php://input');
$data = json_decode($raw, true);
if (!is_array($data) || empty($data['sender']) || empty($data['message'])) {
    http_response_code(400);
    echo json_encode(['success' => false, 'error' => 'sender/message missing']);
    exit;
}

$sender     = substr((string)$data['sender'], 0, 50);
$message    = (string)$data['message'];
$receivedAt = $data['received_at'] ?? date('Y-m-d H:i:s');
$device     = substr((string)($data['device'] ?? ''), 0, 50);

// Log file-e save koro (JSON line) — agent name diye tag kora
$record = json_encode([
    'received_at' => $receivedAt,
    'sender'      => $sender,
    'device'      => $device,
    'agent'       => $agentName,
    'message'     => $message,
], JSON_UNESCAPED_UNICODE) . PHP_EOL;

file_put_contents(LOG_FILE, $record, FILE_APPEND | LOCK_EX);

/* --- Chaile MySQL-e save korte ei block-ta uncomment koro ---
$pdo = new PDO('mysql:host=localhost;dbname=DB_NAME;charset=utf8mb4', 'DB_USER', 'DB_PASS');
$stmt = $pdo->prepare("INSERT INTO sms_messages (sender, message, received_at, device) VALUES (?, ?, ?, ?)");
$stmt->execute([$sender, $message, $receivedAt, $device]);
--- */

echo json_encode(['success' => true, 'saved' => true]);
