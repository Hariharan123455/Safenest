from selenium.webdriver.common.by import By
from automation.pages.base_page import BasePage


class LoginPage(BasePage):
    BRAND_HEADER = (By.XPATH, "//div[@dir='auto' and normalize-space(.)='SAFENEST']")
    EMAIL_INPUT = (
        By.CSS_SELECTOR,
        "input[placeholder*='customer@test.com' i], input[placeholder*='email' i], input[type='email']",
    )
    PASSWORD_INPUT = (
        By.CSS_SELECTOR,
        "input[placeholder*='Enter password' i]",
    )
    PASSWORD_TOGGLE_BTN = (
        By.XPATH,
        "//input[@placeholder='Enter password']/following-sibling::*[@tabindex='0' or @role='button']",
    )
    SIGN_IN_TAB = (By.XPATH, "//div[@dir='auto' and normalize-space(.)='Sign In']")
    CREATE_ACCOUNT_TAB = (By.XPATH, "//div[@dir='auto' and normalize-space(.)='Create Account']")
    CUSTOMER_CHIP = (By.XPATH, "//div[@dir='auto' and normalize-space(.)='Customer']")
    WORKER_CHIP = (By.XPATH, "//div[@dir='auto' and normalize-space(.)='Worker (Priya)']")
    ADMIN_CHIP = (By.XPATH, "//div[@dir='auto' and normalize-space(.)='Admin']")
    PRIYA_COOK_CHIP = (By.XPATH, "//div[@dir='auto' and contains(normalize-space(.), 'Priya (Cook)')]")
    RAJESH_CLEANER_CHIP = (By.XPATH, "//div[@dir='auto' and contains(normalize-space(.), 'Rajesh (Cleaner)')]")
    ANITA_BABYSITTER_CHIP = (By.XPATH, "//div[@dir='auto' and contains(normalize-space(.), 'Anita (Babysitter)')]")
    VIKRAM_DRIVER_CHIP = (By.XPATH, "//div[@dir='auto' and contains(normalize-space(.), 'Vikram (Driver)')]")
    AMIT_ELECTRICIAN_CHIP = (By.XPATH, "//div[@dir='auto' and contains(normalize-space(.), 'Amit (Electrician)')]")
    ROLE_BADGE = (
        By.XPATH,
        "//div[@dir='auto' and (normalize-space(.)='CUSTOMER ROLE' or normalize-space(.)='WORKER ROLE' or normalize-space(.)='ADMIN ROLE')]",
    )
    SUBMIT_BTN = (
        By.XPATH,
        "//div[@dir='auto' and ((starts-with(normalize-space(.), 'Enter ') and contains(normalize-space(.), 'Portal')) or starts-with(normalize-space(.), 'Register as '))]",
    )
    FOOTER_TEXT = (By.XPATH, "//div[@dir='auto' and contains(normalize-space(.), 'Encrypted Session')]")

    def open_login(self):
        self.open("login")

    def wait_loaded(self):
        self.wait_visible(self.BRAND_HEADER)
        self.wait_visible(self.EMAIL_INPUT)
        self.wait_visible(self.PASSWORD_INPUT)

    def login(self, email: str, password: str = "1234"):
        self.type_text(self.EMAIL_INPUT, email)
        self.type_text(self.PASSWORD_INPUT, password)
        self.click(self.SUBMIT_BTN)
