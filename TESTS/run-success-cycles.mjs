// Runs the five required success cycles against the running middleware
// and records REAL results (status, delivery id, schema check) in the log CSV.
import fs from 'node:fs';

const EVENT_URL = `http://127.0.0.1:${process.env.PORT || 4200}/api/transaction-event`;
const DELIVERIES_URL = `http://127.0.0.1:${process.env.MOCK_PORT || 4100}/mock/channel/deliveries`;
const token = process.env.EVENT_TOKEN;
const mode = process.env.WEATHER_MODE || 'mock';
if (!token) { console.error('EVENT_TOKEN missing'); process.exit(1); }

const ids = ['TXN-2601101', 'TXN-2601102', 'TXN-2601103', 'TXN-2601104', 'TXN-2601105'];
const TOP_KEYS = ['event', 'transaction_id', 'order_id', 'status', 'amount_inr', 'location', 'weather', 'completed_at'];
const WEATHER_KEYS = ['temperature_c', 'humidity_percent', 'weather_code', 'observed_at'];
const sameKeys = (obj, keys) =>
  JSON.stringify(Object.keys(obj).sort()) === JSON.stringify([...keys].sort());

function schemaOk(p) {
  return (
    sameKeys(p, TOP_KEYS) && sameKeys(p.weather, WEATHER_KEYS) &&
    p.event === 'transaction_weather_notification' && p.status === 'SUCCESS' &&
    typeof p.amount_inr === 'number' && typeof p.weather.temperature_c === 'number' &&
    typeof p.weather.humidity_percent === 'number' && typeof p.weather.weather_code === 'number' &&
    typeof p.weather.observed_at === 'string' && typeof p.completed_at === 'string'
  );
}

const header = 'Run_ID,Case_ID,Transaction_ID,Timestamp_ISO,Weather_Mode,Expected,Actual_HTTP_Status,Observed_Channel_Delivery_ID,Result,Evidence_Reference,Notes';
const rows = [header];
const responses = [];

for (const [i, id] of ids.entries()) {
  const n = String(i + 1).padStart(2, '0');
  const timestamp = new Date().toISOString();
  let status = 0, body = {}, delivery = null;
  try {
    const res = await fetch(EVENT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Event-Token': token },
      body: JSON.stringify({ transaction_id: id, event_type: 'transaction.completed' }),
      signal: AbortSignal.timeout(10000),
    });
    status = res.status;
    body = await res.json();
    const all = await (await fetch(DELIVERIES_URL, { signal: AbortSignal.timeout(5000) })).json();
    delivery = all.deliveries.find((d) => d.delivery_id === body.delivery_id) || null;
  } catch (err) {
    body = { error: err.message };
  }
  const pass = status === 200 && body.outcome === 'delivered' && delivery &&
    delivery.payload.transaction_id === id && schemaOk(delivery.payload);
  responses.push({ run: `RUN${n}`, transaction_id: id, http_status: status, response: body });
  rows.push([
    `RUN${n}`, `TC${n}`, id, timestamp, mode, 'One correctly mapped notification', status,
    body.delivery_id || '', pass ? 'PASS' : 'FAIL', 'evidence/channel_deliveries.json',
    pass ? 'Receiver record verified and schema matched' : 'Check evidence file',
  ].join(','));
  console.log(`${id} -> HTTP ${status} ${body.outcome || body.error} ${body.delivery_id || ''} ${pass ? 'PASS' : 'FAIL'}`);
}

const finalDeliveries = await (await fetch(DELIVERIES_URL)).json();
fs.writeFileSync('evidence/channel_deliveries.json', JSON.stringify(finalDeliveries, null, 2));
fs.writeFileSync('evidence/middleware_responses.json', JSON.stringify(responses, null, 2));
fs.writeFileSync('TESTS/TEST_EXECUTION_LOG.csv', rows.join('\n') + '\n');
console.log('Log written to TESTS/TEST_EXECUTION_LOG.csv');
