<?php
/**
 * sms-view.php — Server-e SMS pouchayeche kina browser-e dekhar page
 *
 * URL: https://api.veloralbillal.top/sms-view.php?key=<master-key>
 * Key na dile / vul key dile khulbe na.
 * DB lage na — sms_log.txt file-ta pore dekhay.
 */

define('SECRET_KEY', 'HSJZzuaM-FqvesVRdZszidpf_unwf86m');
define('LOG_FILE', __DIR__ . '/sms_log.txt');
define('AGENT_KEYS_FILE', __DIR__ . '/agent_keys.json'); // agent key registry

// Master-key auth (timing-safe). ?key= na dile / vul key dile khulbe na.
$masterKey = (string)($_GET['key'] ?? '');
if ($masterKey === '' || !hash_equals(SECRET_KEY, $masterKey)) {
    http_response_code(403);
    echo 'Wrong key';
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

// List-e key MASKED dekhano: prothom 4 + … + shesh 4 (puro key kokhono na)
function agent_key_mask($k) {
    $k = (string)$k;
    return strlen($k) >= 8 ? substr($k, 0, 4) . '…' . substr($k, -4) : '****';
}

// --- Admin actions (POST; master key abar check) ---
$generatedKey = null; // generate korle sudhu ei response-e ekbar dekhano hobe
$adminMsg = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $postKey = (string)($_POST['key'] ?? '');
    if ($postKey === '' || !hash_equals(SECRET_KEY, $postKey)) {
        http_response_code(403);
        echo 'Wrong key';
        exit;
    }
    $action = (string)($_POST['action'] ?? '');
    if ($action === 'generate') {
        $name = substr(trim((string)($_POST['agent_name'] ?? '')), 0, 50);
        if ($name === '') {
            $adminMsg = 'Agent name dao.';
        } else {
            $newKey = bin2hex(random_bytes(16)); // 32-char random key
            // Generate + save ek-i LOCK_EX-er vitore — concurrent validate-er
            // sathe registry write harabe na.
            $saved = agent_keys_update(function (&$keys) use ($newKey, $name) {
                $keys[] = [
                    'key'        => $newKey,
                    'agent_name' => $name,
                    'device'     => '',
                    'status'     => 'active',
                    'created_at' => date('Y-m-d H:i:s'),
                    'last_seen'  => null,
                ];
                return true;
            });
            if ($saved) {
                $generatedKey = $newKey;
            } else {
                $adminMsg = 'Key save korte pari nai — file permission check koro.';
            }
        }
    } elseif ($action === 'block' || $action === 'unblock') {
        $idx = (int)($_POST['idx'] ?? -1);
        agent_keys_update(function (&$keys) use ($idx, $action) {
            if (!isset($keys[$idx])) return false;
            $keys[$idx]['status'] = ($action === 'block') ? 'blocked' : 'active';
            return true;
        });
    }
}
$agentKeys = agent_keys_load();

$lines = file_exists(LOG_FILE) ? file(LOG_FILE, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) : [];
$lines = array_reverse($lines); // notun-ta age
?>
<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>SMS Log — VeloralBillal</title>
<style>body{font-family:sans-serif;max-width:900px;margin:20px auto;padding:0 12px}
table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:8px;text-align:left;vertical-align:top}
th{background:#0b1e3a;color:#fff}tr:nth-child(even){background:#f2f2f2}</style></head>
<body>
<h2>Agent Keys</h2>
<p>Agent-er NAME dao, Generate chap dao — server auto 32-char key banabe. Key-ta <b>ekbar-i</b> dekhano hobe: ekhon-i copy kore agent-ke dao, app-er Agent Connect-e paste korle connect hobe. List-e key masked thake, ar dekhano hoy na.</p>
<form method="post">
<input type="hidden" name="key" value="<?= htmlspecialchars($masterKey) ?>">
<input type="hidden" name="action" value="generate">
<label>Agent name: <input type="text" name="agent_name" maxlength="50" required></label>
<button type="submit">Generate Key</button>
</form>
<?php if ($generatedKey !== null): ?>
<p style="background:#fff3cd;border:1px solid #e6c200;padding:10px"><b>Notun key (EKHON-I copy koro — ar dekhano hobe na):</b><br><code style="font-size:16px"><?= htmlspecialchars($generatedKey) ?></code><br>Ei key-ta agent-ke dao.</p>
<?php endif; ?>
<?php if ($adminMsg !== ''): ?><p><b><?= htmlspecialchars($adminMsg) ?></b></p><?php endif; ?>
<?php if (!$agentKeys): ?>
<p>Ekhono kono agent key banano hoy nai.</p>
<?php else: ?>
<table><tr><th>Agent</th><th>Key</th><th>Device</th><th>Status</th><th>Created</th><th>Last Seen</th><th>Action</th></tr>
<?php foreach ($agentKeys as $i => $ak): ?>
<tr>
<td><?= htmlspecialchars($ak['agent_name'] ?? '') ?></td>
<td><code><?= htmlspecialchars(agent_key_mask($ak['key'] ?? '')) ?></code></td>
<td><?= htmlspecialchars($ak['device'] ?? '') ?></td>
<td><?= htmlspecialchars($ak['status'] ?? '') ?></td>
<td><?= htmlspecialchars($ak['created_at'] ?? '') ?></td>
<td><?= htmlspecialchars($ak['last_seen'] ?? '—') ?></td>
<td><form method="post" style="display:inline">
<input type="hidden" name="key" value="<?= htmlspecialchars($masterKey) ?>">
<input type="hidden" name="action" value="<?= (($ak['status'] ?? '') === 'active') ? 'block' : 'unblock' ?>">
<input type="hidden" name="idx" value="<?= (int)$i ?>">
<button type="submit"><?= (($ak['status'] ?? '') === 'active') ? 'Block' : 'Unblock' ?></button>
</form></td>
</tr>
<?php endforeach; ?>
</table>
<?php endif; ?>
<hr>
<h2>SMS Log (<?= count($lines) ?>-ta)</h2>
<p>Notun SMS asle page reload koro. Log file: <code>sms_log.txt</code></p>
<?php if (!$lines): ?>
<p><b>Ekhono kono SMS ashe nai.</b> App-e Test chap dao, tarpor reload koro.</p>
<?php else: ?>
<table><tr><th>Somoy</th><th>Sender</th><th>Device</th><th>Agent</th><th>Message</th></tr>
<?php foreach ($lines as $line):
    $d = json_decode($line, true);
    if (!is_array($d)) continue; ?>
<tr>
<td><?= htmlspecialchars($d['received_at'] ?? '') ?></td>
<td><?= htmlspecialchars($d['sender'] ?? '') ?></td>
<td><?= htmlspecialchars($d['device'] ?? '') ?></td>
<td><?= htmlspecialchars($d['agent'] ?? '—') ?></td>
<td><?= htmlspecialchars($d['message'] ?? '') ?></td>
</tr>
<?php endforeach; ?>
</table>
<?php endif; ?>
</body>
</html>
