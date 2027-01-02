export PATH=$PATH:$HOME/.maestro/bin MAESTRO_CLI_NO_ANALYTICS=1; mkdir -p shots; A=xyz.stepskop.love
show() { adb exec-out screencap -p > shots/$1.png; }
m() { maestro test "$@" || { echo "FAILED $*"; show failed-$(date +%s); }; }
go() { adb shell monkey -p $A 1 > /dev/null 2>&1; }
adb install apps/app/android/app/build/outputs/apk/release/app-release.apk
adb shell locksettings set-pin 1111
m try/a.yaml; m try/pin.yaml; m try/form.yaml
adb shell input keyevent KEYCODE_APP_SWITCH; sleep 2; show 05-recents
adb shell input keyevent KEYCODE_HOME; sleep 66; go; sleep 0.4; show 06-back0; sleep 2; show 06-back
m -e NAME=07 try/unlock.yaml
# The phone's own lock: the setup again, this time without a PIN for Love.
adb shell am force-stop $A; m try/a.yaml
printf 'appId: %s\n---\n- tapOn: "Turn on the lock"\n- extendedWaitUntil: { visible: "Incomes", timeout: 20000 }\n' $A > /tmp/t.yaml; m /tmp/t.yaml
adb shell am force-stop $A; go; sleep 5; show 08-asks; adb shell input text 1111; adb shell input keyevent 66; sleep 4; show 09-opened
adb shell am force-stop $A; go; sleep 5; adb shell input keyevent KEYCODE_BACK; sleep 1; adb shell input keyevent KEYCODE_BACK; sleep 2; show 10-cancelled
adb logcat -d | grep -i -E "FATAL|ReactNativeJS|AndroidRuntime" | tail -30
for f in $(find . -path ./node_modules -prune -o -path '*shots/*.png' -print); do n=$(basename $f .png); convert $f -resize x1200 -quality 75 /tmp/$n.jpg; echo "IMAGE-$n-START"; base64 -w 1000 /tmp/$n.jpg; echo "IMAGE-$n-END"; done
