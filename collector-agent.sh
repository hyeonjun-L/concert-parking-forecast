#!/bin/bash
# 실시간 수집기(collect-realtime.mjs)를 Mac 로그인 때 저절로 켜고, 꺼지면 1분 안에 다시 켜요(launchd LaunchAgent).
#
# 준비(한 번): 키를 web/.dev.vars에 한 줄로 둬요. 이 파일은 git에서 빠져 있어요. 키는 화면에 보이지 않아요.
#   read -rs "K?실시간 주차현황 키를 붙여 넣고 Enter: "; echo; printf 'KEY_REALTIME=%s\n' "$K" > web/.dev.vars; chmod 600 web/.dev.vars; unset K
#   node --env-file=web/.dev.vars collect-realtime.mjs --once      # 한 번 받아 보기: 숫자가 나오면 키가 맞아요
#
# 쓰는 법(저장소 폴더에서):
#   ./collector-agent.sh install     손으로 켠 수집기를 끄고 launchd로 다시 켜요(node 버전을 바꾼 뒤에도 다시 해요)
#   ./collector-agent.sh status      launchd 상태와 parking.csv 마지막 두 줄
#   ./collector-agent.sh uninstall   launchd에서 내려요(수집이 멈춰요). 연말 묶음 채점이 끝난 2027-01-04 05:00 뒤에 써요
#
# 참고: 로그인해야 시작돼요(재부팅 뒤 로그인 화면에 머물면 아직 안 돌아요). 잠자기는 caffeinate로 막아요.
set -euo pipefail
LABEL=kr.isohex.parking-collector
REPO="$(cd "$(dirname "$0")" && pwd)"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
DOMAIN="gui/$(id -u)"

case "${1:-}" in
  install)
    if ! grep -q '^KEY_REALTIME=' "$REPO/web/.dev.vars" 2>/dev/null; then
      echo "web/.dev.vars에 KEY_REALTIME이 없어요. 이 파일 머리말의 '준비'를 먼저 해 주세요."; exit 1
    fi
    NODE="$(command -v node || true)"
    if [ -z "$NODE" ]; then echo "node를 찾지 못했어요."; exit 1; fi
    # 손으로 켠 수집기가 있으면 꺼요(같은 파일에 둘이 쓰지 않게)
    if [ -f "$REPO/realtime/collector.pid" ]; then
      kill "$(cat "$REPO/realtime/collector.pid")" 2>/dev/null || true
      sleep 2
    fi
    launchctl bootout "$DOMAIN/$LABEL" 2>/dev/null || true
    mkdir -p "$HOME/Library/LaunchAgents"
    cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>WorkingDirectory</key><string>$REPO</string>
  <key>ProgramArguments</key>
  <array>
    <string>/usr/bin/caffeinate</string>
    <string>-i</string>
    <string>$NODE</string>
    <string>--env-file=web/.dev.vars</string>
    <string>collect-realtime.mjs</string>
  </array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>60</integer>
  <key>StandardOutPath</key><string>$REPO/realtime-collect.log</string>
  <key>StandardErrorPath</key><string>$REPO/realtime-collect.log</string>
</dict>
</plist>
EOF
    plutil -lint "$PLIST" >/dev/null
    launchctl bootstrap "$DOMAIN" "$PLIST"
    echo "launchd로 켰어요. 30초 뒤 마지막 두 줄을 보여 드려요."
    sleep 30
    tail -n 2 "$REPO/realtime/parking.csv"
    ;;
  status)
    launchctl print "$DOMAIN/$LABEL" 2>/dev/null | grep -E '^\s*(state|pid|last exit code|runs) =' || echo "launchd에 없어요(설치 전이거나 내린 상태)."
    tail -n 2 "$REPO/realtime/parking.csv"
    ;;
  uninstall)
    launchctl bootout "$DOMAIN/$LABEL" 2>/dev/null || true
    rm -f "$PLIST"
    echo "launchd에서 내렸어요. 수집이 멈췄어요."
    ;;
  *)
    sed -n 2,14p "$0"
    exit 1
    ;;
esac
