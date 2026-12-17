import platform
from selenium.webdriver.common.keys import Keys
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
        self.wait_document_ready()

    def wait_document_ready(self):
        self.wait.until(lambda d: d.execute_script("return document.readyState") == "complete")

    def wait_present(self, locator):
        return self.wait.until(EC.presence_of_element_located(locator))

    def wait_visible(self, locator):
        return self.wait.until(EC.visibility_of_element_located(locator))

    def wait_url_contains(self, fragment: str):
        return self.wait.until(EC.url_contains(fragment))

    def click(self, locator):
        el = self.wait.until(EC.element_to_be_clickable(locator))
        self.driver.execute_script("arguments[0].scrollIntoView({block: 'center'});", el)
        el.click()
        return el

    def type_text(self, locator, text: str):
        el = self.wait_visible(locator)
        self.driver.execute_script("arguments[0].scrollIntoView({block: 'center'});", el)
        el.click()
        if el.get_attribute("value"):
            modifier = Keys.COMMAND if platform.system() == "Darwin" else Keys.CONTROL
            el.send_keys(modifier, "a")
            el.send_keys(Keys.BACKSPACE)
        if el.get_attribute("value"):
            el.clear()
        if text:
            el.send_keys(text)
        return el

    def get_severe_console_errors(self):
        try:
            logs = self.driver.get_log("browser")
        except Exception:
            return []
        return [entry for entry in logs if entry.get("level") == "SEVERE"]
