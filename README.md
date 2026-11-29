# Transaction Webhook with Weather Data

Middleware that reads transactions, and for every successful transaction fetches
current weather (Open-Meteo, no API key) and POSTs a structured JSON payload to a
communication webhook.

## Project structure

- `app/config.py`: environment variable loading
- `app/weather.py`: Open-Meteo geocoding and current weather
- `app/webhook.py`: payload builder and webhook POST (timeout + retries)
- `app/main.py`: entry point
- `tests/`: unit tests (pytest)
- `postman/`: Postman collection
- `logs/`: test log (5 successful cycles)

## Setup

    python -m venv venv
    venv\Scripts\activate
    pip install -r requirements.txt

Copy `.env.example` to `.env` and fill in the values.

## Environment variables

| Variable | Description |
|---|---|
| TRANSACTION_URL | Mock transaction endpoint (GET, returns JSON) |
| WEBHOOK_URL | Target communication webhook (POST) |
| HTTP_TIMEOUT | Timeout in seconds for every HTTP call (default 5) |

No credentials are hardcoded. `.env` is git-ignored.

## Run

    python -m app.main            # reads transactions from TRANSACTION_URL
    python -m app.main --sample   # uses local sample_transactions.json

Logs are written to `logs/test_log.txt`.

## Payload example

    {
      "transaction_id": "T1",
      "status": "success",
      "amount": 500,
      "location": "Bangalore",
      "weather": {"city": "Bengaluru", "temperature_c": 24.1, "wind_kmh": 9.0, "weather_code": 1}
    }

## Tests

    pytest -v

## Error handling

- Every HTTP call uses a timeout (HTTP_TIMEOUT, default 5s), so the app never hangs on API downtime.
- Webhook POST retries up to 3 times with backoff on 429/5xx responses.
- If the weather API fails, the webhook is still sent with an error marker for weather.
- Transactions with status other than success are skipped.
