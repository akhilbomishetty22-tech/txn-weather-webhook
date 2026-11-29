// Entry point: authenticated transaction-event route.
import http from 'node:http';
import crypto from 'node:crypto';
import { config, assertConfig } from './config.js';
import { AppError } from './http.js';
import { parseTransactionEvent } from './transaction.js';
import { getCurrentWeather } from './weather.js';
import { buildNotification } from './transform.js';
import { sendNotification } from './webhook.js';

const MAX_BODY_BYTES = 8192;

const json = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
};

// Timing-safe token check: hash both values so lengths always match.
function tokenMatches(provided) {
  if (typeof provided !== 'string' || !config.eventToken) return false;
  const a = crypto.createHash('sha256').update(provided).digest();
  const b = crypto.createHash('sha256').update(config.eventToken).digest();
  return crypto.timingSafeEqual(a, b);
}

async function readJsonBody(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new AppError(413, 'body_too_large');
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new AppError(400, 'malformed_json');
  }
}

async function handleEvent(req, res) {
  let transactionId;
  try {
    const body = await readJsonBody(req);
    transactionId = typeof body?.transaction_id === 'string' ? body.transaction_id : undefined;

    const event = await parseTransactionEvent(body);
    if (event.ignored) {
      return json(res, 202, { transaction_id: transactionId, outcome: 'ignored', reason: event.reason });
    }

    const weather = await getCurrentWeather(event.transaction.location);
    const notification = buildNotification(event.transaction, weather);
    const { deliveryId } = await sendNotification(notification);

    return json(res, 200, { transaction_id: transactionId, outcome: 'delivered', delivery_id: deliveryId });
  } catch (err) {
    if (err instanceof AppError) {
      return json(res, err.status, { transaction_id: transactionId, outcome: 'error', error: err.code });
    }
    console.error('Unexpected error:', err.message);
    return json(res, 500, { transaction_id: transactionId, outcome: 'error', error: 'internal_error' });
  }
}

const server = http.createServer(async (req, res) => {
  if (req.method !== 'POST' || req.url !== '/api/transaction-event') {
    return json(res, 404, { error: 'not_found' });
  }
  // Authenticate before doing any I/O
  if (!tokenMatches(req.headers['x-event-token'])) {
    return json(res, 401, { error: 'unauthorized' });
  }
  return handleEvent(req, res);
});

server.requestTimeout = 10000;
server.headersTimeout = 5000;

assertConfig();
server.listen(config.port, '127.0.0.1', () =>
  console.log(`Middleware listening on http://127.0.0.1:${config.port}`),
);
