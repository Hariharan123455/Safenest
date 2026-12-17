from appium.webdriver.common.appiumby import AppiumBy
from pages.android_base_page import AndroidBasePage


class AndroidDashboardPage(AndroidBasePage):
    """Android UiAutomator2 locators across Home, Bookings, Map, Settings, Wallet, and NestAI."""

    BRAND_HEADER = (AppiumBy.XPATH, "//android.widget.TextView[contains(@text,'SAFENEST')]")
    BACKEND_CONNECTED = (
        AppiumBy.XPATH,
        "//android.widget.TextView[contains(@text,'Live SafeNest API Backend Connected')]",
    )
    CUSTOMER_PORTAL_BANNER = (AppiumBy.XPATH, "//android.widget.TextView[contains(@text,'CUSTOMER PORTAL')]")
    WORKER_PORTAL_BANNER = (AppiumBy.XPATH, "//android.widget.TextView[contains(@text,'WORKER PORTAL')]")
    ADMIN_PORTAL_BANNER = (AppiumBy.XPATH, "//android.widget.TextView[contains(@text,'ADMIN / DISPATCH PORTAL')]")
    CUSTOMER_EMAIL_TEXT = (AppiumBy.XPATH, "//android.widget.TextView[contains(@text,'customer@test.com')]")
    HEADER_WALLET_CHIP = (AppiumBy.XPATH, "(//android.widget.TextView[starts-with(@text,'₹')])[1]")
    HEADER_NESTAI_BTN = (
        AppiumBy.XPATH,
        "(//android.widget.TextView[starts-with(@text,'₹')])[1]/../following-sibling::android.view.ViewGroup[@clickable='true'][1]",
    )

    SOS_TITLE = (AppiumBy.XPATH, "//android.widget.TextView[contains(@text,'EMERGENCY SAFETY RADAR')]")
    SOS_BUTTON = (AppiumBy.XPATH, "//android.widget.TextView[@text='SOS']")
    SEARCH_INPUT = (AppiumBy.XPATH, "(//android.widget.EditText)[1]")
    SEARCH_CLEAR_BTN = (
        AppiumBy.XPATH,
        "(//android.widget.EditText)[1]/following-sibling::android.view.ViewGroup[@clickable='true']",
    )
    VERIFIED_PROS_HEADER = (
        AppiumBy.XPATH,
        "//android.widget.TextView[contains(@text,'Verified Professionals (')]",
    )

    CAT_ALL = (AppiumBy.XPATH, "//android.widget.TextView[@text='All']")
    CAT_COOK = (AppiumBy.XPATH, "//android.widget.TextView[@text='Cook']")
    CAT_CLEANER = (AppiumBy.XPATH, "//android.widget.TextView[@text='Cleaner']")
    CAT_BABYSITTER = (AppiumBy.XPATH, "//android.widget.TextView[@text='Babysitter']")
    CAT_DRIVER = (AppiumBy.XPATH, "//android.widget.TextView[@text='Driver']")

    PRIYA_CARD_NAME = (AppiumBy.XPATH, "//android.widget.TextView[contains(@text,'Priya Sharma')]")
    PROFILE_BTN_FIRST = (AppiumBy.XPATH, "(//android.widget.TextView[@text='Profile'])[1]")
    BOOK_SERVICE_BTN_FIRST = (AppiumBy.XPATH, "(//android.widget.TextView[@text='Book Service'])[1]")

    # Profile detail & Booking modals
    PRO_PROFILE_TITLE = (AppiumBy.XPATH, "//android.widget.TextView[@text='Verified Pro Profile']")
    MODAL_CLOSE_X = (
        AppiumBy.XPATH,
        "//android.widget.TextView[@text='Verified Pro Profile' or @text='Book Verified Pro' or @text='Worker Profile & KYC']/following-sibling::*[@clickable='true'][1]",
    )
    BOOK_MODAL_TITLE = (AppiumBy.XPATH, "//android.widget.TextView[@text='Book Verified Pro']")
    BOOK_LOCATION_INPUT = (
        AppiumBy.XPATH,
        "//android.widget.EditText[contains(@hint,'service address') or contains(@text,'Residence') or contains(@text,'Downtown')]",
    )
    BOOK_TOMORROW_CHIP = (AppiumBy.XPATH, "//android.widget.TextView[@text='Tomorrow']")
    BOOK_TODAY_CHIP = (AppiumBy.XPATH, "//android.widget.TextView[@text='Today']")
    BOOK_HOURS_VALUE = (AppiumBy.XPATH, "//android.widget.TextView[contains(@text,'hours')]")
    BOOK_HOUR_MINUS = (
        AppiumBy.XPATH,
        "//android.widget.TextView[contains(@text,'hours')]/preceding-sibling::android.view.ViewGroup[@clickable='true'][1]",
    )
    BOOK_HOUR_PLUS = (
        AppiumBy.XPATH,
        "//android.widget.TextView[contains(@text,'hours')]/following-sibling::android.view.ViewGroup[@clickable='true'][1]",
    )
    BOOK_PRICE_TOTAL = (
        AppiumBy.XPATH,
        "//android.widget.TextView[@text='Estimated Total']/following-sibling::android.widget.TextView[1]",
    )
    CONFIRM_BOOK_BTN = (AppiumBy.XPATH, "//android.widget.TextView[@text='Confirm & Book Helper']")

    # Bottom tabs
    SWITCH_ROLE_BTN = (AppiumBy.XPATH, "//android.widget.TextView[@text='Switch']")
    TAB_HOME = (AppiumBy.XPATH, "//android.widget.TextView[@text='Home']")
    TAB_BOOKINGS = (AppiumBy.XPATH, "//android.widget.TextView[@text='Bookings' or @text='Jobs']")
    TAB_MAP = (AppiumBy.XPATH, "//android.widget.TextView[@text='Live Map']")
    TAB_SETTINGS = (AppiumBy.XPATH, "//android.widget.TextView[@text='Settings']")

    # Bookings tab
    FILTER_ALL = (AppiumBy.XPATH, "//android.widget.TextView[@text='All']")
    FILTER_ACTIVE = (AppiumBy.XPATH, "//android.widget.TextView[@text='Active']")
    FILTER_COMPLETED = (AppiumBy.XPATH, "//android.widget.TextView[@text='Completed']")
    ARRIVAL_OTP_LABEL = (AppiumBy.XPATH, "//android.widget.TextView[contains(@text,'ARRIVAL OTP (OTP 1)')]")
    CANCEL_BOOKING_BTN = (AppiumBy.XPATH, "(//android.widget.TextView[@text='Cancel'])[1]")
    DETAILS_CHAT_BTN = (AppiumBy.XPATH, "(//android.widget.TextView[@text='Details & Chat'])[1]")

    # Live Map tab
    MAP_RADAR_ACTIVE = (AppiumBy.XPATH, "//android.widget.TextView[@text='MapTiler Safety Radar Active']")
    MAP_GPS_COORDS = (AppiumBy.XPATH, "//android.widget.TextView[starts-with(@text,'GPS: ')]")
    SAFEWALK_ACTIVE_BTN = (AppiumBy.XPATH, "//android.widget.TextView[@text='SafeWalk Active']")
    TRIGGER_SIREN_BTN = (AppiumBy.XPATH, "//android.widget.TextView[@text='Trigger Siren']")

    # Settings tab
    DEFAULT_SOS_CONTACT = (AppiumBy.XPATH, "//android.widget.TextView[@text='+191191191']")
    EMERGENCY_PHONE_INPUT = (
        AppiumBy.XPATH,
        "//android.widget.EditText[contains(@hint,'Emergency Phone') or contains(@text,'Emergency Phone')]",
    )
    ADD_CONTACT_BTN = (AppiumBy.XPATH, "//android.widget.TextView[@text='Add']")
    OPEN_FULL_WALLET_BTN = (AppiumBy.XPATH, "//android.widget.TextView[contains(@text,'Full Wallet, Razorpay')]")
    GPS_SWITCH = (
        AppiumBy.XPATH,
        "//android.widget.TextView[@text='High Accuracy MapTiler GPS']/../following-sibling::android.widget.Switch[1]",
    )
    BIOMETRIC_SWITCH = (
        AppiumBy.XPATH,
        "//android.widget.TextView[@text='Biometric Arrival Lock']/../following-sibling::android.widget.Switch[1]",
    )
    SIGN_OUT_BTN = (AppiumBy.XPATH, "//android.widget.TextView[@text='Sign Out of SafeNest']")

    # Worker Portal
    WORKER_LIVE_DUTY = (AppiumBy.XPATH, "//android.widget.TextView[starts-with(@text,'Live Duty:')]")
    WORKER_AVAILABILITY_SWITCH = (
        AppiumBy.XPATH,
        "//android.widget.TextView[@text='Online Availability']/../following-sibling::android.widget.Switch[1]",
    )
    WORKER_EDIT_KYC_BTN = (AppiumBy.XPATH, "//android.widget.TextView[@text='Edit Worker Profile & KYC Docs']")
    SAVE_WORKER_PROFILE_BTN = (AppiumBy.XPATH, "//android.widget.TextView[@text='Save Worker Profile']")

    # Admin Portal
    ADMIN_DISPATCH_TITLE = (AppiumBy.XPATH, "//android.widget.TextView[@text='Emergency Dispatch Monitor']")
    ADMIN_KYC_QUEUE_HEADER = (AppiumBy.XPATH, "//android.widget.TextView[contains(@text,'Pending Worker KYC Reviews')]")
    ADMIN_INCIDENTS_HEADER = (AppiumBy.XPATH, "//android.widget.TextView[contains(@text,'Open Safety Incidents')]")

    # Full Wallet screen (/wallet)
    WALLET_TITLE = (AppiumBy.XPATH, "//android.widget.TextView[@text='Secure Payment Wallet']")
    WALLET_PCI_BADGE = (AppiumBy.XPATH, "//android.widget.TextView[@text='PCI-DSS Secure Payments']")
    WALLET_QUICK_500 = (AppiumBy.XPATH, "//android.widget.TextView[@text='+₹500']")
    WALLET_TOPUP_INPUT = (AppiumBy.XPATH, "(//android.widget.EditText)[1]")
    WALLET_WITHDRAW_INPUT = (AppiumBy.XPATH, "(//android.widget.EditText)[2]")
    WALLET_ADD_BTN = (AppiumBy.XPATH, "//android.widget.TextView[@text='Add']")
    WALLET_WITHDRAW_BTN = (AppiumBy.XPATH, "//android.widget.TextView[@text='Withdraw']")
    WALLET_BACK_BTN = (AppiumBy.XPATH, "(//android.view.ViewGroup[@clickable='true'])[1]")

    # NestAI screen (/ai-assistant)
    NESTAI_HEADER = (AppiumBy.XPATH, "//android.widget.TextView[@text='AI Nest Hub']")
    NESTAI_ASSISTANT_TITLE = (AppiumBy.XPATH, "//android.widget.TextView[@text='NestAI Safety Assistant']")
    NESTAI_SCORE_VAL = (AppiumBy.XPATH, "//android.widget.TextView[@text='Platform Safety Rating']/preceding-sibling::android.widget.TextView[1]")
    NESTAI_KYC_SWITCH = (
        AppiumBy.XPATH,
        "//android.widget.TextView[contains(@text,'Aadhaar & PAN Vetting')]/../following-sibling::android.widget.Switch[1]",
    )
    NESTAI_CHAT_INPUT = (AppiumBy.XPATH, "//android.widget.EditText")
    NESTAI_SEND_BTN = (AppiumBy.XPATH, "//android.widget.EditText/following-sibling::android.view.ViewGroup[@clickable='true'][1]")
