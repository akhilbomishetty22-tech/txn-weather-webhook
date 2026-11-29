import logging

import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

from app.config import get_env, get_timeout

log = logging.getLogger(__name__)


def build_payload(txn: dict, weather: dict) -> dict:
    """Build the webhook payload. Keys must match the client's JSON schema."""
    return {
        "transaction_id": txn["id"],
        "status": txn["status"],
        "amount": txn.get("amount"),
        "location": txn.get("location"),
        "weather": weather,
    }


def _session() -> requests.Session:
    """Session with limited retries so a flaky server cannot hang the app."""
    session = requests.Session()
    retry = Retry(
        total=3,
        backoff_factor=1,
        status_forcelist=[429, 500, 502, 503, 504],
        allowed_methods=["POST"],
    )
    session.mount("https://", HTTPAdapter(max_retries=retry))
    return session


def send_webhook(payload: dict) -> bool:
    """POST the payload to the webhook. Returns True on success, False on failure."""
    txn_id = payload.get("transaction_id")
    try:
        resp = _session().post(get_env("WEBHOOK_URL"), json=payload, timeout=get_timeout())
        resp.raise_for_status()
        log.info("Webhook OK txn=%s status=%s", txn_id, resp.status_code)
        return True
    except requests.exceptions.Timeout:
        log.error("Webhook timeout txn=%s", txn_id)
    except requests.exceptions.RequestException as exc:
        log.error("Webhook failed txn=%s err=%s", txn_id, exc)
    return False
