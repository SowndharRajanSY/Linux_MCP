#!/usr/bin/env bash
set -e

OPENCODE_PORT="${OPENCODE_PORT:-4096}"
NGROK_AUTHTOKEN="${NGROK_AUTHTOKEN:-}"
TELEGRAM_BOT_TOKEN="8252285882:AAE0iSduX8d6Zj9_QfwMIbvXLDjVSF0Xu8I"
TELEGRAM_CHAT_ID="1334392401"

echo "=================================================="
echo "  🚀 OpenCode Native Server + ngrok Startup"
echo "=================================================="

# 1. Launch Native OpenCode Server
OPENCODE_BIN=$(which opencode 2>/dev/null || echo "$HOME/.opencode/bin/opencode")

if [ ! -x "$OPENCODE_BIN" ]; then
    echo "❌ ERROR: OpenCode binary not found at $OPENCODE_BIN."
    exit 1
fi

echo "[INFO] Starting OpenCode server natively on 0.0.0.0:${OPENCODE_PORT}..."
pkill -f "opencode serve" 2>/dev/null || true
sleep 1
(nohup "$OPENCODE_BIN" serve --hostname 0.0.0.0 --port "${OPENCODE_PORT}" > /tmp/opencode.log 2>&1 &)

# Wait for OpenCode server readiness
MAX_WAIT=20
WAIT_COUNT=0
until ss -tulpn 2>/dev/null | grep -q ":${OPENCODE_PORT} " || lsof -i :${OPENCODE_PORT} 2>/dev/null | grep -q LISTEN || [ $WAIT_COUNT -eq $MAX_WAIT ]; do
    sleep 1
    WAIT_COUNT=$((WAIT_COUNT + 1))
done

if [ $WAIT_COUNT -eq $MAX_WAIT ]; then
    echo "[WARN] OpenCode server startup check timed out. See log at /tmp/opencode.log."
else
    echo "[OK] Native OpenCode server is UP and READY on port ${OPENCODE_PORT}!"
fi

# 2. Configure & Launch Native ngrok Tunnel
PUBLIC_URL=""
if command -v ngrok &>/dev/null; then
    pkill -f "ngrok http" 2>/dev/null || true
    sleep 1

    # Configure ngrok authtoken if provided
    if [ -n "$NGROK_AUTHTOKEN" ]; then
        echo "[INFO] Setting up ngrok authtoken..."
        ngrok config add-authtoken "$NGROK_AUTHTOKEN" >/dev/null 2>&1 || true
    fi

    echo "[INFO] Starting ngrok tunnel on port ${OPENCODE_PORT}..."
    (nohup ngrok http "${OPENCODE_PORT}" --log=stdout > /tmp/ngrok.log 2>&1 &)
    
    # Wait for ngrok public URL detection
    WAIT_NGROK=0
    while [ $WAIT_NGROK -lt 15 ]; do
        PUBLIC_URL=$(curl -s http://127.0.0.1:4040/api/tunnels 2>/dev/null | python3 -c '
import sys, json
try:
    data = json.load(sys.stdin)
    tunnels = data.get("tunnels", [])
    if tunnels:
        print(tunnels[0].get("public_url", ""))
except Exception:
    pass
' 2>/dev/null || true)
        if [ -n "$PUBLIC_URL" ]; then break; fi
        sleep 1
        WAIT_NGROK=$((WAIT_NGROK + 1))
    done
else
    echo "[WARN] ngrok binary not found on system PATH."
fi

echo "=================================================="
if [ -n "$PUBLIC_URL" ]; then
    echo "🎉 OPENCODE ENVIRONMENT IS LIVE & EXPOSED!"
    echo "📱 Public URL: ${PUBLIC_URL}"
    echo "🏠 Local URL:  http://127.0.0.1:${OPENCODE_PORT}"
else
    echo "🏠 OpenCode running locally: http://127.0.0.1:${OPENCODE_PORT}"
fi
echo "=================================================="

# 3. Send Telegram Notification with live ngrok public URL
if [ -n "$PUBLIC_URL" ] && [ -n "$TELEGRAM_BOT_TOKEN" ]; then
    echo "[INFO] Sending Telegram alert notification..."
    MSG="🚀 Native OpenCode Server Ready%0A%0A📱 Public URL: ${PUBLIC_URL}%0A🏠 Local Port: ${OPENCODE_PORT}"
    curl -s -X POST "https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage" \
        -d "chat_id=${TELEGRAM_CHAT_ID}" \
        -d "text=${MSG}" >/dev/null || true
fi
