// Delivers the notification to the communication channel with a token and timeout.
import { config } from './config.js';
import { AppError, fetchJson } from './http.js';

export async function sendNotification(payload, options = {}) {
  const url = options.url ?? config.channelWebhookUrl;
  const token = options.token ?? config.channelToken;
  const timeoutMs = options.timeoutMs ?? config.timeoutMs;

  let result;
  try {
    result = await fetchJson(
      url,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Channel-Token': token },
        body: JSON.stringify(payload),
      },
      timeoutMs,
    );
  } catch (err) {
    if (err.code === 'timeout') throw new AppError(504, 'channel_timeout');
    throw new AppError(502, 'channel_unavailable');
  }

  if (!result.ok || !result.body?.delivery_id) {
    // Never echo tokens or raw upstream errors
    throw new AppError(502, 'channel_rejected');
  }
  return { deliveryId: result.body.delivery_id };
}
