# SafeNest Android Release APK

## Metadata
- **Target Output File:** `apk/SafeNest.apk`
- **App Name:** `SafeNest` (`slug: pdd2`)
- **Application ID / Package:** `com.pdd2.safenest`
- **App Version:** `1.0.0`
- **Build Type:** Self-contained Hermes Release APK (`assembleRelease`, universal ABIs when built without ABI restriction; debug keystore fallback in CI/local unless release keystore secrets are provided)
- **Last Documentation Update:** 2026-12-18
- **Backend API Configuration (`src/constants/api.js`):**
  - **Production APK:** Set `EXPO_PUBLIC_API_URL=https://<your-deployed-backend>/api` before running Gradle / EAS build.
  - **Android Emulator Local Dev:** Defaults automatically to `http://10.0.2.2:5001/api` (permitted for loopback hosts by `plugins/withLocalNetworkSecurity.js` while blocking external HTTP cleartext).

## Current Local Build Status
> **Notice:** `apk/SafeNest.apk` is **not** committed as a binary inside this repository yet because the local build host does not have Android SDK (`sdkmanager`, `adb`, build-tools) or JDK 17 configured locally (only JDK 26 without Android SDK), and EAS/Expo cloud credentials are not signed in locally.
>
> **CI Artifact Generation:** GitHub Actions (`.github/workflows/deploy-and-test.yml`, job `Build Android APK & Run Live Appium Emulator Suite`) prebuilds `./android` on `ubuntu-latest` with OpenJDK 17 + Android SDK, compiles `android/app/build/outputs/apk/release/app-release.apk`, and uploads `SafeNest.apk` directly under **Actions -> Workflow Run -> Artifacts**.

## Building Locally (Requires JDK 17 + Android SDK)
```bash
# 1. Set production backend URL (omit for Android Emulator loopback http://10.0.2.2:5001/api)
export EXPO_PUBLIC_API_URL="https://your-deployed-backend.onrender.com/api"

# 2. Generate native Android project & apply SafeNest network security config plugin
EXPO_NO_TELEMETRY=1 npx expo prebuild --platform android --no-install --clean

# 3. Build Release APK
chmod +x android/gradlew
(cd android && ./gradlew assembleRelease --no-daemon -Pandroid.enableMinifyInReleaseBuilds=false)

# 4. Copy into apk/SafeNest.apk
mkdir -p apk
cp android/app/build/outputs/apk/release/app-release.apk apk/SafeNest.apk
```

## Installing on Android Device or Emulator
```bash
# Verify attached emulator or USB-debugging device
adb devices

# Install APK cleanly
adb install -r apk/SafeNest.apk

# Launch SafeNest
adb shell am start -n com.pdd2.safenest/.MainActivity
```

## Building via Expo EAS Cloud (Alternative)
```bash
npx eas-cli login
npx eas-cli build --platform android --profile preview
```
