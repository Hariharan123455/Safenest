from selenium.webdriver.common.by import By
from automation.pages.base_page import BasePage


class LoginPage(BasePage):
    BRAND_HEADER = (By.XPATH, "//*[contains(text(),'SAFENEST')]")
    EMAIL_INPUT = (By.CSS_SELECTOR, "input[placeholder*='customer@test.com' i], input[placeholder*='email' i], input[type='email']")
    PASSWORD_INPUT = (By.CSS_SELECTOR, "input[placeholder*='Enter password' i], input[type='password']")
    SIGN_IN_TAB = (By.XPATH, "//*[text()='Sign In']")
    CREATE_ACCOUNT_TAB = (By.XPATH, "//*[text()='Create Account']")
    CUSTOMER_CHIP = (By.XPATH, "//*[text()='Customer']")
    WORKER_CHIP = (By.XPATH, "//*[contains(text(),'Worker (Priya)')]")
    ADMIN_CHIP = (By.XPATH, "//*[text()='Admin']")
    ROLE_BADGE = (By.XPATH, "//*[contains(text(),'CUSTOMER ROLE') or contains(text(),'WORKER ROLE') or contains(text(),'ADMIN ROLE')]")
    SUBMIT_BTN = (By.XPATH, "//*[contains(text(),'Portal') or contains(text(),'Register as')]")
    FOOTER_TEXT = (By.XPATH, "//*[contains(text(),'Encrypted Session')]")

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
