#!/usr/bin/env bash
set -euo pipefail

APK="android/app/build/outputs/apk/debug/app-debug.apk"
RESULTS="android-test-results"
PACKAGE="id.kerjamudah.app"
mkdir -p "$RESULTS"

adb install -r "$APK"
adb logcat -c

COMPONENT="$(adb shell cmd package resolve-activity --brief "$PACKAGE" | tr -d '\r' | grep "^$PACKAGE/" | tail -n 1 || true)"
if [ -z "$COMPONENT" ]; then
  echo "Unable to resolve the launch activity for $PACKAGE."
  adb shell dumpsys package "$PACKAGE" > "$RESULTS/package.txt" || true
  exit 1
fi

echo "Launching $COMPONENT"
adb shell am start -W -n "$COMPONENT"
sleep 12

timeout 30s adb shell dumpsys activity activities > "$RESULTS/activity.txt" || true
timeout 15s adb shell pidof "$PACKAGE" > "$RESULTS/app-pid.txt" || true
timeout 30s adb logcat -d -t 5000 > "$RESULTS/logcat.txt" || true
timeout 20s adb exec-out screencap -p > "$RESULTS/emulator-screen.png" || true
timeout 20s adb shell dumpsys webviewupdate > "$RESULTS/webview.txt" || true
adb shell getprop ro.build.version.release > "$RESULTS/android-version.txt" || true

echo "=== App process ==="
cat "$RESULTS/app-pid.txt" || true
echo "=== Relevant Android crash and WebView logs ==="
grep -Ei "FATAL EXCEPTION|Fatal signal|Process: id\\.kerjamudah|chromium|AndroidRuntime|Capacitor|WebView" "$RESULTS/logcat.txt" | tail -n 250 || true

if grep -Fq "Error injecting safe area CSS" "$RESULTS/logcat.txt"; then
  echo "Capacitor safe-area injection reported a startup error."
  exit 1
fi

if [ ! -s "$RESULTS/app-pid.txt" ]; then
  echo "KerjaMudah process is not running after explicit activity launch."
  exit 1
fi

echo "KerjaMudah APK launched and its Android process remained active."
