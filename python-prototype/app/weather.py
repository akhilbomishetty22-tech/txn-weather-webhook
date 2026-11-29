import requests
from app.config import get_timeout

GEO_URL = "https://geocoding-api.open-meteo.com/v1/search"
FORECAST_URL = "https://api.open-meteo.com/v1/forecast"


def get_weather(city: str) -> dict:
    """Return current weather for a city name using Open-Meteo (no API key needed)."""
    geo = requests.get(GEO_URL, params={"name": city, "count": 1}, timeout=get_timeout())
    geo.raise_for_status()
    results = geo.json().get("results")
    if not results:
        raise ValueError(f"Location not found: {city}")
    loc = results[0]

    resp = requests.get(
        FORECAST_URL,
        params={
            "latitude": loc["latitude"],
            "longitude": loc["longitude"],
            "current": "temperature_2m,wind_speed_10m,weather_code",
        },
        timeout=get_timeout(),
    )
    resp.raise_for_status()
    current = resp.json()["current"]
    return {
        "city": loc["name"],
        "temperature_c": current["temperature_2m"],
        "wind_kmh": current["wind_speed_10m"],
        "weather_code": current["weather_code"],
    }