from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
from automation.config.settings import BASE_URL, EXPLICIT_WAIT

class BasePage:
    def __init__(self, driver):
        self.driver = driver
        self.wait = WebDriverWait(driver, EXPLICIT_WAIT)

    def open(self, path: str = ""):
        target = BASE_URL + path.lstrip("/")
        self.driver.get(target)

    def wait_visible(self, locator):
        return self.wait.until(EC.visibility_of_element_located(locator))

    def click(self, locator):
        el = self.wait.until(EC.element_to_be_clickable(locator))
        el.click()
        return el

    def type_text(self, locator, text: str):
        el = self.wait_visible(locator)
        el.clear()
        el.send_keys(text)
        return el
