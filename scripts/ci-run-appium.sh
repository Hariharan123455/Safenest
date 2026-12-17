#!/usr/bin/env bash
set -euo pipefail

mkdir -p "Test Results/JSON" "Test Results/Logs" "Test Results/Screenshots"

export PORT="${PORT:-5001}"
export DB_FILE="${DB_FILE:-/tmp/ci-appium-db.json}"
export APPIUM_SERVER_URL="${APPIUM_SERVER_URL:-http://127.0.0.1:4723}"
export ALLOW_APPIUM_BLOCKED="false"
export ANDROID_APK_PATH="${ANDROID_APK_PATH:-$(pwd)/mobile-automation/appium/apk/safenest-ci.apk}"

cp db.json "$DB_FILE"

BACKEND_PID=""
APPIUM_PID=""

cleanup() {
  local exit_code=$?
  set +e
  if command -v adb >/dev/null 2>&1; then
    adb logcat -d -t 500 > "Test Results/Logs/android-logcat.txt" 2>&1
  fi
  if [ -n "$APPIUM_PID" ]; then
    kill "$APPIUM_PID" 2>/dev/null
    wait "$APPIUM_PID" 2>/dev/null
  fi
  if [ -n "$BACKEND_PID" ]; then
    kill "$BACKEND_PID" 2>/dev/null
    wait "$BACKEND_PID" 2>/dev/null
  fi
  if [ "$exit_code" -ne 0 ]; then
    echo "=== Appium run exited with code $exit_code ==="
    if [ -f "Test Results/Logs/backend-appium.log" ]; then
      echo "--- backend-appium.log ---"
      tail -n 60 "Test Results/Logs/backend-appium.log"
    fi
    if [ -f "Test Results/Logs/appium-server.log" ]; then
      echo "--- appium-server.log ---"
      tail -n 80 "Test Results/Logs/appium-server.log"
    fi
  fi
  exit "$exit_code"
}
trap cleanup EXIT

echo "Checking attached Android emulator via adb..."
adb devices
adb emu geo fix 77.2090 28.6139 || true

echo "Starting local SafeNest backend on port $PORT..."
node server.js > "Test Results/Logs/backend-appium.log" 2>&1 &
BACKEND_PID=$!

BACKEND_READY=0
for i in $(seq 1 25); do
  if ! kill -0 "$BACKEND_PID" 2>/dev/null; then
    cat "Test Results/Logs/backend-appium.log"
    exit 1
  fi
  if curl -sf "http://127.0.0.1:${PORT}/api/health" >/dev/null; then
    BACKEND_READY=1
    echo "Backend ready on attempt $i"
    break
  fi
  sleep 1
done
test "$BACKEND_READY" -eq 1

echo "Starting Appium 2 server..."
appium --address 127.0.0.1 --port 4723 --log-timestamp > "Test Results/Logs/appium-server.log" 2>&1 &
APPIUM_PID=$!

APPIUM_READY=0
for i in $(seq 1 30); do
  if ! kill -0 "$APPIUM_PID" 2>/dev/null; then
    cat "Test Results/Logs/appium-server.log"
    exit 1
  fi
  if curl -sf "${APPIUM_SERVER_URL}/status" >/dev/null; then
    APPIUM_READY=1
    echo "Appium server ready on attempt $i"
    break
  fi
  sleep 1
done
test "$APPIUM_READY" -eq 1

echo "Running Android Appium Suite against $ANDROID_APK_PATH..."
python mobile-automation/appium/tests/run_appium_suite.py
