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
timeout 30s adb shell am start -W -n "$COMPONENT"
sleep 12

# Capture app state before exercising Back so emulator/system UI failures are diagnosable.
timeout 20s adb shell dumpsys activity activities > "$RESULTS/activity-before-back.txt" || true
timeout 15s adb shell pidof "$PACKAGE" > "$RESULTS/app-pid-before-back.txt" || true
timeout 30s adb logcat -d -t 5000 > "$RESULTS/logcat-before-back.txt" || true
timeout 20s adb exec-out screencap -p > "$RESULTS/screen-before-back.png" || true
if [ ! -s "$RESULTS/app-pid-before-back.txt" ]; then
  echo "KerjaMudah process exited before Android Back was tested."
  grep -Ei "FATAL EXCEPTION|Fatal signal|Process: id\\.kerjamudah|chromium|AndroidRuntime|Capacitor|WebView" "$RESULTS/logcat-before-back.txt" | tail -n 250 || true
  exit 1
fi

# Verify the native Android Back button shows a cancelable exit dialog on the root page (login when signed out).
# Hosted emulators can briefly stall Pixel Launcher; dismiss only that system overlay
# using its visible Wait button, then retry Back. Never treat the overlay as app success.
DUMP_PATH="/sdcard/kerjamudah-window.xml"
FOUND_EXIT_DIALOG=0
for attempt in 1 2 3 4; do
  timeout 15s adb shell input keyevent 4
  sleep 2
  if ! timeout 20s adb shell uiautomator dump "$DUMP_PATH" > "$RESULTS/uiautomator-dump-$attempt.log" 2>&1; then
    echo "Unable to capture Android UI hierarchy on Back attempt $attempt."
    continue
  fi
  if ! timeout 15s adb shell cat "$DUMP_PATH" > "$RESULTS/back-dialog.xml" 2>/dev/null || [ ! -s "$RESULTS/back-dialog.xml" ]; then
    timeout 15s adb pull "$DUMP_PATH" "$RESULTS/back-dialog.xml" >/dev/null 2>&1 || true
  fi
  if grep -q "Ingin keluar dari KerjaMudah" "$RESULTS/back-dialog.xml"; then
    FOUND_EXIT_DIALOG=1
    break
  fi
  if grep -qi "isn't responding" "$RESULTS/back-dialog.xml" && grep -qi "Pixel Launcher" "$RESULTS/back-dialog.xml"; then
    echo "Pixel Launcher is stalled; dismissing its system overlay with Wait before retrying app Back."
    WAIT_POINT="$(python3 - "$RESULTS/back-dialog.xml" <<'PY'
import re,sys,xml.etree.ElementTree as ET
try:
    root=ET.parse(sys.argv[1]).getroot()
    for node in root.iter("node"):
        if node.attrib.get("text","").strip().lower()=="wait":
            m=re.fullmatch(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]",node.attrib.get("bounds",""))
            if m:
                x1,y1,x2,y2=map(int,m.groups())
                print(f"{(x1+x2)//2} {(y1+y2)//2}")
                break
except Exception:
    pass
PY
)"
    if [ -n "$WAIT_POINT" ]; then
      echo "Dismissing the stalled emulator-only Pixel Launcher process so the app Back handler can be tested."
      timeout 10s adb shell am force-stop com.google.android.apps.nexuslauncher || true
      sleep 3
    else
      echo "Pixel Launcher Wait button could not be located; preserving diagnostics."
      break
    fi
  else
    echo "Back attempt $attempt did not expose the app exit dialog; retrying after a short settle."
    sleep 2
  fi
done
if [ "$FOUND_EXIT_DIALOG" -ne 1 ]; then
  echo "Android Back did not show the KerjaMudah exit confirmation on the root page."
  timeout 20s adb shell dumpsys activity activities > "$RESULTS/activity-after-back-failure.txt" || true
  timeout 15s adb shell pidof "$PACKAGE" > "$RESULTS/app-pid-after-back-failure.txt" || true
  timeout 30s adb logcat -d -t 8000 > "$RESULTS/logcat-after-back-failure.txt" || true
  timeout 20s adb exec-out screencap -p > "$RESULTS/screen-after-back-failure.png" || true
  echo "=== Captured UI hierarchy ==="
  head -c 12000 "$RESULTS/back-dialog.xml" || true
  echo
  echo "=== App process before/after Back ==="
  cat "$RESULTS/app-pid-before-back.txt" "$RESULTS/app-pid-after-back-failure.txt" || true
  echo "=== Relevant Android crash, ANR and WebView logs ==="
  grep -Ei "FATAL EXCEPTION|Fatal signal|ANR in|Process: id\\.kerjamudah|chromium|AndroidRuntime|Capacitor|WebView|not responding" "$RESULTS/logcat-before-back.txt" "$RESULTS/logcat-after-back-failure.txt" | tail -n 300 || true
  exit 1
fi

timeout 15s adb shell input keyevent 4
sleep 1
if [ -z "$(timeout 10s adb shell pidof "$PACKAGE" | tr -d '\r')" ]; then
  echo "KerjaMudah exited after the exit confirmation was cancelled."
  exit 1
fi
echo "Android Back exit confirmation appeared and cancellation kept the app open."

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
