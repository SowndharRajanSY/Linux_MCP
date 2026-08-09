# Comprehensive Linux & WSL Usage Guide

This guide provides step-by-step instructions for running, managing, and customizing your OpenCode + MCP environment on **Linux and WSL**.

---

## 🛠️ Complete Toolchain Map

| Tool ID | Platform | Execution | Purpose |
|---|---|---|---|
| `playwright` | Native Host | `npx @playwright/mcp@latest` | Headed browser automation (passes WAF/Cloudflare) |
| `chrome-devtools` | Native Host | `npx chrome-devtools-mcp` | Real Chrome remote debugging |
| `mitmproxy` | Native Host | `mitmproxy-mcp` | HTTP/HTTPS request interception |
| `secretctl` | Native Host | `/usr/local/bin/secretctl` | Secret & API key vault |
| `bot-report` | Native Host | Node.js | Telegram reporting bot |
| `bot-general` | Native Host | Node.js | Telegram general bot |
| `bot-approve` | Native Host | Node.js | Telegram approval bot |
| `bot-ask-input` | Native Host | Node.js | Telegram user input bot |
| `gh-runner` | Native Host | Node.js | GitHub Actions orchestrator |
| `memory` | Native Host | Node.js | Structured Supabase & S3 memory |
| `man-mcp-server` | Native Host | Python3 | Linux man pages server |
| `bugbounty-report-mcp` | Native Host | Node.js | Bug bounty report generator |
| `poc-capture-mcp` | Native Host | Node.js | PoC request capture server |
| `kali-sudo` | **Docker Kali** | `docker exec kali-sandbox sudo <cmd>` | Root / sudo security command execution |

---

## 💻 Working with the Bug Bounty Workspace

1. **Target Directory**: `~/bug_bounty`
2. **OpenCode Configuration**: `~/.config/opencode/opencode.json`
3. **System Prompt**: `~/.config/opencode/AGENTS.md`
4. **Custom Skills**: `~/.config/opencode/skills/bug_bounty_workflow/SKILL.md`

### Running Commands via Docker Kali Sandbox
To run any command with root privileges inside the Kali container from terminal:

```bash
docker exec -it kali-sandbox bash
```

Or inside OpenCode:
> *"Run an nmap scan on target.com using sudo_bash"*

---

## ❓ Troubleshooting

- **Port 4096 in use**: Run `pkill -f "opencode serve"` and `./start.sh` again.
- **Docker daemon error**: Ensure Docker service is active (`sudo systemctl start docker`).
- **ngrok not exposing**: Set your `NGROK_AUTHTOKEN` using `ngrok config add-authtoken <TOKEN>`.
