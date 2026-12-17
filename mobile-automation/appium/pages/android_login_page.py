from appium.webdriver.common.appiumby import AppiumBy
from pages.android_base_page import AndroidBasePage


class AndroidLoginPage(AndroidBasePage):
    """Android UiAutomator2 selectors and helpers for Unified Login (`src/app/login.js`)."""

    BRAND_TITLE = (AppiumBy.XPATH, "//android.widget.TextView[contains(@text,'SAFENEST')]")
    BRAND_SUBTITLE = (
        AppiumBy.XPATH,
        "//android.widget.TextView[contains(@text,'AI-Powered Domestic Assistance')]",
    )
    EMAIL_INPUT = (AppiumBy.XPATH, "(//android.widget.EditText)[1]")
    PASSWORD_INPUT = (AppiumBy.XPATH, "(//android.widget.EditText)[2]")
    EYE_BUTTON = (
        AppiumBy.XPATH,
        "(//android.widget.EditText)[2]/following-sibling::android.view.ViewGroup[@clickable='true']",
    )

    CUSTOMER_CHIP = (AppiumBy.XPATH, "//android.widget.TextView[normalize-space(@text)='Customer']")
    WORKER_CHIP = (AppiumBy.XPATH, "//android.widget.TextView[contains(@text,'Worker (Priya)')]")
    ADMIN_CHIP = (AppiumBy.XPATH, "//android.widget.TextView[normalize-space(@text)='Admin']")

    PRIYA_COOK_CHIP = (AppiumBy.XPATH, "//android.widget.TextView[contains(@text,'Priya (Cook)')]")
    RAJESH_CLEANER_CHIP = (AppiumBy.XPATH, "//android.widget.TextView[contains(@text,'Rajesh (Cleaner)')]")
    ANITA_BABYSITTER_CHIP = (AppiumBy.XPATH, "//android.widget.TextView[contains(@text,'Anita (Babysitter)')]")
    VIKRAM_DRIVER_CHIP = (AppiumBy.XPATH, "//android.widget.TextView[contains(@text,'Vikram (Driver)')]")
    AMIT_ELECTRICIAN_CHIP = (AppiumBy.XPATH, "//android.widget.TextView[contains(@text,'Amit (Electrician)')]")

    ROLE_BADGE_WORKER = (AppiumBy.XPATH, "//android.widget.TextView[@text='WORKER ROLE']")
    ROLE_BADGE_ADMIN = (AppiumBy.XPATH, "//android.widget.TextView[@text='ADMIN ROLE']")
    ROLE_BADGE_CUSTOMER = (AppiumBy.XPATH, "//android.widget.TextView[@text='CUSTOMER ROLE']")

    SIGN_IN_TAB = (AppiumBy.XPATH, "//android.widget.TextView[normalize-space(@text)='Sign In']")
    CREATE_ACCOUNT_TAB = (AppiumBy.XPATH, "//android.widget.TextView[normalize-space(@text)='Create Account']")
    SUBMIT_BUTTON = (
        AppiumBy.XPATH,
        "//android.widget.TextView[starts-with(@text,'Enter ') or starts-with(@text,'Register as ')]",
    )

    def get_email_value(self) -> str:
        return self.wait_visible(self.EMAIL_INPUT).text or ""

    def select_specific_worker_chip(self, chip_locator):
        if not self.is_present(chip_locator, timeout=2):
            self.scroll_horizontal_row_left(self.PRIYA_COOK_CHIP)
        if not self.is_present(chip_locator, timeout=2):
            self.scroll_horizontal_row_left(self.RAJESH_CLEANER_CHIP)
        self.click(chip_locator)

    def login_with_quick_role(self, role_chip_locator):
        self.click(role_chip_locator)
        self.hide_keyboard_safe()
        btn = self.scroll_until_visible(self.SUBMIT_BUTTON, max_swipes=2)
        btn.click()
