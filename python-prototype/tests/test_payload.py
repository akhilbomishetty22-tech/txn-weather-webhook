import json
import os
from unittest.mock import patch

import pytest
import requests
from jsonschema import validate

from app.main import process_transaction
from app.webhook import build_payload, send_webhook

TXN = {"id": "T1", "status": "success", "amount": 500, "location": "Bangalore"}
WEATHER = {"city": "Bengaluru", "temperature_c": 24.1, "wind_kmh": 9.0, "weather_code": 1}


# ---------- payload ----------
def test_payload_has_required_keys():
    payload = build_payload(TXN, WEATHER)
    assert set(payload) == {"transaction_id", "status", "amount", "location", "weather"}
    assert payload["weather"]["temperature_c"] == 24.1


def test_payload_is_json_serializable():
    json.dumps(build_payload(TXN, WEATHER))


def test_payload_handles_missing_optional_fields():
    payload = build_payload({"id": "T9", "status": "success"}, WEATHER)
    assert payload["amount"] is None
    assert payload["location"] is None


# ---------- webhook ----------
def test_webhook_success(monkeypatch):
    monkeypatch.setenv("WEBHOOK_URL", "https://example.com/hook")
    with patch("requests.Session.post") as post:
        post.return_value.raise_for_status.return_value = None
        post.return_value.status_code = 200
        assert send_webhook(build_payload(TXN, WEATHER)) is True


def test_webhook_timeout_does_not_hang(monkeypatch):
    monkeypatch.setenv("WEBHOOK_URL", "https://example.com/hook")
    with patch("requests.Session.post", side_effect=requests.exceptions.Timeout):
        assert send_webhook(build_payload(TXN, WEATHER)) is False


def test_webhook_connection_error_returns_false(monkeypatch):
    monkeypatch.setenv("WEBHOOK_URL", "https://example.com/hook")
    with patch("requests.Session.post", side_effect=requests.exceptions.ConnectionError):
        assert send_webhook(build_payload(TXN, WEATHER)) is False


def test_webhook_http_error_returns_false(monkeypatch):
    monkeypatch.setenv("WEBHOOK_URL", "https://example.com/hook")
    with patch("requests.Session.post") as post:
        post.return_value.raise_for_status.side_effect = requests.exceptions.HTTPError
        assert send_webhook(build_payload(TXN, WEATHER)) is False


# ---------- process_transaction ----------
def test_failed_transaction_is_skipped():
    with patch("app.main.send_webhook") as send:
        assert process_transaction({"id": "T4", "status": "failed"}) is False
        send.assert_not_called()


def test_success_transaction_sends_webhook():
    with patch("app.main.get_weather", return_value=WEATHER), \
         patch("app.main.send_webhook", return_value=True) as send:
        assert process_transaction(TXN) is True
        assert send.call_args[0][0]["weather"] == WEATHER


def test_weather_failure_still_sends_webhook():
    with patch("app.main.get_weather", side_effect=requests.exceptions.Timeout), \
         patch("app.main.send_webhook", return_value=True) as send:
        assert process_transaction(TXN) is True
        assert send.call_args[0][0]["weather"] == {"error": "weather_unavailable"}


def test_unknown_location_still_sends_webhook():
    with patch("app.main.get_weather", side_effect=ValueError("Location not found")), \
         patch("app.main.send_webhook", return_value=True) as send:
        assert process_transaction(TXN) is True


# ---------- schema (runs once schema.json is added) ----------
@pytest.mark.skipif(not os.path.exists("schema.json"), reason="schema.json not added yet")
def test_payload_matches_client_schema():
    with open("schema.json", encoding="utf-8") as f:
        schema = json.load(f)
    validate(build_payload(TXN, WEATHER), schema)
