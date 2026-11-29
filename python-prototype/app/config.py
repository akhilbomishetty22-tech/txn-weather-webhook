import os
from dotenv import load_dotenv

load_dotenv()


def get_env(name: str) -> str:
    """Read a required environment variable; fail fast if missing."""
    value = os.getenv(name)
    if not value:
        raise RuntimeError(f"Missing required env var: {name}")
    return value


def get_timeout() -> float:
    """HTTP timeout in seconds (default 5)."""
    return float(os.getenv("HTTP_TIMEOUT", "5"))