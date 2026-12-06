<?php
/**
 * sms-view.php — Server-e SMS pouchayeche kina browser-e dekhar page
 *
 * URL: https://api.veloralbillal.top/sms-view.php?key=HSJZzuaM-FqvesVRdZszidpf_unwf86m
 * Key na dile / vul key dile khulbe na.
 * DB lage na — sms_log.txt file-ta pore dekhay.
 */

define('SECRET_KEY', 'HSJZzuaM-FqvesVRdZszidpf_unwf86m');
define('LOG_FILE', __DIR__ . '/sms_log.txt');

if (($_GET['key'] ?? '') !== SECRET_KEY) {
    http_response_code(403);
    echo 'Wrong key';
    exit;
}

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
<h2>SMS Log (<?= count($lines) ?>-ta)</h2>
<p>Notun SMS asle page reload koro. Log file: <code>sms_log.txt</code></p>
<?php if (!$lines): ?>
<p><b>Ekhono kono SMS ashe nai.</b> App-e Test chap dao, tarpor reload koro.</p>
<?php else: ?>
<table><tr><th>Somoy</th><th>Sender</th><th>Device</th><th>Message</th></tr>
<?php foreach ($lines as $line):
    $d = json_decode($line, true);
    if (!is_array($d)) continue; ?>
<tr>
<td><?= htmlspecialchars($d['received_at'] ?? '') ?></td>
<td><?= htmlspecialchars($d['sender'] ?? '') ?></td>
<td><?= htmlspecialchars($d['device'] ?? '') ?></td>
<td><?= htmlspecialchars($d['message'] ?? '') ?></td>
</tr>
<?php endforeach; ?>
</table>
<?php endif; ?>
</body>
</html>
