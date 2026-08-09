import { z } from "zod";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.resolve(__dirname, "../.env");

// Sanitize any unexpanded {env:...} placeholders passed by external orchestrators like OpenCode
for (const key of ["GITHUB_TOKEN", "GITHUB_OWNER", "GITHUB_REPO"]) {
  if (process.env[key] && process.env[key]!.startsWith("{env:")) {
    delete process.env[key];
  }
}

// Load .env only for variables not already defined in process.env (override: false)
dotenv.config({ path: envPath, override: false });

const envSchema = z.object({
  GITHUB_TOKEN: z.string().min(1, "GITHUB_TOKEN is required"),
  GITHUB_OWNER: z.string().min(1, "GITHUB_OWNER is required"),
  GITHUB_REPO: z.string().min(1, "GITHUB_REPO is required"),
  GITHUB_DEFAULT_BRANCH: z.string().default("main"),
  MCP_TRANSPORT: z.enum(["stdio", "http"]).default("http"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3456),
  SCOPE_ALLOWLIST: z.string().default(""),
  MAX_CONCURRENT_RUNS: z.coerce.number().int().min(1).default(5),
  MAX_JOBS_PER_PLAN: z.coerce.number().int().min(1).max(256).default(20),
  AUDIT_LOG_PATH: z.string().default("./audit.log"),
});

function loadConfig() {
  const result = envSchema.safeParse(process.env);
  if (!result.success) {
    const errors = result.error.issues
      .map((i) => `  ${i.path.join(".")}: ${i.message}`)
      .join("\n");
    throw new Error(`Configuration error:\n${errors}`);
  }
  return result.data;
}

export type Config = z.infer<typeof envSchema>;

// Parsed and validated configuration — call once at startup
export const config: Config = loadConfig();

/**
 * Returns the list of allowed scope prefixes/patterns from SCOPE_ALLOWLIST.
 * Each entry is trimmed. Empty string entries are removed.
 * An empty allowlist means scope filtering is disabled.
 */
export function getScopeAllowlist(): string[] {
  return config.SCOPE_ALLOWLIST.split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}
