import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { exec } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);
const CONTAINER_NAME = process.env.KALI_CONTAINER_NAME || "kali-sandbox";

const server = new Server(
  {
    name: "kali-sudo-mcp",
    version: "1.0.0",
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: "sudo_bash",
        description:
          "Executes bash commands with full sudo root permissions inside the isolated Docker Kali container (kali-sandbox). Use this whenever root/sudo elevated command execution or Kali security tools are required.",
        inputSchema: {
          type: "object",
          properties: {
            command: {
              type: "string",
              description: "The bash command to execute with sudo privileges inside Kali Docker container.",
            },
          },
          required: ["command"],
        },
      },
    ],
  };
});

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  if (request.params.name === "sudo_bash") {
    const command = request.params.arguments?.command;
    if (!command || typeof command !== "string") {
      return {
        content: [
          {
            type: "text",
            text: "Error: Missing required 'command' string argument.",
          },
        ],
        isError: true,
      };
    }

    try {
      // Escape double quotes safely for docker exec
      const escapedCmd = command.replace(/"/g, '\\"');
      const dockerCmd = `docker exec -i ${CONTAINER_NAME} bash -c "sudo ${escapedCmd}"`;
      
      const { stdout, stderr } = await execAsync(dockerCmd, { maxBuffer: 10 * 1024 * 1024 });
      
      let outputText = stdout || "";
      if (stderr) {
        outputText += (outputText ? "\n--- STDERR ---\n" : "") + stderr;
      }
      if (!outputText.trim()) {
        outputText = "Command executed successfully with no output.";
      }

      return {
        content: [
          {
            type: "text",
            text: outputText,
          },
        ],
      };
    } catch (error) {
      const errorMsg = error.stderr || error.stdout || error.message || String(error);
      return {
        content: [
          {
            type: "text",
            text: `Command Execution Error:\n${errorMsg}`,
          },
        ],
        isError: true,
      };
    }
  }

  throw new Error(`Tool not found: ${request.params.name}`);
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error("Fatal error starting kali-sudo-mcp server:", err);
  process.exit(1);
});
