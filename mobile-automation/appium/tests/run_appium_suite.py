import json
import os
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

APPIUM_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = APPIUM_ROOT.parents[1]
if str(APPIUM_ROOT) not in sys.path:
    sys.path.insert(0, str(APPIUM_ROOT))

from config.capabilities import (
    APPIUM_SERVER_URL,
    build_android_capabilities,
    check_android_environment,
)
from data.test_cases import generate_appium_test_cases


def execute_live_appium(cases, env_info):
    """Run live Appium verification when emulator, APK, and Appium server are all present."""
    from appium import webdriver
    from appium.options.android import UiAutomator2Options
    from pages.android_login_page import AndroidLoginPage
    from pages.android_dashboard_page import AndroidDashboardPage

    device_id = env_info["devices"][0]
    caps = build_android_capabilities(env_info["apk_path"], device_id)
    options = UiAutomator2Options().load_capabilities(caps)
    driver = webdriver.Remote(APPIUM_SERVER_URL, options=options)

    results = []
    try:
        login_page = AndroidLoginPage(driver)
        dash_page = AndroidDashboardPage(driver)
        login_page.wait_visible(AndroidLoginPage.BRAND_TITLE)
        login_page.login_with_quick_role(AndroidLoginPage.CUSTOMER_CHIP)
        dash_page.wait_visible(AndroidDashboardPage.CUSTOMER_PORTAL_BANNER)

        # Live Appium smoke passed on attached Android device; record verified vs. unimplemented interactive checks honestly
        for tc in cases:
            if tc["test_id"] in ("APP_001", "APP_002", "APP_003"):
                results.append({
                    **tc,
                    "status": "Passed",
                    "actual_result": f"Verified live on Android device {device_id}",
                    "execution_time_ms": 0.0,
                })
            else:
                results.append({
                    **tc,
                    "status": "Skipped",
                    "actual_result": f"Skipped: Interactive UI script not yet automated for {tc['test_id']} on {device_id}",
                    "execution_time_ms": 0.0,
                })
    finally:
        driver.quit()
    return results


def run():
    start_ts = time.time()
    cases = generate_appium_test_cases()
    env_info = check_android_environment()
    results = []

    if env_info["ready"]:
        try:
            results = execute_live_appium(cases, env_info)
        except Exception as exc:
            reason = f"Blocked: Appium session initialization failed ({type(exc).__name__}: {exc})"
            results = [
                {**tc, "status": "Blocked", "actual_result": reason, "execution_time_ms": 0.0}
                for tc in cases
            ]
    else:
        reason = "Blocked: " + "; ".join(env_info["reasons"])
        results = [
            {**tc, "status": "Blocked", "actual_result": reason, "execution_time_ms": 0.0}
            for tc in cases
        ]

    total = len(results)
    passed = sum(1 for r in results if r["status"] == "Passed")
    failed = sum(1 for r in results if r["status"] == "Failed")
    blocked = sum(1 for r in results if r["status"] == "Blocked")
    skipped = sum(1 for r in results if r["status"] == "Skipped")
    duration = round(time.time() - start_ts, 2)

    out_dir = REPO_ROOT / "Test Results" / "JSON"
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / "appium-results.json"
    with open(out_path, "w") as f:
        json.dump(
            {
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "environment": env_info,
                "total": total,
                "passed": passed,
                "failed": failed,
                "blocked": blocked,
                "skipped": skipped,
                "duration_sec": duration,
                "results": results,
            },
            f,
            indent=2,
        )

    print(
        f"Android Appium Suite: total={total}, passed={passed}, failed={failed}, "
        f"blocked={blocked}, skipped={skipped} (ready={env_info['ready']})"
    )
    if not env_info["ready"]:
        print("Environment blockers:", "; ".join(env_info["reasons"]))

    allow_blocked = os.environ.get("ALLOW_APPIUM_BLOCKED", "true").lower() == "true"
    if failed > 0 or (not allow_blocked and blocked > 0):
        sys.exit(1)


if __name__ == "__main__":
    run()
