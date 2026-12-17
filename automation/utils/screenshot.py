import os
import re
from datetime import datetime, timezone


def capture_screenshot(driver, test_id: str) -> str:
    if driver is None:
        return ""
    os.makedirs("Test Results/Screenshots", exist_ok=True)
    safe_id = re.sub(r"[^A-Za-z0-9_-]+", "_", test_id).strip("_") or "failure"
    ts = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    path = f"Test Results/Screenshots/{safe_id}_{ts}.png"
    try:
        driver.save_screenshot(path)
        return path
    except Exception:
        return ""
