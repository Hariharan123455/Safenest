import json
import os
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse

# Support running as either `python -m automation.tests.run_suite` or `python automation/tests/run_suite.py`
PROJECT_ROOT = str(Path(__file__).resolve().parents[2])
if PROJECT_ROOT not in sys.path:
    sys.path.insert(0, PROJECT_ROOT)

from selenium.webdriver.common.by import By
from automation.config.settings import BASE_URL, validate_live_url
from automation.drivers.driver_factory import create_driver
from automation.pages.dashboard_page import DashboardPage
from automation.pages.login_page import LoginPage
from automation.utils.logger import get_logger
from automation.utils.screenshot import capture_screenshot


def is_expected_offline_api_error(message: str, base_host: str) -> bool:
    """Distinguish expected localhost:5001 API errors when testing a static Pages build."""
    lower = (message or "").lower()
    expected_network_fail = (
        "err_connection_refused" in lower
        or "failed to fetch" in lower
        or "failed to load resource" in lower
        or "mixed content" in lower
        or "err_failed" in lower
    )
    if base_host in ("localhost", "127.0.0.1"):
        return ":5001/" in lower and expected_network_fail
    return ("localhost:5001" in lower or "127.0.0.1:5001" in lower) and expected_network_fail


def clear_client_session(driver):
    driver.execute_script("window.localStorage.clear(); window.sessionStorage.clear();")


def run_check(results, driver, logger, test_id, module, name, priority, fn):
    t0 = time.time()
    screenshot_path = ""
    try:
        detail = fn()
        status = "Passed"
        actual = detail or f"{name} verified"
        logger.info("[PASS] %s (%s): %s", test_id, name, actual)
    except Exception as exc:
        status = "Failed"
        actual = f"{type(exc).__name__}: {exc}"
        screenshot_path = capture_screenshot(driver, test_id)
        logger.error("[FAIL] %s (%s): %s (screenshot=%s)", test_id, name, actual, screenshot_path)

    results.append({
        "test_id": test_id,
        "module": module,
        "test_name": name,
        "priority": priority,
        "status": status,
        "actual_result": actual,
        "screenshot": screenshot_path,
        "execution_time_ms": round((time.time() - t0) * 1000, 2),
    })


def run():
    logger = get_logger()
    validate_live_url(BASE_URL)
    logger.info("Starting Selenium E2E suite against %s", BASE_URL)

    base_host = (urlparse(BASE_URL).hostname or "").lower()
    results = []
    start_ts = time.time()
    driver = None

    try:
        driver = create_driver()
        dash = DashboardPage(driver)
        login_page = LoginPage(driver)

        def check_initial_load_and_redirect():
            dash.open_home()
            dash.wait_visible(LoginPage.BRAND_HEADER)
            login_page.wait_loaded()
            return f"Loaded {driver.current_url} with SAFENEST header and login form"

        def check_static_assets_loaded():
            broken = driver.execute_script(
                """
                const baseOrigin = window.location.origin;
                const issues = [];
                for (const el of document.querySelectorAll('script[src], link[rel="stylesheet"][href]')) {
                  const raw = el.getAttribute('src') || el.getAttribute('href');
                  if (!raw) continue;
                  const url = new URL(raw, window.location.href).href;
                  if (!url.startsWith(baseOrigin)) continue;
                  const entry = performance.getEntriesByName(url)[0];
                  if (!entry || (typeof entry.responseStatus === 'number' && entry.responseStatus >= 400)) {
                    issues.push(url + ' (status=' + (entry ? entry.responseStatus : 'missing') + ')');
                  }
                }
                return issues;
                """
            )
            if broken:
                raise AssertionError(f"Broken or missing static assets: {broken}")
            return "All same-origin CSS/JS bundles loaded cleanly"

        def check_document_accessibility_basics():
            lang = driver.execute_script("return document.documentElement.getAttribute('lang') || '';")
            if not lang:
                raise AssertionError("Missing lang attribute on <html>")
            ready = driver.execute_script("return document.readyState;")
            if ready != "complete":
                raise AssertionError(f"Unexpected readyState: {ready}")
            return f"html[lang='{lang}'], readyState={ready}"

        def check_login_inputs_present():
            email = login_page.wait_visible(LoginPage.EMAIL_INPUT)
            pw = login_page.wait_visible(LoginPage.PASSWORD_INPUT)
            if not email.is_enabled() or not pw.is_enabled():
                raise AssertionError("Email or password input is disabled")
            return "Email and password inputs are visible and enabled"

        def check_quick_role_customer():
            login_page.click(LoginPage.CUSTOMER_CHIP)
            email_val = login_page.wait_visible(LoginPage.EMAIL_INPUT).get_attribute("value")
            badge = login_page.wait_visible(LoginPage.ROLE_BADGE).text
            if email_val != "customer@test.com" or "CUSTOMER ROLE" not in badge:
                raise AssertionError(f"Unexpected state: email={email_val}, badge={badge}")
            return f"Customer chip populated {email_val} ({badge})"

        def check_quick_role_worker():
            login_page.click(LoginPage.WORKER_CHIP)
            email_val = login_page.wait_visible(LoginPage.EMAIL_INPUT).get_attribute("value")
            badge = login_page.wait_visible(LoginPage.ROLE_BADGE).text
            if email_val != "worker@test.com" or "WORKER ROLE" not in badge:
                raise AssertionError(f"Unexpected state: email={email_val}, badge={badge}")
            return f"Worker chip populated {email_val} ({badge})"

        def check_quick_role_admin():
            login_page.click(LoginPage.ADMIN_CHIP)
            email_val = login_page.wait_visible(LoginPage.EMAIL_INPUT).get_attribute("value")
            badge = login_page.wait_visible(LoginPage.ROLE_BADGE).text
            if email_val != "admin@test.com" or "ADMIN ROLE" not in badge:
                raise AssertionError(f"Unexpected state: email={email_val}, badge={badge}")
            return f"Admin chip populated {email_val} ({badge})"

        def check_dynamic_role_detection():
            login_page.type_text(LoginPage.EMAIL_INPUT, "ops.admin@safenest.example")
            badge = login_page.wait_visible(LoginPage.ROLE_BADGE).text
            if "ADMIN ROLE" not in badge:
                raise AssertionError(f"Expected ADMIN ROLE, got: {badge}")
            return f"Dynamic role detection updated badge to '{badge}'"

        def check_mode_switcher():
            login_page.click(LoginPage.CREATE_ACCOUNT_TAB)
            submit_txt = login_page.wait_visible(LoginPage.SUBMIT_BTN).text
            if "Register as" not in submit_txt:
                raise AssertionError(f"Expected 'Register as ...' button, got '{submit_txt}'")
            login_page.click(LoginPage.SIGN_IN_TAB)
            submit_txt_back = login_page.wait_visible(LoginPage.SUBMIT_BTN).text
            if "Portal" not in submit_txt_back:
                raise AssertionError(f"Expected '... Portal' button, got '{submit_txt_back}'")
            return "Switched cleanly between Sign In and Create Account"

        def check_security_footer():
            txt = login_page.wait_visible(LoginPage.FOOTER_TEXT).text
            if "Encrypted Session" not in txt:
                raise AssertionError(f"Unexpected footer text: {txt}")
            return f"Footer visible: {txt}"

        def check_login_route_redirects():
            for route in ("login-customer", "login-worker", "login-admin"):
                dash.open(route)
                login_page.wait_loaded()
            return "Redirect routes (login-customer, login-worker, login-admin) all loaded login"

        def check_ai_assistant_route():
            dash.open("ai-assistant")
            dash.wait_for_dashboard_text("NestAI")
            return "AI Assistant route rendered NestAI interface"

        def check_wallet_route():
            dash.open("wallet")
            dash.wait_document_ready()
            dash.wait.until(lambda d: len((d.find_element(By.TAG_NAME, "body").text or "").strip()) > 0)
            return "Wallet route rendered non-empty content"

        def check_booking_detail_route():
            dash.open("booking-detail")
            dash.wait_document_ready()
            dash.wait.until(lambda d: len((d.find_element(By.TAG_NAME, "body").text or "").strip()) > 0)
            return "Booking detail route rendered non-empty content"

        def check_customer_login_flow():
            login_page.open_login()
            clear_client_session(driver)
            login_page.open_login()
            login_page.wait_loaded()
            login_page.click(LoginPage.CUSTOMER_CHIP)
            login_page.click(LoginPage.SUBMIT_BTN)
            dash.wait.until(lambda d: "/login" not in d.current_url)
            dash.wait_for_dashboard_text("CUSTOMER PORTAL")
            session_raw = driver.execute_script("return window.localStorage.getItem('safenest_auth_session');")
            if not session_raw or "customer@test.com" not in session_raw:
                raise AssertionError("Customer session was not persisted in localStorage")
            return f"Logged in as customer and rendered CUSTOMER PORTAL at {driver.current_url}"

        def check_worker_login_flow():
            clear_client_session(driver)
            login_page.open_login()
            login_page.wait_loaded()
            login_page.click(LoginPage.WORKER_CHIP)
            login_page.click(LoginPage.SUBMIT_BTN)
            dash.wait.until(lambda d: "/login" not in d.current_url)
            dash.wait_for_dashboard_text("WORKER PORTAL")
            session_raw = driver.execute_script("return window.localStorage.getItem('safenest_auth_session');")
            if not session_raw or "worker@test.com" not in session_raw:
                raise AssertionError("Worker session was not persisted in localStorage")
            return f"Logged in as worker and rendered WORKER PORTAL at {driver.current_url}"

        def check_admin_login_flow():
            clear_client_session(driver)
            login_page.open_login()
            login_page.wait_loaded()
            login_page.click(LoginPage.ADMIN_CHIP)
            login_page.click(LoginPage.SUBMIT_BTN)
            dash.wait.until(lambda d: "/login" not in d.current_url)
            dash.wait_for_dashboard_text("ADMIN / DISPATCH PORTAL")
            session_raw = driver.execute_script("return window.localStorage.getItem('safenest_auth_session');")
            if not session_raw or "admin@test.com" not in session_raw:
                raise AssertionError("Admin session was not persisted in localStorage")
            return f"Logged in as admin and rendered ADMIN / DISPATCH PORTAL at {driver.current_url}"

        def check_desktop_viewport_no_overflow():
            clear_client_session(driver)
            driver.set_window_size(1440, 900)
            login_page.open_login()
            login_page.wait_loaded()
            metrics = driver.execute_script(
                "return {scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth};"
            )
            if metrics["scrollWidth"] > metrics["innerWidth"] + 2:
                raise AssertionError(f"Horizontal overflow at desktop viewport: {metrics}")
            return f"No horizontal overflow at 1440x900 ({metrics})"

        def check_mobile_viewport_responsive():
            try:
                driver.set_window_size(390, 844)
                login_page.open_login()
                login_page.wait_loaded()
                metrics = driver.execute_script(
                    "return {scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth};"
                )
                if metrics["scrollWidth"] > metrics["innerWidth"] + 2:
                    raise AssertionError(f"Horizontal overflow at mobile viewport: {metrics}")
                return f"No horizontal overflow at 390x844 ({metrics})"
            finally:
                driver.set_window_size(1440, 900)

        def check_no_unexpected_console_errors():
            errors = dash.get_severe_console_errors()
            offline_api = []
            unexpected = []
            for entry in errors:
                msg = entry.get("message", "")
                if is_expected_offline_api_error(msg, base_host):
                    offline_api.append(msg)
                else:
                    unexpected.append(msg)
            if unexpected:
                raise AssertionError(f"Unexpected SEVERE browser console errors: {unexpected[:5]}")
            return (
                f"0 unexpected SEVERE console errors "
                f"({len(offline_api)} expected offline localhost:5001 API errors)"
            )

        run_check(results, driver, logger, "E2E_001", "Smoke", "Initial load & redirect to Login", "Critical", check_initial_load_and_redirect)
        run_check(results, driver, logger, "E2E_002", "Assets", "Same-origin CSS/JS assets load without 404", "Critical", check_static_assets_loaded)
        run_check(results, driver, logger, "E2E_003", "Accessibility", "HTML lang and readyState", "Medium", check_document_accessibility_basics)
        run_check(results, driver, logger, "E2E_004", "Forms", "Login email and password inputs enabled", "High", check_login_inputs_present)
        run_check(results, driver, logger, "E2E_005", "Authentication", "Customer quick role chip", "High", check_quick_role_customer)
        run_check(results, driver, logger, "E2E_006", "Authentication", "Worker quick role chip", "High", check_quick_role_worker)
        run_check(results, driver, logger, "E2E_007", "Authentication", "Admin quick role chip", "High", check_quick_role_admin)
        run_check(results, driver, logger, "E2E_008", "Input Validation", "Dynamic role detection from email", "High", check_dynamic_role_detection)
        run_check(results, driver, logger, "E2E_009", "UI Validation", "Sign In / Create Account tab toggle", "Medium", check_mode_switcher)
        run_check(results, driver, logger, "E2E_010", "UI Validation", "Security footer visible", "Low", check_security_footer)
        run_check(results, driver, logger, "E2E_011", "Navigation", "Role login redirect routes", "High", check_login_route_redirects)
        run_check(results, driver, logger, "E2E_012", "Navigation", "AI Assistant route loads NestAI", "High", check_ai_assistant_route)
        run_check(results, driver, logger, "E2E_013", "Navigation", "Wallet route renders content", "High", check_wallet_route)
        run_check(results, driver, logger, "E2E_014", "Navigation", "Booking detail route renders content", "Medium", check_booking_detail_route)
        run_check(results, driver, logger, "E2E_015", "Session Management", "Customer login & session persistence", "Critical", check_customer_login_flow)
        run_check(results, driver, logger, "E2E_016", "Authorization", "Worker login & portal routing", "Critical", check_worker_login_flow)
        run_check(results, driver, logger, "E2E_017", "Authorization", "Admin login & portal routing", "Critical", check_admin_login_flow)
        run_check(results, driver, logger, "E2E_018", "Responsive Design", "Desktop viewport (1440x900) no overflow", "Medium", check_desktop_viewport_no_overflow)
        run_check(results, driver, logger, "E2E_019", "Responsive Design", "Mobile viewport (390x844) no overflow", "Medium", check_mobile_viewport_responsive)
        run_check(results, driver, logger, "E2E_020", "Error Handling", "No unexpected severe console errors", "Critical", check_no_unexpected_console_errors)
    except Exception as exc:
        logger.error("Selenium suite aborted due to setup error: %s", exc)
        if driver is not None:
            capture_screenshot(driver, "SUITE_SETUP_FAIL")
        results.append({
            "test_id": "E2E_000",
            "module": "Setup",
            "test_name": "WebDriver initialization",
            "priority": "Critical",
            "status": "Failed",
            "actual_result": f"{type(exc).__name__}: {exc}",
            "screenshot": "",
            "execution_time_ms": 0.0,
        })
    finally:
        if driver is not None:
            driver.quit()

    total = len(results)
    passed = sum(1 for r in results if r["status"] == "Passed")
    failed = sum(1 for r in results if r["status"] == "Failed")
    pass_rate = round((passed / total) * 100, 2) if total else 0.0
    duration = round(time.time() - start_ts, 2)

    os.makedirs("Test Results/JSON", exist_ok=True)
    os.makedirs("Test Results/Summary", exist_ok=True)
    with open("Test Results/JSON/execution-results.json", "w") as f:
        json.dump({
            "base_url": BASE_URL,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "total": total,
            "passed": passed,
            "failed": failed,
            "skipped": 0,
            "pass_rate": pass_rate,
            "duration_sec": duration,
            "results": results,
        }, f, indent=2)

    rows = "\n".join(
        f"| {r['test_id']} | {r['module']} | {r['test_name']} | {r['status']} | {r['execution_time_ms']}ms | {r['actual_result'].replace('|', '/')} |"
        for r in results
    )
    with open("Test Results/Summary/summary.md", "w") as f:
        f.write(
            f"# Live GitHub Pages E2E Execution Summary\n\n"
            f"- **Deployment URL:** {BASE_URL}\n"
            f"- **Total Test Cases Executed:** {total}\n"
            f"- **Passed:** {passed}\n"
            f"- **Failed:** {failed}\n"
            f"- **Pass Percentage:** {pass_rate}%\n"
            f"- **Execution Duration:** {duration}s\n\n"
            f"| ID | Module | Test | Status | Duration | Details |\n"
            f"| --- | --- | --- | --- | --- | --- |\n"
            f"{rows}\n"
        )

    if failed > 0:
        sys.exit(1)


if __name__ == "__main__":
    run()
