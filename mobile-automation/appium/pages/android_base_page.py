from pathlib import Path
from selenium.webdriver.common.actions import interaction
from selenium.webdriver.common.actions.action_builder import ActionBuilder
from selenium.webdriver.common.actions.pointer_input import PointerInput
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait

REPO_ROOT = Path(__file__).resolve().parents[3]
SCREENSHOT_DIR = REPO_ROOT / "Test Results" / "Screenshots"


class AndroidBasePage:
    """Shared Appium Android UiAutomator2 helpers for SafeNest screens."""

    def __init__(self, driver, timeout: int = 18):
        self.driver = driver
        self.wait = WebDriverWait(driver, timeout)

    def wait_visible(self, locator, timeout: int = None):
        wait = self.wait if timeout is None else WebDriverWait(self.driver, timeout)
        return wait.until(EC.visibility_of_element_located(locator))

    def is_present(self, locator, timeout: int = 2) -> bool:
        try:
            self.wait_visible(locator, timeout=timeout)
            return True
        except Exception:
            return False

    def click(self, locator, timeout: int = None):
        wait = self.wait if timeout is None else WebDriverWait(self.driver, timeout)
        el = wait.until(EC.element_to_be_clickable(locator))
        el.click()
        return el

    def hide_keyboard_safe(self):
        try:
            self.driver.hide_keyboard()
        except Exception:
            pass

    def type_text(self, locator, text: str, hide_kb: bool = True, timeout: int = None):
        el = self.wait_visible(locator, timeout=timeout)
        el.click()
        el.clear()
        if text:
            el.send_keys(text)
        if hide_kb:
            self.hide_keyboard_safe()
        return el

    def swipe_points(self, start_x: int, start_y: int, end_x: int, end_y: int, duration_ms: int = 350):
        finger = PointerInput(interaction.POINTER_TOUCH, "finger")
        actions = ActionBuilder(self.driver, mouse=finger)
        actions.pointer_action.move_to_location(start_x, start_y)
        actions.pointer_action.pointer_down()
        actions.pointer_action.pause(duration_ms / 1000.0)
        actions.pointer_action.move_to_location(end_x, end_y)
        actions.pointer_action.release()
        actions.perform()

    def scroll_down(self):
        size = self.driver.get_window_size()
        cx = int(size["width"] * 0.5)
        self.swipe_points(cx, int(size["height"] * 0.72), cx, int(size["height"] * 0.28))

    def scroll_up(self):
        size = self.driver.get_window_size()
        cx = int(size["width"] * 0.5)
        self.swipe_points(cx, int(size["height"] * 0.30), cx, int(size["height"] * 0.78))

    def scroll_horizontal_row_left(self, anchor_locator):
        anchor = self.wait_visible(anchor_locator)
        loc = anchor.location
        sz = anchor.size
        y = int(loc["y"] + sz["height"] * 0.5)
        win = self.driver.get_window_size()
        self.swipe_points(int(win["width"] * 0.85), y, int(win["width"] * 0.15), y)

    def scroll_horizontal_row_right(self, anchor_locator):
        anchor = self.wait_visible(anchor_locator)
        loc = anchor.location
        sz = anchor.size
        y = int(loc["y"] + sz["height"] * 0.5)
        win = self.driver.get_window_size()
        self.swipe_points(int(win["width"] * 0.15), y, int(win["width"] * 0.85), y)

    def scroll_until_visible(self, locator, max_swipes: int = 4):
        for idx in range(max_swipes + 1):
            if self.is_present(locator, timeout=2):
                return self.wait_visible(locator, timeout=4)
            if idx < max_swipes:
                self.scroll_down()
        return self.wait_visible(locator, timeout=5)

    def wait_alert_and_dismiss(self, expected_substring: str = None, button_text: str = None, timeout: int = 10) -> str:
        from appium.webdriver.common.appiumby import AppiumBy

        wait = WebDriverWait(self.driver, timeout)
        title_loc = (AppiumBy.XPATH, "//android.widget.TextView[@resource-id='android:id/alertTitle' or contains(@resource-id,'alertTitle')]")
        msg_loc = (AppiumBy.XPATH, "//android.widget.TextView[@resource-id='android:id/message']")
        title_el = wait.until(EC.visibility_of_element_located(title_loc))
        msg_text = ""
        try:
            msg_text = self.driver.find_element(*msg_loc).text or ""
        except Exception:
            pass
        combined = f"{title_el.text} | {msg_text}"
        if expected_substring and expected_substring.lower() not in combined.lower():
            raise AssertionError(f"Expected alert containing '{expected_substring}', got '{combined}'")

        if button_text:
            btn_loc = (AppiumBy.XPATH, f"//android.widget.Button[contains(@text,'{button_text}')]")
        else:
            btn_loc = (AppiumBy.XPATH, "//android.widget.Button[@resource-id='android:id/button1']")
        wait.until(EC.element_to_be_clickable(btn_loc)).click()
        return combined

    def capture_screenshot(self, test_id: str) -> str:
        SCREENSHOT_DIR.mkdir(parents=True, exist_ok=True)
        path = SCREENSHOT_DIR / f"appium_{test_id}.png"
        try:
            self.driver.save_screenshot(str(path))
            return str(path.relative_to(REPO_ROOT))
        except Exception:
            return ""
