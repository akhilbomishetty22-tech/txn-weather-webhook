// Runs negative test cases TC06-TC14 and records REAL outcomes.
import fs from 'node:fs';
import http from 'node:http';
import { spawn } from 'node:child_process';

const TOKEN = process.env.EVENT_TOKEN;
const MAIN_PORT = Number(process.env.PORT || 4200);
const DELIVERIES_URL = `http://127.0.0.1:${process.env.MOCK_PORT || 4100}/mock/channel/deliveries`;
const SLOW_PORT = 4300;
const SCHEMA_KEYS = ['event', 'transaction_id', 'order_id', 'status', 'amount_inr', 'location', 'weather', 'completed_at'];
const WEATHER_KEYS = ['temperature_c', 'humidity_percent', 'weather_code', 'observed_at'];
const sameKeys = (obj, keys) => JSON.stringify(Object.keys(obj).sort()) === JSON.stringify([...keys].sort());
const q = (v) => '"' + String(v).replace(/"/g, '""') + '"';

if (!TOKEN) { console.error('EVENT_TOKEN missing'); process.exit(1); }

const getDeliveries = async () => (await fetch(DELIVERIES_URL)).json();
const countDeliveries = async () => (await getDeliveries()).count;

async function postEvent(port, body, { token = TOKEN, raw = false } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['X-Event-Token'] = token;
  const started = Date.now();
  const res = await fetch(`http://127.0.0.1:${port}/api/transaction-event`, {
    method: 'POST', headers, body: raw ? body : JSON.stringify(body), signal: AbortSignal.timeout(15000),
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, body: json, ms: Date.now() - started };
}

function startInstance(port, overrides) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['src/app.js'], {
      env: { ...process.env, PORT: String(port), ...overrides }, stdio: ['ignore', 'pipe', 'pipe'],
    });
    const timer = setTimeout(() => reject(new Error('instance start timeout')), 5000);
    child.stdout.on('data', (d) => { if (String(d).includes('listening')) { clearTimeout(timer); resolve(child); } });
    child.on('error', reject);
  });
}

// A server that accepts requests but never answers (simulates downtime/timeouts)
const slowServer = http.createServer(() => {});
await new Promise((r) => slowServer.listen(SLOW_PORT, '127.0.0.1', r));

const success = { transaction_id: 'TXN-2601101', event_type: 'transaction.completed' };
const results = [];
const evidence = [];

async function runCase(id, scenario, expected, fn) {
  const before = await countDeliveries();
  let outcome;
  try { outcome = await fn(); } catch (err) { outcome = { pass: false, actual: `script_error: ${err.message}` }; }
  const after = await countDeliveries();
  results.push({ id, scenario, expected, status: outcome.pass ? 'PASS' : 'FAIL', actual: `${outcome.actual}; deliveries ${before}->${after}` });
  evidence.push({ case: id, before, after, detail: outcome.detail ?? null });
  console.log(`${id} ${scenario}: ${outcome.pass ? 'PASS' : 'FAIL'} (${outcome.actual}; deliveries ${before}->${after})`);
  return { before, after };
}

const summary = (r) => `HTTP ${r.status} ${r.body?.error || r.body?.outcome || ''} in ${r.ms}ms`;

// TC06 failed transaction
let c = await runCase('TC06', 'Failed transaction', 'No delivery and documented response', async () => {
  const r = await postEvent(MAIN_PORT, { transaction_id: 'TXN-2601198', event_type: 'transaction.completed' });
  return { pass: r.status === 202 && r.body?.outcome === 'ignored', actual: summary(r), detail: r };
});
results.at(-1).status = (results.at(-1).status === 'PASS' && c.before === c.after) ? 'PASS' : 'FAIL';

// TC07 invalid latitude
c = await runCase('TC07', 'Invalid latitude', 'Safe validation error and no delivery', async () => {
  const r = await postEvent(MAIN_PORT, { transaction_id: 'TXN-2601199', event_type: 'transaction.completed' });
  return { pass: r.status === 400 && r.body?.error === 'invalid_coordinates', actual: summary(r), detail: r };
});
results.at(-1).status = (results.at(-1).status === 'PASS' && c.before === c.after) ? 'PASS' : 'FAIL';

// TC08 missing token
c = await runCase('TC08', 'Missing event token', '401 and no delivery', async () => {
  const r = await postEvent(MAIN_PORT, success, { token: null });
  return { pass: r.status === 401, actual: summary(r), detail: r };
});
results.at(-1).status = (results.at(-1).status === 'PASS' && c.before === c.after) ? 'PASS' : 'FAIL';

// TC09 unknown transaction
c = await runCase('TC09', 'Unknown transaction ID', '404 and no delivery', async () => {
  const r = await postEvent(MAIN_PORT, { transaction_id: 'TXN-2609999', event_type: 'transaction.completed' });
  return { pass: r.status === 404, actual: summary(r), detail: r };
});
results.at(-1).status = (results.at(-1).status === 'PASS' && c.before === c.after) ? 'PASS' : 'FAIL';

// TC10 weather timeout
let child = await startInstance(4201, { WEATHER_MOCK_URL: `http://127.0.0.1:${SLOW_PORT}/weather` });
c = await runCase('TC10', 'Weather timeout', 'Bounded error handling and no hang', async () => {
  const r = await postEvent(4201, success);
  return { pass: r.status === 504 && r.body?.error === 'weather_timeout' && r.ms < 6000, actual: summary(r), detail: r };
});
results.at(-1).status = (results.at(-1).status === 'PASS' && c.before === c.after) ? 'PASS' : 'FAIL';
child.kill();

// TC11 webhook timeout
child = await startInstance(4202, { CHANNEL_WEBHOOK_URL: `http://127.0.0.1:${SLOW_PORT}/channel` });
c = await runCase('TC11', 'Webhook timeout', 'Bounded error handling and logged failure', async () => {
  const r = await postEvent(4202, success);
  return { pass: r.status === 504 && r.body?.error === 'channel_timeout' && r.ms < 6000, actual: summary(r), detail: r };
});
results.at(-1).status = (results.at(-1).status === 'PASS' && c.before === c.after) ? 'PASS' : 'FAIL';
child.kill();

// TC12 malformed JSON
c = await runCase('TC12', 'Malformed JSON', '400 and no delivery', async () => {
  const r = await postEvent(MAIN_PORT, '{bad json', { raw: true });
  return { pass: r.status === 400 && r.body?.error === 'malformed_json', actual: summary(r), detail: r };
});
results.at(-1).status = (results.at(-1).status === 'PASS' && c.before === c.after) ? 'PASS' : 'FAIL';

// TC13 extra schema keys (one genuine delivery is expected here)
await runCase('TC13', 'Extra schema keys', 'No extra keys in outbound payload', async () => {
  const r = await postEvent(MAIN_PORT, { transaction_id: 'TXN-2601102', event_type: 'transaction.completed', extra_field: 'x', amount_inr: 1 });
  const all = await getDeliveries();
  const d = all.deliveries.find((x) => x.delivery_id === r.body?.delivery_id);
  const ok = r.status === 200 && d && sameKeys(d.payload, SCHEMA_KEYS) && sameKeys(d.payload.weather, WEATHER_KEYS) && d.payload.amount_inr === 2322;
  return { pass: Boolean(ok), actual: `${summary(r)} ${r.body?.delivery_id || ''} (extra keys dropped, amount from authoritative record)`, detail: d };
});

// TC14 invalid channel token
child = await startInstance(4203, { CHANNEL_TOKEN: 'wrong-token-used-for-test' });
c = await runCase('TC14', 'Invalid channel token', 'No delivery accepted', async () => {
  const r = await postEvent(4203, success);
  return { pass: r.status === 502 && r.body?.error === 'channel_rejected', actual: summary(r), detail: r };
});
results.at(-1).status = (results.at(-1).status === 'PASS' && c.before === c.after) ? 'PASS' : 'FAIL';
child.kill();

const header = 'Case_ID,Scenario,Expected_Behavior,Execution_Status,Actual_Result,Evidence';
const lines = results.map((x) => [x.id, x.scenario, x.expected, x.status, x.actual, 'evidence/negative_tests.json'].map(q).join(','));
fs.writeFileSync('TESTS/NEGATIVE_TEST_RESULTS.csv', [header, ...lines].join('\n') + '\n');
fs.writeFileSync('evidence/negative_tests.json', JSON.stringify(evidence, null, 2));
console.log('Written: TESTS/NEGATIVE_TEST_RESULTS.csv and evidence/negative_tests.json');
slowServer.closeAllConnections?.();
slowServer.close();
process.exit(0);
