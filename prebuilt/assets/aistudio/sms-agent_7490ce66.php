<?php
/**
 * sms-agent.php — Agent Connect validate endpoint (SMS Forwarder v1.2.0)
 *
 * Install: cPanel > api.veloralbillal.top-er document root-e file-ta upload koro.
 * URL hobe: https://api.veloralbillal.top/sms-agent.php
 *
 * Android app-er Agent Connect theke JSON asbe:
 *   { "key": "<32-char agent key>", "device": "Pixel 7" }
 *
 * Response (JSON):
 *   OK:      200 {"ok":true,"agent_name":"<name>","status":"active"}
 *   Vul key: 403 {"ok":false,"error":"wrong key"}
 *   Blocked: 403 {"ok":false,"error":"blocked"}
 *   Non-POST: 405 {"ok":false,"error":"POST only"}
 *
 * Key kokhono response-e ferot pathano hoy na. Master key ekhane lage na —
 * sudhu agent_keys.json registry-er active key accept kore.
 * DB lage na — agent_keys.json file-e registry thake.
 */

define('AGENT_KEYS_FILE', __DIR__ . '/agent_keys.json');

header('Content-Type: application/json');

// Sudhu POST allow
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['ok' => false, 'error' => 'POST only']);
    exit;
}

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

function agent_keys_update(callable $fn) {
    // Atomic read-modify-write: registry FILE-er upor-e LOCK_EX niye load+save
    // ek-i handle-e koro — tmp file-er lock cross-process exclusion dey na.
    $fp = fopen(AGENT_KEYS_FILE, 'c+'); // na thakle banay, truncate kore na
    if (!$fp) return false;
    if (!flock($fp, LOCK_EX)) {
        fclose($fp);
        return false;
    }
    $raw = stream_get_contents($fp);
    $data = json_decode($raw, true);
    $keys = is_array($data) ? $data : [];
    // $fn(&$keys): true return korle notun $keys ek-i handle-e lekha hoy,
    // false return korle kichu lekha hoy na.
    $shouldWrite = $fn($keys);
    if ($shouldWrite) {
        rewind($fp);
        ftruncate($fp, 0);
        fwrite($fp, json_encode($keys, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
        fflush($fp);
    }
    flock($fp, LOCK_UN);
    fclose($fp);
    return $shouldWrite;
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

// JSON body poro
$raw = file_get_contents('php://input');
$data = json_decode($raw, true);
if (!is_array($data)) $data = [];
$key    = trim((string)($data['key'] ?? ''));
$device = substr(trim((string)($data['device'] ?? '')), 0, 50);

// Load+save ek-i LOCK_EX-er vitore (agent_keys_update), jate concurrent
// validate/generate ek-oporer write harate na pare.
$outcome = null; // 'wrong' | 'blocked' | ['agent_name' => ...] | null (file error)
agent_keys_update(function (&$keys) use ($key, $device, &$outcome) {
    list($idx, $entry) = agent_keys_find($keys, $key);
    if ($entry === null) {
        $outcome = 'wrong';
        return false;
    }
    if (($entry['status'] ?? '') !== 'active') {
        $outcome = 'blocked';
        return false;
    }
    // Active key — device + last_seen update koro (key kokhono echo koro na)
    if ($device !== '') {
        $keys[$idx]['device'] = $device;
    }
    $keys[$idx]['last_seen'] = date('Y-m-d H:i:s');
    $outcome = ['agent_name' => $entry['agent_name'] ?? ''];
    return true;
});

if ($outcome === 'wrong') {
    http_response_code(403);
    echo json_encode(['ok' => false, 'error' => 'wrong key']);
    exit;
}

if ($outcome === 'blocked') {
    http_response_code(403);
    echo json_encode(['ok' => false, 'error' => 'blocked']);
    exit;
}

if (!is_array($outcome)) {
    // Registry file khola/lock kora jay nai — ager code chupchap save fail
    // korto; ekhon sposhto 500 dao.
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'registry error']);
    exit;
}

echo json_encode([
    'ok'         => true,
    'agent_name' => $outcome['agent_name'],
    'status'     => 'active',
]);
