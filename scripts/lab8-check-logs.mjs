import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = fileURLToPath(new URL('../', import.meta.url));
const credentials = JSON.parse(readFileSync(join(root, '.lab8', 'credentials.json'), 'utf8'));
const setupToken = readFileSync(join(root, '.dev.vars.lab'), 'utf8').match(/^ORTA_SETUP_TOKEN=(\S+)$/m)?.[1];
if (!setupToken) throw Error('Missing isolated Lab 8 setup configuration.');

const result = spawnSync('docker', ['compose', '-f', 'compose.lab.yaml', '-p', 'orta-lab8', 'logs', '--no-color', 'app'], {
  cwd: root, encoding: 'utf8', maxBuffer: 20 * 1024 * 1024,
});
if (result.status !== 0 || result.error) {
  console.error('Could not read isolated Docker logs. Check Docker is running.');
  process.exit(1);
}

const logs = (result.stdout || '') + '\n' + (result.stderr || '');
const values = [...Object.values(credentials).map(account => account.password), setupToken];
const leaked = values.filter(value => logs.includes(value)).length;
const cookies = (logs.match(/\borta_session=[a-f0-9]{64}\b/gi) || []).length;

console.table({
  synthetic_passwords_checked: Object.keys(credentials).length,
  setup_tokens_checked: 1,
  credential_values_found: leaked,
  raw_session_cookies_found: cookies,
});
if (leaked || cookies) {
  console.error('FAIL: a credential value or raw session cookie is present. Values are not printed.');
  process.exitCode = 1;
} else {
  console.log('PASS: no checked credentials or raw session cookies in Lab 8 Docker logs.');
}
