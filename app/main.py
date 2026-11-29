import argparse
import json
import logging

import requests

from app.config import get_env, get_timeout
from app.weather import get_weather
from app.webhook import build_payload, send_webhook

log = logging.getLogger(__name__)


def process_transaction(txn: dict) -> bool:
    """Send a webhook for a successful transaction, enriched with weather."""
    if txn.get("status") != "success":
        log.info("Skipped txn=%s status=%s", txn.get("id"), txn.get("status"))
        return False
    try:
        weather = get_weather(txn["location"])
    except (requests.RequestException, ValueError) as exc:
        # Weather failure must not block the webhook
        log.warning("Weather unavailable txn=%s err=%s", txn.get("id"), exc)
        weather = {"error": "weather_unavailable"}
    return send_webhook(build_payload(txn, weather))


def load_transactions(use_sample: bool) -> list:
    """Load transactions from the mock endpoint (or a local sample file)."""
    if use_sample:
        with open("sample_transactions.json", encoding="utf-8") as f:
            return json.load(f)
    resp = requests.get(get_env("TRANSACTION_URL"), timeout=get_timeout())
    resp.raise_for_status()
    data = resp.json()
    return data if isinstance(data, list) else [data]


def main() -> None:
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(message)s",
        handlers=[logging.FileHandler("logs/test_log.txt"), logging.StreamHandler()],
    )
    parser = argparse.ArgumentParser()
    parser.add_argument("--sample", action="store_true", help="use local sample data")
    args = parser.parse_args()

    transactions = load_transactions(args.sample)
    ok = sum(process_transaction(t) for t in transactions)
    log.info("Done: %s/%s webhooks sent", ok, len(transactions))


if __name__ == "__main__":
    main()
