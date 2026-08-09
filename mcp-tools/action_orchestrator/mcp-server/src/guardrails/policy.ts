import { appendFileSync } from "node:fs";
import { config, getScopeAllowlist } from "../config.js";
import { logger } from "../lib/logger.js";

/**
 * Checks whether `targetUrl` is permitted by the SCOPE_ALLOWLIST.
 * An unset/empty allowlist, or an allowlist containing "*", permits every URL.
 */
export function checkScope(targetUrl: string): void {
  const allowlist = getScopeAllowlist();

  if (allowlist.length === 0 || allowlist.includes("*")) {
    return;
  }

  const isAllowed = allowlist.some((prefix) => targetUrl.startsWith(prefix));
  if (!isAllowed) {
    throw new Error(
      `Target URL "${targetUrl}" is not in the scope allowlist. ` +
        `Allowed prefixes: ${allowlist.join(", ")}`,
    );
  }
}

export interface AuditEntry {
  timestamp: string;
  taskId: string;
  targetUrl: string;
  runId?: number;
  action: string;
  details?: Record<string, unknown>;
}

/**
 * Appends a structured audit entry to the local audit log.
 * Never throws — audit failures are logged but don't break the flow.
 */
export function writeAuditLog(entry: AuditEntry): void {
  try {
    const line = JSON.stringify(entry) + "\n";
    appendFileSync(config.AUDIT_LOG_PATH, line, "utf8");
  } catch (err) {
    logger.warn({ err }, "Failed to write audit log entry");
  }
}

/**
 * Checks the per-plan job-count cap. Concurrent workflow-run limits are enforced
 * by the process-wide run coordinator at dispatch time.
 */
export function checkVolumeCaps(jobCount: number): void {
  if (jobCount > config.MAX_JOBS_PER_PLAN) {
    throw new Error(
      `Job plan has ${jobCount} jobs, which exceeds MAX_JOBS_PER_PLAN=${config.MAX_JOBS_PER_PLAN}. ` +
        `Split the plan into smaller batches or raise the cap in your configuration.`,
    );
  }
}
