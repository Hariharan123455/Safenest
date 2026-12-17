import os

BASE_URL = os.environ.get("BASE_URL", "https://hariharan123455.github.io/Safenest/").rstrip("/") + "/"
HEADLESS = os.environ.get("HEADLESS", "true").lower() == "true"
ALLOW_LOCAL_BASE_URL = os.environ.get("ALLOW_LOCAL_BASE_URL", "false").lower() == "true"
EXPLICIT_WAIT = int(os.environ.get("EXPLICIT_WAIT", "20"))
PAGE_LOAD_TIMEOUT = int(os.environ.get("PAGE_LOAD_TIMEOUT", "30"))
RETRY_COUNT = int(os.environ.get("RETRY_COUNT", "1"))
MAX_WORKERS = int(os.environ.get("MAX_WORKERS", "4"))


def validate_live_url(url: str) -> None:
    if ALLOW_LOCAL_BASE_URL:
        return
    lower = url.lower()
    if "localhost" in lower or "127.0.0.1" in lower or "0.0.0.0" in lower:
        raise ValueError(
            f"Refusing to run Selenium against local URL: {url}. "
            "Set BASE_URL to live GitHub Pages or set ALLOW_LOCAL_BASE_URL=true for local verification."
        )
