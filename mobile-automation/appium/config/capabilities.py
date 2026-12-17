import os
import shutil
import subprocess
import urllib.request
from pathlib import Path

APPIUM_SERVER_URL = os.environ.get("APPIUM_SERVER_URL", "http://127.0.0.1:4723")
ANDROID_PLATFORM_VERSION = os.environ.get("ANDROID_PLATFORM_VERSION", "14")
ANDROID_DEVICE_NAME = os.environ.get("ANDROID_DEVICE_NAME", "Android Emulator")
ANDROID_APP_PACKAGE = os.environ.get("ANDROID_APP_PACKAGE", "com.pdd2.safenest")
ANDROID_APP_ACTIVITY = os.environ.get("ANDROID_APP_ACTIVITY", ".MainActivity")


def resolve_apk_path() -> str:
    env_apk = os.environ.get("ANDROID_APK_PATH", "").strip()
    if env_apk and os.path.exists(env_apk):
        return env_apk
    local_apk_dir = Path(__file__).resolve().parents[1] / "apk"
    if local_apk_dir.is_dir():
        apks = sorted(local_apk_dir.glob("*.apk"))
        if apks:
            return str(apks[0])
    return ""


def check_android_environment() -> dict:
    """Inspect real availability of Appium client, adb, connected device/emulator, APK, and Appium server."""
    reasons = []
    adb_bin = shutil.which("adb")
    devices = []
    if not adb_bin:
        reasons.append("Android SDK `adb` not installed on PATH")
    else:
        try:
            proc = subprocess.run([adb_bin, "devices"], capture_output=True, text=True, timeout=5)
            for line in proc.stdout.splitlines()[1:]:
                parts = line.strip().split()
                if len(parts) >= 2 and parts[1] == "device":
                    devices.append(parts[0])
            if not devices:
                reasons.append("No online Android emulator/device found via `adb devices`")
        except Exception as exc:
            reasons.append(f"Failed running `adb devices`: {exc}")

    apk_path = resolve_apk_path()
    if not apk_path:
        reasons.append("Android APK not found (set ANDROID_APK_PATH or place .apk in mobile-automation/appium/apk/)")

    appium_pkg_ok = False
    try:
        import appium  # noqa: F401
        appium_pkg_ok = True
    except ImportError:
        reasons.append("`Appium-Python-Client` Python package not installed")

    server_ok = False
    try:
        with urllib.request.urlopen(f"{APPIUM_SERVER_URL.rstrip('/')}/status", timeout=2) as resp:
            server_ok = resp.status == 200
    except Exception:
        reasons.append(f"Appium server unreachable at {APPIUM_SERVER_URL}")

    ready = bool(adb_bin and devices and apk_path and appium_pkg_ok and server_ok)
    return {
        "ready": ready,
        "adb_path": adb_bin or "",
        "devices": devices,
        "apk_path": apk_path,
        "appium_client_installed": appium_pkg_ok,
        "appium_server_reachable": server_ok,
        "reasons": reasons,
    }


def build_android_capabilities(apk_path: str, device_name: str = ANDROID_DEVICE_NAME) -> dict:
    return {
        "platformName": "Android",
        "appium:automationName": "UiAutomator2",
        "appium:deviceName": device_name,
        "appium:platformVersion": ANDROID_PLATFORM_VERSION,
        "appium:app": apk_path,
        "appium:appPackage": ANDROID_APP_PACKAGE,
        "appium:appActivity": ANDROID_APP_ACTIVITY,
        "appium:autoGrantPermissions": True,
        "appium:autoDismissAlerts": False,
        "appium:disableWindowAnimation": True,
        "appium:noReset": False,
        "appium:newCommandTimeout": 180,
        "appium:adbExecTimeout": 60000,
        "appium:androidInstallTimeout": 90000,
        "appium:uiautomator2ServerInstallTimeout": 90000,
    }
