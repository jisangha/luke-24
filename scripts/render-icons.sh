#!/usr/bin/env bash
# scripts/icon.html 을 Chrome(또는 Edge) 헤드리스로 찍어서 public/icons/ 에 PNG를 만든다.
# 아이콘 디자인을 바꿨을 때만 다시 돌리면 된다:  bash scripts/render-icons.sh
set -euo pipefail
cd "$(dirname "$0")/.."

BROWSER="${BROWSER:-}"
for c in \
  "/c/Program Files/Google/Chrome/Application/chrome.exe" \
  "/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" \
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  "$(command -v google-chrome || true)" "$(command -v chromium || true)"; do
  if [ -z "$BROWSER" ] && [ -n "$c" ] && [ -x "$c" ]; then BROWSER="$c"; fi
done
[ -n "$BROWSER" ] || { echo "Chrome/Edge를 찾지 못했어요. BROWSER=경로 로 지정해 주세요"; exit 1; }

SRC="$(pwd)/scripts/icon.html"
case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*) SRC="$(cygpath -m "$SRC")";; esac
OUT="$(pwd)/public/icons"
mkdir -p "$OUT"

shot() { # kind size file
  "$BROWSER" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
    --default-background-color=00000000 --virtual-time-budget=6000 \
    --window-size="$2,$2" --screenshot="$OUT/$3" "file:///$SRC?kind=$1" >/dev/null 2>&1
  echo "  $3 (${2}px)"
}

echo "아이콘 만드는 중"
# 헤드리스 브라우저는 작은 창을 못 만들어서, 512로 찍고 줄인다
shot app 512 icon-512.png
shot ribbon 512 .favicon-512.png
node scripts/resize-png.js "$OUT/icon-512.png" "$OUT/icon-192.png" 192 && echo "  icon-192.png (192px)"
node scripts/resize-png.js "$OUT/icon-512.png" "$OUT/apple-touch-icon.png" 180 && echo "  apple-touch-icon.png (180px)"
node scripts/resize-png.js "$OUT/.favicon-512.png" "$OUT/favicon-32.png" 32 && echo "  favicon-32.png (32px)"
rm -f "$OUT/.favicon-512.png"
echo "완료 → public/icons/"
