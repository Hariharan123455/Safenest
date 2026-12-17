from selenium.webdriver.common.by import By
from automation.pages.base_page import BasePage


class DashboardPage(BasePage):
    BRAND_HEADER = (By.XPATH, "//div[@dir='auto' and normalize-space(.)='SAFENEST']")
    SEARCH_INPUT = (By.CSS_SELECTOR, "input[placeholder*='Search' i]")
    SOS_BUTTON = (By.XPATH, "//div[@dir='auto' and contains(normalize-space(.), 'SOS')]")
    SWITCH_ROLE_BTN = (By.XPATH, "//div[@dir='auto' and normalize-space(.)='Switch']")
    TAB_HOME = (By.XPATH, "//div[@dir='auto' and normalize-space(.)='Home']")
    TAB_BOOKINGS = (By.XPATH, "//div[@dir='auto' and normalize-space(.)='Bookings']")
    TAB_MAP = (By.XPATH, "//div[@dir='auto' and normalize-space(.)='Live Map']")
    TAB_SETTINGS = (By.XPATH, "//div[@dir='auto' and normalize-space(.)='Settings']")
    CATEGORY_ALL = (By.XPATH, "//div[@dir='auto' and normalize-space(.)='All']")
    CATEGORY_COOK = (By.XPATH, "//div[@dir='auto' and normalize-space(.)='Cook']")
    EMERGENCY_PHONE_INPUT = (By.CSS_SELECTOR, "input[placeholder*='Emergency Phone' i]")
    ADD_BTN = (By.XPATH, "//div[@dir='auto' and normalize-space(.)='Add']")

    def open_home(self):
        self.open("")

    def is_loaded(self) -> bool:
        return self.wait_visible(self.BRAND_HEADER) is not None

    def wait_for_dashboard_text(self, expected_substring: str):
        self.wait.until(
            lambda d: expected_substring.lower() in (d.find_element(By.TAG_NAME, "body").text or "").lower()
        )
