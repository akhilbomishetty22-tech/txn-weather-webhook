// Central configuration read from environment variables (no secrets in code).
export const config = {
  port: Number(process.env.PORT || 4200),
  eventToken: process.env.EVENT_TOKEN,
  channelToken: process.env.CHANNEL_TOKEN,
  transactionBaseUrl: process.env.TRANSACTION_BASE_URL,
  channelWebhookUrl: process.env.CHANNEL_WEBHOOK_URL,
  weatherMode: process.env.WEATHER_MODE || 'mock',
  weatherMockUrl: process.env.WEATHER_MOCK_URL,
  weatherLiveUrl: process.env.WEATHER_LIVE_URL || 'https://api.open-meteo.com/v1/forecast',
  // Spec: maximum 2500 ms for each network operation
  timeoutMs: Math.min(Number(process.env.REQUEST_TIMEOUT_MS || 2500), 2500),
};

export function assertConfig() {
  const missing = ['EVENT_TOKEN', 'CHANNEL_TOKEN', 'TRANSACTION_BASE_URL', 'CHANNEL_WEBHOOK_URL']
    .filter((name) => !process.env[name]);
  if (missing.length) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }
}
