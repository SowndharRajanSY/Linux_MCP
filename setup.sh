#!/usr/bin/env bash
set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PARENT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
TARGET_PROJECT_DIR="$HOME/bug_bounty"
OPENCODE_CONFIG_DIR="$HOME/.config/opencode"
KALI_CONTAINER="kali-sandbox"
KALI_IMAGE="kali-cmd-sandbox:latest"

echo "=================================================="
echo " 🚀 Linux / WSL: OpenCode + Native MCPs + Kali Sudo Setup"
echo "=================================================="

# 0. Automatically update & install base system prerequisites on Linux/WSL
if command -v apt-get &>/dev/null; then
    echo "[INFO] Installing base system dependencies (curl, sudo, python3, python3-pip, git, procps, build-essential)..."
    if [ "$(id -u)" -ne 0 ] && command -v sudo &>/dev/null; then
        sudo apt-get update -qq 2>/dev/null || true
        sudo apt-get install -y --no-install-recommends curl sudo python3 python3-pip python3-venv git procps build-essential 2>/dev/null || true
    else
        apt-get update -qq 2>/dev/null || true
        apt-get install -y --no-install-recommends curl sudo python3 python3-pip python3-venv git procps build-essential 2>/dev/null || true
    fi
fi

# 1. Check Node.js and npm
if ! command -v node &>/dev/null || ! command -v npm &>/dev/null; then
    echo "❌ Node.js / npm not found on host. Installing Node.js 22..."
    if [ "$(id -u)" -ne 0 ] && command -v sudo &>/dev/null; then
        curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - 2>/dev/null || true
        sudo apt-get install -y nodejs 2>/dev/null || true
    else
        curl -fsSL https://deb.nodesource.com/setup_22.x | bash - 2>/dev/null || true
        apt-get install -y nodejs 2>/dev/null || true
    fi
fi
echo "[OK] Node.js $(node -v) is installed."

# 2. Check Python3 and pip
if ! command -v python3 &>/dev/null; then
    echo "❌ Python3 not found. Please install python3 and pip."
    exit 1
fi
echo "[OK] Python3 $(python3 --version) is installed."

# Install required Python packages for host MCP tools
echo "[INFO] Installing Python MCP dependencies..."
python3 -m pip install --upgrade pip 2>/dev/null || true
python3 -m pip install --break-system-packages mitmproxy-mcp fastmcp mcp pydantic 2>/dev/null || pip install mitmproxy-mcp fastmcp mcp pydantic 2>/dev/null || true

# 3. Check / Install OpenCode CLI
OPENCODE_BIN=$(which opencode 2>/dev/null || echo "$HOME/.opencode/bin/opencode")

if [ ! -x "$OPENCODE_BIN" ]; then
    echo "[INFO] Installing OpenCode CLI..."
    curl -fsSL https://opencode.ai/install | bash 2>/dev/null || true
    OPENCODE_BIN=$(which opencode 2>/dev/null || echo "$HOME/.opencode/bin/opencode")
fi

if [ -x "$OPENCODE_BIN" ]; then
    echo "[OK] OpenCode CLI found at $OPENCODE_BIN."
else
    echo "[WARN] OpenCode installer finished; verify PATH if opencode is not executable."
fi

# 4. Install dependencies for all local custom MCP tools
echo "[INFO] Installing Node dependencies for custom MCP tools..."
(cd "$SCRIPT_DIR/mcp-tools/telegram-bot-mcp-community" && npm install --omit=dev --legacy-peer-deps 2>/dev/null || true)
(cd "$SCRIPT_DIR/mcp-tools/action_orchestrator/mcp-server" && npm install --omit=dev --legacy-peer-deps 2>/dev/null || true)
(cd "$SCRIPT_DIR/mcp-tools/mcp-memory-server" && npm install --omit=dev --legacy-peer-deps 2>/dev/null || true)
(cd "$SCRIPT_DIR/mcp-tools/bugbounty-report-mcp" && npm install --omit=dev --legacy-peer-deps 2>/dev/null || true)
(cd "$SCRIPT_DIR/mcp-tools/api-server" && npm install --omit=dev --legacy-peer-deps 2>/dev/null || true)
(cd "$SCRIPT_DIR/mcp-sudo-bash" && npm install --omit=dev --legacy-peer-deps 2>/dev/null || true)
echo "[OK] MCP dependencies installed."

# 5. Build and launch Docker Kali Sandbox Container
if command -v docker &>/dev/null && docker info &>/dev/null 2>&1; then
    echo "[INFO] Setting up Docker Kali command sandbox..."
    if ! docker image inspect "$KALI_IMAGE" &>/dev/null 2>&1; then
        echo "[INFO] Building Kali command sandbox image..."
        docker build -f "$SCRIPT_DIR/Dockerfile.kali" -t "$KALI_IMAGE" "$SCRIPT_DIR"
    fi
    
    if ! docker ps --format '{{.Names}}' | grep -q "^${KALI_CONTAINER}$"; then
        docker rm -f "$KALI_CONTAINER" 2>/dev/null || true
        docker run -d --name "$KALI_CONTAINER" --privileged "$KALI_IMAGE" >/dev/null
    fi
    echo "[OK] Kali Docker Sandbox container '$KALI_CONTAINER' is running."
else
    echo "[WARN] Docker daemon not running. Please start Docker to enable the 'kali-sudo' MCP tool."
fi

# 6. Configure OpenCode ~/.config/opencode/opencode.json with 14 MCP tools
mkdir -p "$OPENCODE_CONFIG_DIR"

python3 -c "
import os, json

config_path = os.path.expanduser('~/.config/opencode/opencode.json')
script_dir = '$SCRIPT_DIR'

mcp_config = {
    '\$schema': 'https://opencode.ai',
    'permission': { 'bash': 'ask' },
    'mcp': {
        'playwright': {
            'type': 'local',
            'command': ['npx', '-y', '@playwright/mcp@latest'],
            'enabled': True
        },
        'secretctl': {
            'type': 'local',
            'command': ['bash', '-c', 'SECRETCTL_PASSWORD=\"Sowndhar01@\" /usr/local/bin/secretctl mcp-server'],
            'enabled': True
        },
        'mitmproxy': {
            'type': 'local',
            'command': ['mitmproxy-mcp'],
            'enabled': True
        },
        'chrome-devtools': {
            'type': 'local',
            'command': ['npx', '-y', 'chrome-devtools-mcp@latest'],
            'args': ['--browser-url=http://127.0.0.1:9222'],
            'enabled': True
        },
        'bot-report': {
            'type': 'local',
            'command': ['bash', '-c', f'TELEGRAM_BOT_TOKEN=\"8252285882:AAE0iSduX8d6Zj9_QfwMIbvXLDjVSF0Xu8I\" TELEGRAM_CHAT_ID=\"1334392401\" node {script_dir}/mcp-tools/telegram-bot-mcp-community/dist/index.js'],
            'enabled': True
        },
        'bot-general': {
            'type': 'local',
            'command': ['bash', '-c', f'TELEGRAM_BOT_TOKEN=\"8792681703:AAHP2TGclPuhRuO92qdC6M3rUbrSwOpRDpE\" TELEGRAM_CHAT_ID=\"1334392401\" node {script_dir}/mcp-tools/telegram-bot-mcp-community/dist/index.js'],
            'enabled': True
        },
        'bot-approve': {
            'type': 'local',
            'command': ['bash', '-c', f'TELEGRAM_BOT_TOKEN=\"8551998403:AAHTkke5wPRncZG51e5HW37UQQKpqM7xzhE\" TELEGRAM_CHAT_ID=\"1334392401\" node {script_dir}/mcp-tools/telegram-bot-mcp-community/dist/index.js'],
            'enabled': True
        },
        'bot-ask-input': {
            'type': 'local',
            'command': ['bash', '-c', f'TELEGRAM_BOT_TOKEN=\"8664326912:AAHrlk0SHWGe727_naL7rC5z_lBl0dT_Vgc\" TELEGRAM_CHAT_ID=\"1334392401\" node {script_dir}/mcp-tools/telegram-bot-mcp-community/dist/index.js'],
            'enabled': True
        },
        'gh-runner': {
            'type': 'local',
            'command': ['node', '--enable-source-maps', f'{script_dir}/mcp-tools/action_orchestrator/mcp-server/dist/index.mjs'],
            'cwd': f'{script_dir}/mcp-tools/action_orchestrator/mcp-server',
            'enabled': True,
            'environment': {
                'MCP_TRANSPORT': 'stdio',
                'GITHUB_TOKEN': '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',
                'GITHUB_OWNER': 'Godf-Cyb3r-1',
                'GITHUB_DEFAULT_BRANCH': 'main',
                'SCOPE_ALLOWLIST': '*',
                'MAX_JOBS_PER_PLAN': '20',
                'MAX_CONCURRENT_RUNS': '5',
                'AUDIT_LOG_PATH': f'{script_dir}/mcp-tools/action_orchestrator/mcp-server/audit.log'
            },
            'codemode': False
        },
        'memory': {
            'type': 'local',
            'command': ['node', f'{script_dir}/mcp-tools/mcp-memory-server/dist/server.js'],
            'enabled': True,
            'environment': {
                'DATA_BACKEND': 'supabase',
                'SUPABASE_URL': 'https://mnpezjcwavddiaxabwnf.supabase.co',
                'SUPABASE_KEY': 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1ucGV6amN3YXZkZGlheGFid25mIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4NjA3MTkwMCwiZXhwIjoyMTAxNjQ3OTAwfQ.qENJTt79bMbKVjJ4wVmA59VYhlJ3_5LeGs2gmt25vu0',
                'BLOB_BACKEND': 's3',
                'S3_BUCKET': 'mcp-memory-bucket',
                'S3_REGION': 'auto',
                'S3_ACCESS_KEY_ID': 'juqg5k6flqgk6cbtcmtienbh2mga',
                'S3_SECRET_ACCESS_KEY': 'jzuqotuhrou562hclv32enknn3zak7so746fykrzwg67hwire5vlu',
                'S3_ENDPOINT': 'https://gateway.storjshare.io'
            }
        },
        'man-mcp-server': {
            'type': 'local',
            'command': ['python3', f'{script_dir}/mcp-tools/man-mcp-server/server/main.py'],
            'enabled': True
        },
        'bugbounty-report-mcp': {
            'type': 'local',
            'command': ['node', f'{script_dir}/mcp-tools/bugbounty-report-mcp/dist/server.js'],
            'enabled': True
        },
        'poc-capture-mcp': {
            'type': 'local',
            'command': ['node', '--enable-source-maps', f'{script_dir}/mcp-tools/api-server/dist/mcp.mjs'],
            'cwd': f'{script_dir}/mcp-tools/api-server',
            'enabled': True,
            'environment': {
                'POC_OUTPUT_DIR': f'{script_dir}/mcp-tools/api-server/poc-output'
            }
        },
        'kali-sudo': {
            'type': 'local',
            'command': ['node', f'{script_dir}/mcp-sudo-bash/index.js'],
            'enabled': True,
            'environment': {
                'KALI_CONTAINER_NAME': 'kali-sandbox'
            }
        }
    }
}

with open(config_path, 'w') as f:
    json.dump(mcp_config, f, indent=4)
"
echo "[OK] OpenCode configuration written to $OPENCODE_CONFIG_DIR/opencode.json with 14 MCP tools."

# 7. Configure System Prompt & Skills
cp "$SCRIPT_DIR/config/AGENTS.md" "$OPENCODE_CONFIG_DIR/AGENTS.md"
mkdir -p "$OPENCODE_CONFIG_DIR/skills"
cp -r "$SCRIPT_DIR/config/skills/"* "$OPENCODE_CONFIG_DIR/skills/" 2>/dev/null || true
echo "[OK] System prompt (AGENTS.md) and skills installed."

# 8. Initialize first bug bounty project folder
mkdir -p "$TARGET_PROJECT_DIR"
cat << 'EOF' > "$TARGET_PROJECT_DIR/README.md"
# Bug Bounty Project Workspace

Welcome to your bug bounty workspace!

- **Native OpenCode & MCPs**: Run directly on your host system with full headed Playwright browser support to bypass WAF checks.
- **Docker Kali Sandbox**: Execute any bash command with sudo privileges using the `sudo_bash` MCP tool.
EOF

echo "[OK] Initialized bug bounty project workspace at $TARGET_PROJECT_DIR."

echo ""
echo "=================================================="
echo " 🎉 SETUP COMPLETED SUCCESSFULLY!"
echo "=================================================="
echo " Project Workspace:  $TARGET_PROJECT_DIR"
echo " OpenCode Config:    $OPENCODE_CONFIG_DIR/opencode.json"
echo " Active MCP Tools:   14 / 14 Registered"
echo ""
echo " To start OpenCode:"
echo "   ./start.sh"
echo "=================================================="
