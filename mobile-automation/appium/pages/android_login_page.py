from appium.webdriver.common.appiumby import AppiumBy
from pages.android_base_page import AndroidBasePage


class AndroidLoginPage(AndroidBasePage):
    BRAND_TITLE = (AppiumBy.XPATH, "//android.widget.TextView[@text='SAFENEST']")
    EMAIL_INPUT = (
        AppiumBy.XPATH,
        "//android.widget.EditText[contains(@text,'customer@test.com') or contains(@hint,'customer@test.com')]",
    )
    PASSWORD_INPUT = (
        AppiumBy.XPATH,
        "//android.widget.EditText[@password='true' or contains(@hint,'Enter password')]",
    )
    CUSTOMER_CHIP = (AppiumBy.XPATH, "//android.widget.TextView[@text='Customer']")
    WORKER_CHIP = (AppiumBy.XPATH, "//android.widget.TextView[@text='Worker (Priya)']")
    ADMIN_CHIP = (AppiumBy.XPATH, "//android.widget.TextView[@text='Admin']")
    SIGN_IN_TAB = (AppiumBy.XPATH, "//android.widget.TextView[@text='Sign In']")
    CREATE_ACCOUNT_TAB = (AppiumBy.XPATH, "//android.widget.TextView[@text='Create Account']")
    SUBMIT_BUTTON = (
        AppiumBy.XPATH,
        "//android.widget.TextView[starts-with(@text,'Enter ') or starts-with(@text,'Register as ')]",
    )

    def login_with_quick_role(self, role_chip_locator):
        self.click(role_chip_locator)
        self.click(self.SUBMIT_BUTTON)
