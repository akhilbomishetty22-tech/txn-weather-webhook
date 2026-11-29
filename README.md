# Transaction to Weather Webhook Middleware

Node.js middleware that accepts a transaction event, verifies its token, confirms the
transaction with the authoritative transaction service, fetches current weather for
its coordinates, maps everything to the exact notification schema and POSTs it to a
communication-channel webhook.

Node.js 20+ is required. There are no npm dependencies (native fetch and node:http only).

## Structure

- `src/app.js`: HTTP route, event-token check, error handling
- `src/config.js`: environment configuration
- `src/http.js`: AppError and fetch with hard timeout
- `src/transaction.js`: event validation and transaction lookup
- `src/weather.js`: Open-Meteo (live) and local mock weather
- `src/transform.js`: exact notification mapping
- `src/webhook.js`: channel delivery with token and timeout
- `MOCK_SERVICES/`, `FIXTURES/`: supplied local transaction, weather and channel services
- `TESTS/`: test scripts, test cases and execution logs
- `evidence/`: receiver delivery records and middleware responses from the real test runs
- `postman/`: Postman collection
- `python-prototype/`: earlier Python prototype (not part of the solution)

## Setup

1. Copy `.env.example` to `.env`.
2. Set `EVENT_TOKEN` and `CHANNEL_TOKEN` to long random local values. Never commit `.env`.
3. Terminal A: `node --env-file=.env MOCK_SERVICES/server.mjs`
4. Terminal B: `node --env-file=.env src/app.js`

## Environment variables

| Variable | Description |
|---|---|
| PORT | Middleware port (default 4200) |
| MOCK_PORT | Mock services port (default 4100) |
| EVENT_TOKEN | Shared secret expected in the X-Event-Token header |
| CHANNEL_TOKEN | Secret sent to the channel in the X-Channel-Token header |
| TRANSACTION_BASE_URL | Transaction lookup base URL |
| CHANNEL_WEBHOOK_URL | Communication-channel webhook URL |
| WEATHER_MODE | `mock` (local fixed responses) or `live` (Open-Meteo) |
| WEATHER_MOCK_URL | Local mock weather URL |
| WEATHER_LIVE_URL | Open-Meteo forecast URL |
| REQUEST_TIMEOUT_MS | Timeout per network call (capped at 2500) |

## Weather modes

- `mock`: deterministic responses from the local mock service. All recorded test runs used this mode.
- `live`: calls the public Open-Meteo API. Implemented, but not used in the recorded test runs.

## API

`POST /api/transaction-event` with header `X-Event-Token` and body
`{"transaction_id": "TXN-2601101", "event_type": "transaction.completed"}`

| Status | Meaning |
|---|---|
| 200 | Notification delivered (`delivery_id` returned) |
| 202 | Event ignored (transaction is not a successful one), nothing forwarded |
| 400 | Malformed JSON, invalid event or invalid coordinates |
| 401 | Missing or invalid event token |
| 404 | Unknown transaction ID |
| 413 | Request body too large |
| 502 / 504 | Transaction service, weather provider or channel failed or timed out |

## Tests

With both services running:

    node --env-file=.env TESTS/run-success-cycles.mjs
    node --env-file=.env TESTS/run-negative-tests.mjs

Results: `TESTS/TEST_EXECUTION_LOG.csv` (five success cycles), `TESTS/NEGATIVE_TEST_RESULTS.csv`
(failed, invalid, unauthorized, unknown ID, timeouts, malformed JSON, extra keys, invalid channel token)
and the raw receiver records in `evidence/`.

## Security

- Event token compared in constant time before any I/O
- Tokens only come from the environment and are never logged or returned
- Request body limit, strict ID format, coordinate validation
- Every network call has a timeout of at most 2500 ms and there are no retries
- Outbound payload is built only from the authoritative transaction and weather data

## Postman

`postman/Spice_Transaction_Weather.postman_collection.json` contains 14 documented requests
(five success events, failed transaction, invalid coordinates, missing and wrong token, unknown ID,
malformed JSON, receiver inspection, mock transaction and weather lookups) with assertions in each
Tests tab. Import it, set the collection variable `event_token` to your local EVENT_TOKEN as a
current value (never commit it), then run the requests. Tokens are intentionally empty in the repository.

## Postman

`postman/Spice_Transaction_Weather.postman_collection.json` contains 14 documented requests
(five success events, failed transaction, invalid coordinates, missing and wrong token, unknown ID,
malformed JSON, receiver inspection, mock transaction and weather lookups) with assertions in each
Tests tab. Import it, set the collection variable `event_token` to your local EVENT_TOKEN as a
current value (never commit it), then run the requests. Tokens are intentionally empty in the repository.
