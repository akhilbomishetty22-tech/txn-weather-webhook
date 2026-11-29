// Validates the incoming event and looks up the authoritative transaction.
import { config } from './config.js';
import { AppError, fetchJson } from './http.js';

const ID_PATTERN = /^TXN-\d{1,12}$/;

export function validateEvent(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError(400, 'invalid_event');
  }
  const { transaction_id: transactionId, event_type: eventType } = body;
  if (typeof transactionId !== 'string' || !ID_PATTERN.test(transactionId)) {
    throw new AppError(400, 'invalid_transaction_id');
  }
  if (typeof eventType !== 'string') {
    throw new AppError(400, 'invalid_event_type');
  }
  return { transactionId, eventType };
}

export async function parseTransactionEvent(body, options = {}) {
  const baseUrl = options.baseUrl ?? config.transactionBaseUrl;
  const timeoutMs = options.timeoutMs ?? config.timeoutMs;
  const { transactionId, eventType } = validateEvent(body);

  let result;
  try {
    result = await fetchJson(`${baseUrl}/${encodeURIComponent(transactionId)}`, { method: 'GET' }, timeoutMs);
  } catch (err) {
    if (err.code === 'timeout') throw new AppError(504, 'transaction_service_timeout');
    throw new AppError(502, 'transaction_service_unavailable');
  }

  if (result.status === 404) throw new AppError(404, 'transaction_not_found');
  if (!result.ok || !result.body) throw new AppError(502, 'transaction_service_error');

  const transaction = result.body;
  const isSuccess =
    transaction.status === 'SUCCESS' &&
    transaction.event_type === 'transaction.completed' &&
    eventType === 'transaction.completed';

  if (!isSuccess) {
    return { ignored: true, transactionId, reason: 'not_a_successful_transaction' };
  }
  return { ignored: false, transactionId, transaction };
}
