#!/usr/bin/env bash
KALI_CONTAINER="kali-sandbox"

echo "=================================================="
echo "   📊 Linux: Native OpenCode + Kali Sandbox Status"
echo "=================================================="

if pgrep -f "opencode" >/dev/null || ss -tulpn 2>/dev/null | grep -q ":4096 "; then
    echo "Native OpenCode Server: RUNNING (Port 4096)"
else
    echo "Native OpenCode Server: STOPPED"
fi

if pgrep -f "ngrok http" >/dev/null; then
    echo "Native ngrok Tunnel:    RUNNING"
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
    if [ -n "$PUBLIC_URL" ]; then
        echo "Public URL:             $PUBLIC_URL"
    fi
else
    echo "Native ngrok Tunnel:    STOPPED"
fi

if command -v docker &>/dev/null; then
    KALI_STATUS=$(docker inspect -f '{{.State.Status}}' "$KALI_CONTAINER" 2>/dev/null || echo "not running")
    echo "Kali Docker Sandbox:   $KALI_STATUS"
fi
echo "=================================================="
