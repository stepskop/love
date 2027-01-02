export PATH=$PATH:$HOME/.maestro/bin MAESTRO_CLI_NO_ANALYTICS=1; mkdir -p shots; A=xyz.stepskop.love
show() { adb exec-out screencap -p > shots/$1.png; }
m() { maestro test "$@" || { echo "FAILED $*"; show failed-$(date +%s); }; }
go() { adb shell monkey -p $A 1 > /dev/null 2>&1; }
adb install apps/app/android/app/build/outputs/apk/release/app-release.apk
adb shell locksettings set-pin 1111
m try/a.yaml; m try/pin.yaml; m try/form.yaml
adb shell input keyevent KEYCODE_APP_SWITCH; sleep 2; show 05-recents; adb shell input keyevent KEYCODE_APP_SWITCH; sleep 1
adb shell am start -a android.settings.SETTINGS > /dev/null; sleep 3; adb shell input keyevent KEYCODE_APP_SWITCH; sleep 2; adb shell input swipe 300 1000 900 1000 300; sleep 2; show 05-recents-other
adb shell input keyevent KEYCODE_HOME; sleep 2; go; sleep 3; show 05-returned
adb shell input keyevent KEYCODE_HOME; sleep 66; go; for i in 0 1 2 3 4 5 6 7; do show 06-back$i; done; sleep 2; show 06-back
m -e NAME=07 try/unlock.yaml
adb shell input keyevent KEYCODE_BACK; sleep 1; adb shell am force-stop $A; go; sleep 5; show 07-start-pin
# The phone's own lock: the setup again, this time without a PIN for Love.
adb shell am force-stop $A; m try/a.yaml
printf 'appId: %s\n---\n- tapOn: "Turn on the lock"\n- extendedWaitUntil: { visible: "Incomes", timeout: 20000 }\n' $A > /tmp/t.yaml; m /tmp/t.yaml
adb shell am force-stop $A; go; sleep 5; show 08-asks; adb shell input text 1111; adb shell input keyevent 66; sleep 4; show 09-opened
adb shell am force-stop $A; go; sleep 5; adb shell input keyevent KEYCODE_BACK; sleep 1; adb shell input keyevent KEYCODE_BACK; sleep 2; show 10-cancelled
adb logcat -d | grep -i -E "FATAL|ReactNativeJS|AndroidRuntime" | tail -30
for f in $(find . -path ./node_modules -prune -o -path '*shots/*.png' -print); do n=$(basename $f .png); convert $f -resize x1200 -quality 75 /tmp/$n.jpg; echo "IMAGE-$n-START"; base64 -w 1000 /tmp/$n.jpg; echo "IMAGE-$n-END"; done
