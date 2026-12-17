# SafeNest Android Appium Automation Suite

Dedicated mobile UI automation suite for the SafeNest Expo / React Native Android app (`package: com.safenest.app` / `pdd2` Expo slug).

## Structure

- `config/capabilities.py` — Android UiAutomator2 capability configuration & environment detection (`adb`, emulator/device, APK path, Appium server URL).
- `data/test_cases.py` — 130 Android test cases mapped directly to SafeNest screens (`login.js`, `index.js`, `booking-detail.js`, `wallet.js`, `ai-assistant.js`, `MapTilerView.js`).
- `pages/` — Android Page Object classes using UiAutomator2 / accessibility selectors.
- `tests/run_appium_suite.py` — Executes real Appium tests when an Android emulator/device, APK, and Appium 2 server are available; otherwise marks cases `Blocked` with explicit environment diagnostics (never fabricated as `Passed`).

## Prerequisites for Live Execution

1. Android SDK (`adb`, `emulator`) and a running Android AVD or USB device (`adb devices`).
2. Built SafeNest Android APK passed via `ANDROID_APK_PATH=/path/to/safenest.apk` (or placed under `mobile-automation/appium/apk/`).
3. Appium 2 server with `uiautomator2` driver running (`npx appium --port 4723`).
4. Python dependencies: `pip install -r mobile-automation/appium/requirements.txt`.

## Running

```bash
python -m mobile_automation_runner # or:
python mobile-automation/appium/tests/run_appium_suite.py
```
