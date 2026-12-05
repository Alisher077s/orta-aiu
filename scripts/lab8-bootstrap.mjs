import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

const root = fileURLToPath(new URL('../', import.meta.url));
const directory = join(root, '.lab8');
const credentialsPath = join(directory, 'credentials.json');
const configPath = join(root, '.dev.vars.lab');
const environmentPath = join(directory, 'ORTA-Lab8.local.postman_environment.json');
const base = 'http://localhost:5174';
const accounts = [
  ['admin', 'Lab8 Admin'],
  ['student', 'Lab8 Student'],
  ['other', 'Lab8 Other Student'],
  ['pending', 'Lab8 Pending Student'],
];

function localFile(file, text) {
  writeFileSync(file, text, { mode: 0o600, flag: 'wx' });
}

function prepare() {
  mkdirSync(join(directory, 'backups'), { recursive: true, mode: 0o700 });
  if (!existsSync(configPath)) {
    localFile(configPath, 'ORTA_SETUP_TOKEN=' + randomBytes(32).toString('hex') + '\n');
  }
  if (!existsSync(credentialsPath)) {
    const credentials = Object.fromEntries(accounts.map(([key, name]) => [
      key, { email: 'lab8-' + key + '@example.invalid', password: 'Lab8-' + randomBytes(16).toString('hex'), name },
    ]));
    localFile(credentialsPath, JSON.stringify(credentials, null, 2) + '\n');
  }

  const credentials = JSON.parse(readFileSync(credentialsPath, 'utf8'));
  if (!existsSync(environmentPath)) {
    const values = [{ key: 'base_url', value: base, enabled: true, type: 'default' }];
    for (const [key] of accounts) {
      values.push({ key: key + '_email', value: credentials[key].email, enabled: true, type: 'default' });
      values.push({ key: key + '_password', value: credentials[key].password, enabled: true, type: 'secret' });
    }
    values.push({ key: 'project_id', value: '', enabled: true, type: 'default' });
    localFile(environmentPath, JSON.stringify({
      name: 'ORTA Lab 8 (LOCAL TEST ONLY)', values, _postman_variable_scope: 'environment',
    }, null, 2) + '\n');
  }

  console.log('Test configuration ready: .dev.vars.lab and .lab8/.');
  console.log('No real Claude credentials or production accounts are used.');
  return credentials;
}

async function api(action, body = {}, cookie = '') {
  const response = await fetch(base + '/api/orta', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: base,
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: JSON.stringify({ action, ...body }),
    signal: AbortSignal.timeout(15000),
  });
  return {
    status: response.status,
    cookie: response.headers.get('set-cookie')?.match(/^orta_session=[^;]+/)?.[0] ?? '',
    body: await response.json(),
  };
}

function ensure(result, action, expected = 200) {
  if (result.status !== expected) {
    throw Error(action + ': HTTP ' + result.status + ' (' + (result.body?.error || 'Unexpected HTTP response') + ')');
  }
  return result;
}

async function state(cookie) {
  const response = await fetch(base + '/api/orta', {
    headers: { Cookie: cookie },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw Error('State: HTTP ' + response.status);
  const data = await response.json();
  if (!data.user) throw Error('Local test login has no user record.');
  return data.user;
}

async function waitForReady() {
  const deadline = Date.now() + 60000;
  console.log('Waiting for local Lab 8 REST API...');
  while (Date.now() < deadline) {
    try {
      const response = await fetch(base + '/api/health', {
        signal: AbortSignal.timeout(3000),
      });
      const data = await response.json();
      if (response.status === 200 && data.status === 'ok' && data.database === 'ready') {
        console.log('Lab 8 API and database ready (HTTP 200).');
        return;
      }
    } catch {
      // Docker may still be installing migrations and starting the server.
    }
    await delay(1500);
  }
  throw Error('Lab 8 server did not become ready on ' + base + ' within 60 seconds.');
}

async function seed(credentials) {
  await waitForReady();
  const setupToken = readFileSync(configPath, 'utf8').match(/^ORTA_SETUP_TOKEN=(\S+)$/m)?.[1];
  if (!setupToken) throw Error('Missing test setup token.');

  let admin = await api('login', credentials.admin);
  if (admin.status === 401) {
    admin = await api('setup', { ...credentials.admin, consent: true, setupToken });
  }
  ensure(admin, 'Admin setup/login');
  if ((await state(admin.cookie)).role !== 'admin') throw Error('Expected a local lab administrator.');

  const result = [{ account: credentials.admin.email, role: 'admin', status: 'approved' }];
  for (const key of ['student', 'other', 'pending']) {
    let login = await api('login', credentials[key]);
    if (login.status === 401) {
      login = await api('register', { ...credentials[key], consent: true });
    }
    ensure(login, 'Test account ' + key);
    let user = await state(login.cookie);
    if (!user.program || !user.group_name) {
      ensure(await api('profile', {
        name: credentials[key].name,
        program: 'Информационные системы',
        course: 2,
        group_name: 'LAB-8',
        bio: 'Synthetic local account for ORTA laboratory 8.',
        skills: 'React, SQL',
        learning: 'REST API',
        portfolio: '',
      }, login.cookie), 'Profile ' + key);
      user = await state(login.cookie);
    }
    if (key !== 'pending' && user.status !== 'approved') {
      ensure(await api('admin.verify', {
        id: user.id, status: 'approved', reason: 'Synthetic laboratory 8 test account',
      }, admin.cookie), 'Approval ' + key);
      user = await state(login.cookie);
    }
    if (user.status !== (key === 'pending' ? 'pending' : 'approved')) {
      throw Error('Unexpected status for ' + key + ': ' + user.status);
    }
    result.push({ account: credentials[key].email, role: user.role, status: user.status });
  }
  console.table(result);
  console.log('Lab 8 synthetic users ready on ' + base);
}

const mode = process.argv[2];
if (mode === 'config') prepare();
else if (mode === 'seed') {
  try {
    await seed(prepare());
  } catch (error) {
    console.error('Lab 8 setup failed:', error instanceof Error ? error.message : 'Unknown error');
    process.exitCode = 1;
  }
} else {
  console.error('Usage: node scripts/lab8-bootstrap.mjs config|seed');
  process.exitCode = 1;
}
