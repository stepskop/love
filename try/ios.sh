export PATH=$PATH:$HOME/.maestro/bin MAESTRO_CLI_NO_ANALYTICS=1; mkdir -p shots; A=xyz.stepskop.love
ID=$(xcrun simctl list devices available | grep -E 'iPhone .*Pro ' | head -1 | grep -oE '[0-9A-F-]{36}')
xcrun simctl list devices available | grep $ID; xcrun simctl list runtimes | tail -3
xcrun simctl boot $ID; xcrun simctl bootstatus $ID -b > /dev/null
xcrun simctl install $ID /tmp/Love.app
D=$(xcrun simctl get_app_container $ID $A data); mkdir -p "$D/Documents/SQLite"
pnpm exec tsx try/seed.ts "$D/Documents/SQLite/love.db"
xcrun simctl spawn $ID log stream --style compact --predicate 'process == "Love"' > /tmp/love.log 2>&1 &
for f in try/[0-9]*.yaml; do
  n=$(basename $f .yaml); S=$(wc -l < /tmp/love.log)
  echo "=== $n"
  if maestro --device $ID test $f > /tmp/out.txt 2>&1; then echo "PASSED $n"; else
    echo "FAILED $n"; grep -vE 'COMPLETED|^\s*$' /tmp/out.txt | tail -25; xcrun simctl io $ID screenshot shots/$n.png > /dev/null
    # Does it still answer?
    printf 'appId: %s\n---\n- tapOn: "Taxes"\n- extendedWaitUntil: { visible: "Change how.*", timeout: 4000 }\n' $A > /tmp/t.yaml
    maestro --device $ID test /tmp/t.yaml > /tmp/t.txt 2>&1 && echo "  still answers" || { echo "  NO ANSWER"; grep -vE 'COMPLETED|^\s*$' /tmp/t.txt | tail -5; }
    xcrun simctl io $ID screenshot shots/$n-after.png > /dev/null
  fi
  tail -n +$S /tmp/love.log | grep -iE "attempt to|present|dismiss|error|exception" | grep -viE "nw_|boringssl|CFNetwork|backboard|accessib" | cut -c1-260 | sort -k5 | uniq -f4 -c | head -12
done
true
