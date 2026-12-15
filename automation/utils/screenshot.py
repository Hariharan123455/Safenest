import os
from datetime import datetime

def capture_screenshot(driver, test_id: str) -> str:
    os.makedirs("Test Results/Screenshots", exist_ok=True)
    ts = datetime.utcnow().strftime("%Y%m%d_%H%M%S")
    path = f"Test Results/Screenshots/{test_id}_{ts}.png"
    driver.save_screenshot(path)
    return path
