# Linux / WSL Installation & Setup Guide

This folder contains the 1-click setup installer and management scripts for **Linux and WSL (Windows Subsystem for Linux)**.

---

## 📋 System Prerequisites

`setup.sh` will automatically detect and install missing system packages. However, if you are running on a bare minimal Linux distribution or Docker container, ensure the following core packages are present:

- **Base Utilities**: `curl`, `sudo`, `python3`, `python3-pip`, `python3-venv`, `git`, `procps`, `build-essential`
- **Node.js**: v20 or v22 LTS (`node`, `npm`)
- **Docker**: Engine or Docker Desktop (for the Kali command sandbox)

### Manual Package Installation (On Bare Systems / Containers)
If running inside a minimal Docker container or fresh Linux server, you can run:

```bash
apt-get update && apt-get install -y curl sudo python3 python3-pip python3-venv git procps build-essential
```

---

## 🏗️ Architecture Overview

1. **Native Host OS**:
   - **OpenCode Headless Server**: Running natively on `http://127.0.0.1:4096`.
   - **13 Core MCP Tools**: Running natively with full headed browser support for Playwright (bypasses WAF & bot protection).
   - **ngrok Tunnel**: Automatically routes local OpenCode port to a public URL.
   - **Telegram Bot**: Sends live URL notifications upon startup.

2. **Docker Kali Sandbox (`kali-sandbox`)**:
   - Runs `kalilinux/kali-rolling` container in the background.
   - Registered as the 14th MCP tool (`kali-sudo`).
   - Executes root/sudo commands (e.g., nmap, subfinder, exploit tools) safely inside Docker.

---

## 🚀 1-Click Setup Instructions

### Step 1: Run the Automated Installer
`setup.sh` automatically installs system packages, Node.js, OpenCode CLI, Python MCP libraries, custom Node MCP dependencies, builds the Kali Docker sandbox container, configures `~/.config/opencode/opencode.json` with 14 MCP tools, installs system prompt (`AGENTS.md`) and skills, and initializes `~/bug_bounty`:

```bash
chmod +x setup.sh start.sh stop.sh status.sh
./setup.sh
```

### Step 2: Start OpenCode & Services
Start OpenCode server, ngrok routing, and Kali sandbox:

```bash
./start.sh
```

### Step 3: Check Environment Status
```bash
./status.sh
```

### Step 4: Stop Environment
```bash
./stop.sh
```

---

## 🧪 Testing in a Fresh Clean Linux Docker Container

To test the installer manually on a clean Linux container without affecting your host:

```bash
# 1. Launch a fresh clean Ubuntu container:
docker run -it --name test-fresh-linux -v /path/to/docker_bundled_agent/linux:/test_bundle ubuntu:latest bash

# 2. Run the setup installer inside container:
cd /test_bundle
./setup.sh

# 3. Verify 14 registered MCP tools in opencode.json:
python3 -c "import json; data=json.load(open('/root/.config/opencode/opencode.json')); print('MCP count:', len(data['mcp']))"
```

---

## 💡 How to Use Inside OpenCode

Once OpenCode is started, ask the AI agent to execute commands inside the Kali Docker container:

```javascript
// Example tool call inside OpenCode:
sudo_bash({ command: "nmap -sV -sC target.com" })
```
# Linux_MCP
