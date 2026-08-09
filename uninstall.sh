#!/usr/bin/env bash
KALI_CONTAINER="kali-sandbox"

echo "=================================================="
echo "   🧹 Linux / WSL: Removing OpenCode + Kali Setup"
echo "=================================================="

# 1. Stop native processes
pkill -f "opencode serve" 2>/dev/null || true
pkill -f "ngrok http" 2>/dev/null || true

# 2. Stop & remove Docker Kali sandbox container
if command -v docker &>/dev/null; then
    docker rm -f "$KALI_CONTAINER" 2>/dev/null || true
    echo "[OK] Removed Docker container '$KALI_CONTAINER'."
fi

# 3. Remove OpenCode config folder
if [ -d "$HOME/.config/opencode" ]; then
    rm -rf "$HOME/.config/opencode"
    echo "[OK] Removed $HOME/.config/opencode"
fi

# 4. Remove Bug Bounty workspace
if [ -d "$HOME/bug_bounty" ]; then
    rm -rf "$HOME/bug_bounty"
    echo "[OK] Removed $HOME/bug_bounty"
fi

echo ""
echo "=================================================="
echo "   ✅ Cleanup Complete!"
echo "=================================================="
