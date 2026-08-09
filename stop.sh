#!/usr/bin/env bash
KALI_CONTAINER="kali-sandbox"

echo "=================================================="
echo "   🛑 Linux: Stopping Native OpenCode & Kali Sandbox"
echo "=================================================="

pkill -f "opencode serve" 2>/dev/null || true
pkill -f "ngrok http" 2>/dev/null || true

if command -v docker &>/dev/null; then
    docker stop "$KALI_CONTAINER" 2>/dev/null || true
fi

echo "[OK] All processes and containers stopped cleanly."
