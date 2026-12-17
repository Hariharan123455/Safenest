from appium.webdriver.common.appiumby import AppiumBy
from pages.android_base_page import AndroidBasePage


class AndroidDashboardPage(AndroidBasePage):
    BRAND_HEADER = (AppiumBy.XPATH, "//android.widget.TextView[@text='SAFENEST']")
    CUSTOMER_PORTAL_BANNER = (AppiumBy.XPATH, "//android.widget.TextView[contains(@text,'CUSTOMER PORTAL')]")
    WORKER_PORTAL_BANNER = (AppiumBy.XPATH, "//android.widget.TextView[contains(@text,'WORKER PORTAL')]")
    ADMIN_PORTAL_BANNER = (AppiumBy.XPATH, "//android.widget.TextView[contains(@text,'ADMIN / DISPATCH PORTAL')]")
    SOS_BUTTON = (AppiumBy.XPATH, "//android.widget.TextView[@text='SOS']")
    SEARCH_INPUT = (AppiumBy.XPATH, "//android.widget.EditText[contains(@hint,'Search cooks')]")
    TAB_HOME = (AppiumBy.XPATH, "//android.widget.TextView[@text='Home']")
    TAB_BOOKINGS = (AppiumBy.XPATH, "//android.widget.TextView[@text='Bookings' or @text='Jobs']")
    TAB_MAP = (AppiumBy.XPATH, "//android.widget.TextView[@text='Live Map']")
    TAB_SETTINGS = (AppiumBy.XPATH, "//android.widget.TextView[@text='Settings']")
    SWITCH_ROLE_BTN = (AppiumBy.XPATH, "//android.widget.TextView[@text='Switch']")
