export PATH=$PATH:$HOME/.maestro/bin MAESTRO_CLI_NO_ANALYTICS=1; mkdir -p shots; A=xyz.stepskop.love
ID=$(xcrun simctl list devices available | grep -E 'iPhone .*Pro ' | head -1 | grep -oE '[0-9A-F-]{36}')
xcrun simctl list devices available | grep $ID; xcrun simctl list runtimes | tail -3
xcrun simctl boot $ID; xcrun simctl bootstatus $ID -b > /dev/null
xcrun simctl install $ID /tmp/Love.app
if [ -n "$SYNC" ]; then
  pnpm exec tsx try/server.ts > /tmp/server.log 2>&1 &
  for i in $(seq 60); do [ -f /tmp/server-url ] && break; sleep 2; done; cat /tmp/server-url || cat /tmp/server.log
  maestro --device $ID test -e URL=$(cat /tmp/server-url) try/connect.yaml > /tmp/out.txt 2>&1 && echo CONNECTED || { echo "NOT CONNECTED"; tail -25 /tmp/out.txt; xcrun simctl io $ID screenshot shots/connect.png; }
  FLOWS="try/3-incomes.yaml try/7-scroll.yaml try/9-stop.yaml try/8-diagonal.yaml"
else
D=$(xcrun simctl get_app_container $ID $A data); mkdir -p "$D/Documents/SQLite"
pnpm exec tsx try/seed.ts "$D/Documents/SQLite/love.db"
  FLOWS=$(ls try/[0-9]*.yaml | sort -t/ -k2 -r)
fi
if [ -n "$FINGERS" ]; then
  mkdir -p /tmp/wda; curl -fsSL -o /tmp/wda.zip https://github.com/appium/WebDriverAgent/releases/latest/download/WebDriverAgentRunner-Build-Sim-arm64.zip && unzip -q /tmp/wda.zip -d /tmp/wda
  xcrun simctl install $ID "$(find /tmp/wda -name '*Runner*.app' -maxdepth 3 | head -1)"; xcrun simctl launch $ID com.facebook.WebDriverAgentRunner.xctrunner
  for i in $(seq 60); do curl -s http://127.0.0.1:8100/status > /dev/null && break; sleep 2; done
  xcrun simctl spawn $ID log stream --style compact --predicate 'process == "Love" AND eventMessage CONTAINS "TRY"' > /tmp/love.log 2>&1 &
  pnpm exec tsx try/fingers.ts; echo LOVELOG; sed -E 's/^[0-9-]+ //; s/ (Df|E|I) +Love.*TRY/ /' /tmp/love.log | gzip | base64 | fold -w 1000; echo LOVELOGEND; exit 0
fi
xcrun simctl spawn $ID log stream --style compact --predicate 'process == "Love"' > /tmp/love.log 2>&1 &
( while sleep 1; do P=$(pgrep -x Love | head -1); [ -n "$P" ] && echo "$(date +%T) $(ps -o %cpu=,rss= -p $P)"; done ) > /tmp/cpu.log &
for f in $FLOWS; do
  n=$(basename $f .yaml); S=$(($(wc -l < /tmp/love.log)+1)); C=$(($(wc -l < /tmp/cpu.log)+1)); T=$(date +%s)
  echo "=== $n"
  if maestro --device $ID test $f > /tmp/out.txt 2>&1; then echo "PASSED $n"; else
    echo "FAILED $n"; grep -vE 'COMPLETED|^\s*$' /tmp/out.txt | tail -25; xcrun simctl io $ID screenshot shots/$n.png > /dev/null
    P=$(pgrep -x Love | head -1); [ -n "$P" ] && sample $P 2 -file /tmp/sample.txt > /dev/null 2>&1 && grep -A45 "com.apple.main-thread" /tmp/sample.txt | cut -c1-170 | head -45 || echo "  Love is not running"
    # Does it still answer?
    printf 'appId: %s\n---\n- tapOn: "Taxes"\n- extendedWaitUntil: { visible: "Change how.*", timeout: 4000 }\n' $A > /tmp/t.yaml
    maestro --device $ID test /tmp/t.yaml > /tmp/t.txt 2>&1 && echo "  still answers" || { echo "  NO ANSWER"; grep -vE 'COMPLETED|^\s*$' /tmp/t.txt | tail -5; }
    xcrun simctl io $ID screenshot shots/$n-after.png > /dev/null
  fi
  tail -n +$S /tmp/love.log | grep -iE "attempt to|present|dismiss|error|exception" | grep -viE "nw_|boringssl|CFNetwork|backboard|accessib" | cut -c1-260 | sort -k5 | uniq -f4 -c | head -12
  echo "  $(( $(date +%s) - T )) s, cpu over 90%: $(tail -n +$C /tmp/cpu.log | awk '$2>90' | wc -l) of $(tail -n +$C /tmp/cpu.log | wc -l) s, most memory $(tail -n +$C /tmp/cpu.log | awk '{print $3}' | sort -n | tail -1)"
done
for c in ~/Library/Logs/DiagnosticReports/Love*; do [ -f "$c" ] && { echo "CRASH $c"; grep -oE '"(type|signal|reason|termination)" ?:[^,]*' "$c" | head; }; done
true
