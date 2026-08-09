#!/usr/bin/env node
"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// src/server.ts
var import_mcp = require("@modelcontextprotocol/sdk/server/mcp.js");
var import_stdio = require("@modelcontextprotocol/sdk/server/stdio.js");
var import_streamableHttp = require("@modelcontextprotocol/sdk/server/streamableHttp.js");
var import_http = __toESM(require("http"));

// src/config/loadConfig.ts
var import_zod = require("zod");
var import_config = require("dotenv/config");
var import_path = __toESM(require("path"));
var import_os = __toESM(require("os"));
var DataBackendEnum = import_zod.z.enum(["sqlite", "supabase"]);
var BlobBackendEnum = import_zod.z.enum(["local", "s3"]);
var ConfigSchema = import_zod.z.object({
  // ── Data backend ────────────────────────────────────────────────────────
  DATA_BACKEND: DataBackendEnum.default("sqlite"),
  // SQLite
  SQLITE_PATH: import_zod.z.string().default(
    import_path.default.join(import_os.default.homedir(), ".mcp-memory", "data.db")
  ),
  // Supabase
  SUPABASE_URL: import_zod.z.string().optional(),
  SUPABASE_KEY: import_zod.z.string().optional(),
  // ── Blob backend ────────────────────────────────────────────────────────
  BLOB_BACKEND: BlobBackendEnum.default("local"),
  // Local FS
  LOCAL_STORAGE_PATH: import_zod.z.string().default(
    import_path.default.join(import_os.default.homedir(), ".mcp-memory", "files")
  ),
  // S3-compatible
  S3_BUCKET: import_zod.z.string().optional(),
  S3_REGION: import_zod.z.string().optional(),
  S3_ACCESS_KEY_ID: import_zod.z.string().optional(),
  S3_SECRET_ACCESS_KEY: import_zod.z.string().optional(),
  /** Optional endpoint override for R2, B2, Supabase Storage, MinIO, etc. */
  S3_ENDPOINT: import_zod.z.string().optional(),
  /** Set to "true" for MinIO and similar path-style services */
  S3_FORCE_PATH_STYLE: import_zod.z.string().transform((v) => v === "true").default("false"),
  // ── Server options ───────────────────────────────────────────────────────
  /** "stdio" (default) | "http" — transport to use */
  MCP_TRANSPORT: import_zod.z.enum(["stdio", "http"]).default("stdio"),
  /** Port when MCP_TRANSPORT=http */
  MCP_PORT: import_zod.z.string().transform(Number).pipe(import_zod.z.number().int().min(1).max(65535)).default("3210"),
  /** Enable write-level audit log (SQLite backend only for now) */
  AUDIT_LOG: import_zod.z.string().transform((v) => v !== "false").default("true"),
  /** Read-only mode — disables all mutation tools */
  READ_ONLY: import_zod.z.string().transform((v) => v === "true").default("false")
});
function loadConfig() {
  const result = ConfigSchema.safeParse(process.env);
  if (!result.success) {
    const msgs = result.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Configuration error:
${msgs}`);
  }
  const cfg = result.data;
  if (cfg.DATA_BACKEND === "supabase") {
    if (!cfg.SUPABASE_URL || !cfg.SUPABASE_KEY) {
      throw new Error(
        "DATA_BACKEND=supabase requires SUPABASE_URL and SUPABASE_KEY to be set."
      );
    }
  }
  if (cfg.BLOB_BACKEND === "s3") {
    const missing = [];
    if (!cfg.S3_BUCKET) missing.push("S3_BUCKET");
    if (!cfg.S3_REGION) missing.push("S3_REGION");
    if (!cfg.S3_ACCESS_KEY_ID) missing.push("S3_ACCESS_KEY_ID");
    if (!cfg.S3_SECRET_ACCESS_KEY) missing.push("S3_SECRET_ACCESS_KEY");
    if (missing.length > 0) {
      throw new Error(
        `BLOB_BACKEND=s3 requires: ${missing.join(", ")}`
      );
    }
  }
  return cfg;
}

// src/adapters/data/SQLiteAdapter.ts
var import_better_sqlite3 = __toESM(require("better-sqlite3"));
var import_crypto = require("crypto");
var import_path2 = __toESM(require("path"));
var import_fs = __toESM(require("fs"));
var VALID_NAME = /^[a-zA-Z_][a-zA-Z0-9_]*$/;
function assertValidName(name) {
  if (!VALID_NAME.test(name)) {
    throw new Error(
      `Invalid collection name "${name}". Use letters, numbers, and underscores only; must not start with a digit.`
    );
  }
  if (name.startsWith("_mcp_")) {
    throw new Error(`Collection names starting with "_mcp_" are reserved.`);
  }
}
var SQLiteAdapter = class {
  db;
  dbPath;
  constructor(dbPath) {
    this.dbPath = dbPath;
  }
  async connect() {
    const dir = import_path2.default.dirname(this.dbPath);
    if (!import_fs.default.existsSync(dir)) {
      import_fs.default.mkdirSync(dir, { recursive: true });
    }
    this.db = new import_better_sqlite3.default(this.dbPath);
    this.db.pragma("journal_mode = WAL");
    this.db.pragma("foreign_keys = ON");
    this.db.pragma("synchronous = NORMAL");
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS _mcp_meta (
        name       TEXT PRIMARY KEY,
        schema     TEXT NOT NULL DEFAULT '{}',
        created_at INTEGER NOT NULL
      );
    `);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS _mcp_audit (
        id         TEXT PRIMARY KEY,
        ts         INTEGER NOT NULL,
        tool       TEXT NOT NULL,
        collection TEXT,
        record_id  TEXT,
        file_id    TEXT,
        summary    TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS _mcp_audit_ts ON _mcp_audit(ts);
    `);
  }
  async disconnect() {
    this.db?.close();
  }
  async createCollection(name, schemaHint) {
    assertValidName(name);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS "${name}" (
        id         TEXT PRIMARY KEY,
        data       TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS "${name}_created_at" ON "${name}"(created_at);
    `);
    const schema = JSON.stringify(schemaHint ?? {});
    this.db.prepare(
      `INSERT OR IGNORE INTO _mcp_meta (name, schema, created_at) VALUES (?, ?, ?)`
    ).run(name, schema, Date.now());
  }
  async insert(collection, data) {
    assertValidName(collection);
    await this.ensureCollection(collection);
    const id = (0, import_crypto.randomUUID)();
    const now = Date.now();
    this.db.prepare(`INSERT INTO "${collection}" (id, data, created_at, updated_at) VALUES (?, ?, ?, ?)`).run(id, JSON.stringify(data), now, now);
    return id;
  }
  async query(collection, filter) {
    assertValidName(collection);
    await this.ensureCollection(collection);
    const conditions = [];
    const params = [];
    if (filter.conditions) {
      for (const c of filter.conditions) {
        const expr = this.buildCondition(c, params);
        if (expr) conditions.push(expr);
      }
    }
    if (filter.search) {
      conditions.push(`data LIKE ?`);
      params.push(`%${filter.search}%`);
    }
    let sql = `SELECT id, data, created_at, updated_at FROM "${collection}"`;
    if (conditions.length > 0) {
      sql += ` WHERE ${conditions.join(" AND ")}`;
    }
    if (filter.sort) {
      const dir = filter.sort.direction === "desc" ? "DESC" : "ASC";
      if (filter.sort.field === "createdAt") {
        sql += ` ORDER BY created_at ${dir}`;
      } else if (filter.sort.field === "updatedAt") {
        sql += ` ORDER BY updated_at ${dir}`;
      } else {
        sql += ` ORDER BY json_extract(data, '$.${filter.sort.field}') ${dir}`;
      }
    } else {
      sql += ` ORDER BY created_at DESC`;
    }
    const limit = Math.min(filter.limit ?? 100, 1e3);
    sql += ` LIMIT ? OFFSET ?`;
    params.push(limit, filter.offset ?? 0);
    const rows = this.db.prepare(sql).all(...params);
    return rows.map((row) => ({
      id: row.id,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
      ...JSON.parse(row.data)
    }));
  }
  async update(collection, id, patch) {
    assertValidName(collection);
    const row = this.db.prepare(`SELECT data FROM "${collection}" WHERE id = ?`).get(id);
    if (!row) throw new Error(`Record "${id}" not found in "${collection}"`);
    const merged = { ...JSON.parse(row.data), ...patch };
    this.db.prepare(`UPDATE "${collection}" SET data = ?, updated_at = ? WHERE id = ?`).run(JSON.stringify(merged), Date.now(), id);
  }
  async delete(collection, id) {
    assertValidName(collection);
    const info = this.db.prepare(`DELETE FROM "${collection}" WHERE id = ?`).run(id);
    if (info.changes === 0) throw new Error(`Record "${id}" not found in "${collection}"`);
  }
  async listCollections() {
    const rows = this.db.prepare(`SELECT name FROM _mcp_meta ORDER BY name`).all();
    return rows.map((r) => r.name);
  }
  async getSchema(collection) {
    assertValidName(collection);
    const row = this.db.prepare(`SELECT schema FROM _mcp_meta WHERE name = ?`).get(collection);
    if (!row) return {};
    const sample = this.db.prepare(`SELECT data FROM "${collection}" ORDER BY created_at DESC LIMIT 20`).all();
    const inferred = JSON.parse(row.schema);
    for (const s of sample) {
      const obj = JSON.parse(s.data);
      for (const [k, v] of Object.entries(obj)) {
        if (!inferred[k]) inferred[k] = typeof v;
      }
    }
    return inferred;
  }
  // ── Private helpers ────────────────────────────────────────────────────────
  async ensureCollection(name) {
    const exists = this.db.prepare(`SELECT 1 FROM _mcp_meta WHERE name = ?`).get(name);
    if (!exists) {
      await this.createCollection(name);
    }
  }
  buildCondition(c, params) {
    const jsonPath = `json_extract(data, '$.${c.field}')`;
    switch (c.op) {
      case "eq":
        params.push(c.value);
        return `${jsonPath} = ?`;
      case "neq":
        params.push(c.value);
        return `${jsonPath} != ?`;
      case "gt":
        params.push(c.value);
        return `${jsonPath} > ?`;
      case "gte":
        params.push(c.value);
        return `${jsonPath} >= ?`;
      case "lt":
        params.push(c.value);
        return `${jsonPath} < ?`;
      case "lte":
        params.push(c.value);
        return `${jsonPath} <= ?`;
      case "contains":
        params.push(`%${c.value}%`);
        return `CAST(${jsonPath} AS TEXT) LIKE ?`;
      case "startsWith":
        params.push(`${c.value}%`);
        return `CAST(${jsonPath} AS TEXT) LIKE ?`;
      case "in":
        if (!Array.isArray(c.value) || c.value.length === 0) return null;
        for (const v of c.value) params.push(v);
        return `${jsonPath} IN (${c.value.map(() => "?").join(", ")})`;
      default:
        return null;
    }
  }
  /** Append to the audit log (fire-and-forget — never throws) */
  auditLog(entry) {
    try {
      this.db.prepare(
        `INSERT INTO _mcp_audit (id, ts, tool, collection, record_id, file_id, summary)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(
        (0, import_crypto.randomUUID)(),
        Date.now(),
        entry.tool,
        entry.collection ?? null,
        entry.recordId ?? null,
        entry.fileId ?? null,
        entry.summary
      );
    } catch {
    }
  }
};

// src/adapters/data/SupabaseAdapter.ts
var import_supabase_js = require("@supabase/supabase-js");
var SETUP_SQL_NOTE = `
Supabase adapter requires a one-time SQL setup.  Run the following in the
Supabase SQL editor (Database \u2192 SQL Editor):

  CREATE TABLE IF NOT EXISTS mcp_records (
    id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    collection TEXT NOT NULL,
    data       JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE INDEX IF NOT EXISTS mcp_records_collection ON mcp_records(collection);
  CREATE INDEX IF NOT EXISTS mcp_records_data ON mcp_records USING GIN(data);

  CREATE TABLE IF NOT EXISTS mcp_meta (
    name       TEXT PRIMARY KEY,
    schema     JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
`.trim();
var SupabaseAdapter = class {
  client;
  url;
  key;
  constructor(url, key) {
    this.url = url;
    this.key = key;
  }
  async connect() {
    this.client = (0, import_supabase_js.createClient)(this.url, this.key, {
      auth: { persistSession: false }
    });
    const { error } = await this.client.from("mcp_records").select("id").limit(1);
    if (error && error.code === "42P01") {
      throw new Error(
        `Supabase table "mcp_records" not found.

${SETUP_SQL_NOTE}`
      );
    }
    if (error) {
      throw new Error(`Supabase connection error: ${error.message}`);
    }
  }
  async disconnect() {
  }
  async createCollection(name, schemaHint) {
    const { error } = await this.client.from("mcp_meta").upsert(
      { name, schema: schemaHint ?? {} },
      { onConflict: "name", ignoreDuplicates: true }
    );
    if (error) throw new Error(`createCollection failed: ${error.message}`);
  }
  async insert(collection, data) {
    await this.ensureCollection(collection);
    const { data: row, error } = await this.client.from("mcp_records").insert({ collection, data }).select("id").single();
    if (error) throw new Error(`insert failed: ${error.message}`);
    return row.id;
  }
  async query(collection, filter) {
    let q = this.client.from("mcp_records").select("id, data, created_at, updated_at").eq("collection", collection);
    if (filter.conditions) {
      for (const c of filter.conditions) {
        q = this.applyCondition(q, c);
      }
    }
    if (filter.search) {
      q = q.textSearch("data", filter.search, {
        type: "plain"
      });
    }
    const limit = Math.min(filter.limit ?? 100, 1e3);
    q = q.limit(limit);
    if (filter.offset) q = q.range(filter.offset, filter.offset + limit - 1);
    if (filter.sort) {
      const asc = filter.sort.direction !== "desc";
      if (filter.sort.field === "createdAt") {
        q = q.order("created_at", { ascending: asc });
      } else if (filter.sort.field === "updatedAt") {
        q = q.order("updated_at", { ascending: asc });
      } else {
        q = q.order(`data->>${filter.sort.field}`, { ascending: asc });
      }
    } else {
      q = q.order("created_at", { ascending: false });
    }
    const { data: rows, error } = await q;
    if (error) throw new Error(`query failed: ${error.message}`);
    return rows.map((r) => ({
      id: r.id,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      ...r.data
    }));
  }
  async update(collection, id, patch) {
    const { data: row, error: fetchErr } = await this.client.from("mcp_records").select("data").eq("collection", collection).eq("id", id).single();
    if (fetchErr || !row) {
      throw new Error(`Record "${id}" not found in "${collection}"`);
    }
    const merged = { ...row.data, ...patch };
    const { error } = await this.client.from("mcp_records").update({ data: merged, updated_at: (/* @__PURE__ */ new Date()).toISOString() }).eq("collection", collection).eq("id", id);
    if (error) throw new Error(`update failed: ${error.message}`);
  }
  async delete(collection, id) {
    const { error } = await this.client.from("mcp_records").delete().eq("collection", collection).eq("id", id);
    if (error) throw new Error(`delete failed: ${error.message}`);
  }
  async listCollections() {
    const { data, error } = await this.client.from("mcp_meta").select("name").order("name");
    if (error) throw new Error(`listCollections failed: ${error.message}`);
    return data.map((r) => r.name);
  }
  async getSchema(collection) {
    const { data, error } = await this.client.from("mcp_meta").select("schema").eq("name", collection).single();
    if (error || !data) return {};
    return data.schema;
  }
  // ── Private helpers ────────────────────────────────────────────────────────
  async ensureCollection(name) {
    const { data } = await this.client.from("mcp_meta").select("name").eq("name", name).single();
    if (!data) await this.createCollection(name);
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  applyCondition(q, c) {
    const path4 = `data->>${c.field}`;
    switch (c.op) {
      case "eq":
        return q.eq(path4, String(c.value));
      case "neq":
        return q.neq(path4, String(c.value));
      case "gt":
        return q.gt(path4, String(c.value));
      case "gte":
        return q.gte(path4, String(c.value));
      case "lt":
        return q.lt(path4, String(c.value));
      case "lte":
        return q.lte(path4, String(c.value));
      case "contains":
        return q.ilike(path4, `%${String(c.value)}%`);
      case "startsWith":
        return q.ilike(path4, `${String(c.value)}%`);
      case "in":
        return q.in(path4, c.value.map(String));
      default:
        return q;
    }
  }
};

// src/adapters/blob/LocalFsAdapter.ts
var import_fs2 = __toESM(require("fs"));
var import_path3 = __toESM(require("path"));
var LocalFsAdapter = class {
  rootDir;
  indexPath;
  index = /* @__PURE__ */ new Map();
  constructor(rootDir) {
    this.rootDir = rootDir;
    this.indexPath = import_path3.default.join(rootDir, "_index.json");
  }
  async connect() {
    import_fs2.default.mkdirSync(this.rootDir, { recursive: true });
    this.loadIndex();
  }
  async disconnect() {
    this.saveIndex();
  }
  async upload(storagePath, data, contentType) {
    const safe = storagePath.replace(/\.\.\//g, "").replace(/^\//, "");
    const fileId = safe;
    const abs = import_path3.default.join(this.rootDir, safe);
    import_fs2.default.mkdirSync(import_path3.default.dirname(abs), { recursive: true });
    import_fs2.default.writeFileSync(abs, data);
    const entry = {
      fileId,
      storagePath: safe,
      contentType,
      size: data.length,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    this.index.set(fileId, entry);
    this.saveIndex();
    return fileId;
  }
  async download(fileId) {
    const entry = this.index.get(fileId);
    if (!entry) throw new Error(`File not found: ${fileId}`);
    const abs = import_path3.default.join(this.rootDir, entry.storagePath);
    if (!import_fs2.default.existsSync(abs)) {
      throw new Error(`File "${fileId}" is indexed but missing on disk: ${abs}`);
    }
    return import_fs2.default.readFileSync(abs);
  }
  async delete(fileId) {
    const entry = this.index.get(fileId);
    if (!entry) throw new Error(`File not found: ${fileId}`);
    const abs = import_path3.default.join(this.rootDir, entry.storagePath);
    if (import_fs2.default.existsSync(abs)) import_fs2.default.unlinkSync(abs);
    this.index.delete(fileId);
    this.saveIndex();
  }
  async list(prefix) {
    const entries = [...this.index.values()];
    const filtered = prefix ? entries.filter((e) => e.storagePath.startsWith(prefix)) : entries;
    return filtered.map((e) => ({
      fileId: e.fileId,
      path: e.storagePath,
      contentType: e.contentType,
      size: e.size,
      createdAt: e.createdAt
    }));
  }
  async getSignedUrl(fileId, _expiresInSec) {
    const entry = this.index.get(fileId);
    if (!entry) throw new Error(`File not found: ${fileId}`);
    return `file://${import_path3.default.resolve(this.rootDir, entry.storagePath)}`;
  }
  // ── Private helpers ────────────────────────────────────────────────────────
  loadIndex() {
    if (!import_fs2.default.existsSync(this.indexPath)) return;
    try {
      const raw = import_fs2.default.readFileSync(this.indexPath, "utf8");
      const entries = JSON.parse(raw);
      this.index = new Map(entries.map((e) => [e.fileId, e]));
    } catch {
      this.index = /* @__PURE__ */ new Map();
    }
  }
  saveIndex() {
    const entries = [...this.index.values()];
    import_fs2.default.writeFileSync(this.indexPath, JSON.stringify(entries, null, 2), "utf8");
  }
};

// src/adapters/blob/S3Adapter.ts
var import_client_s3 = require("@aws-sdk/client-s3");
var import_s3_request_presigner = require("@aws-sdk/s3-request-presigner");
var S3Adapter = class {
  client;
  config;
  constructor(config) {
    this.config = config;
  }
  async connect() {
    this.client = new import_client_s3.S3Client({
      region: this.config.region,
      credentials: {
        accessKeyId: this.config.accessKeyId,
        secretAccessKey: this.config.secretAccessKey
      },
      ...this.config.endpoint ? { endpoint: this.config.endpoint } : {},
      forcePathStyle: this.config.forcePathStyle ?? false
    });
    try {
      await this.client.send(
        new import_client_s3.ListObjectsV2Command({ Bucket: this.config.bucket, MaxKeys: 1 })
      );
    } catch (err3) {
      throw new Error(
        `S3 connection check failed for bucket "${this.config.bucket}": ${err3 instanceof Error ? err3.message : String(err3)}`
      );
    }
  }
  async disconnect() {
    this.client.destroy();
  }
  async upload(storagePath, data, contentType) {
    const key = storagePath.replace(/^\//, "");
    await this.client.send(
      new import_client_s3.PutObjectCommand({
        Bucket: this.config.bucket,
        Key: key,
        Body: data,
        ContentType: contentType,
        ContentLength: data.length
      })
    );
    return key;
  }
  async download(fileId) {
    const { Body } = await this.client.send(
      new import_client_s3.GetObjectCommand({ Bucket: this.config.bucket, Key: fileId })
    );
    if (!Body) throw new Error(`Empty response for key "${fileId}"`);
    const chunks = [];
    for await (const chunk of Body) {
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }
  async delete(fileId) {
    await this.client.send(
      new import_client_s3.DeleteObjectCommand({ Bucket: this.config.bucket, Key: fileId })
    );
  }
  async list(prefix) {
    const results = [];
    let continuationToken;
    do {
      const resp = await this.client.send(
        new import_client_s3.ListObjectsV2Command({
          Bucket: this.config.bucket,
          Prefix: prefix,
          MaxKeys: 1e3,
          ContinuationToken: continuationToken
        })
      );
      for (const obj of resp.Contents ?? []) {
        if (!obj.Key) continue;
        let contentType = "application/octet-stream";
        try {
          const head = await this.client.send(
            new import_client_s3.HeadObjectCommand({ Bucket: this.config.bucket, Key: obj.Key })
          );
          contentType = head.ContentType ?? contentType;
        } catch {
        }
        results.push({
          fileId: obj.Key,
          path: obj.Key,
          contentType,
          size: obj.Size ?? 0,
          createdAt: obj.LastModified?.toISOString() ?? (/* @__PURE__ */ new Date()).toISOString()
        });
      }
      continuationToken = resp.NextContinuationToken;
    } while (continuationToken);
    return results;
  }
  async getSignedUrl(fileId, expiresInSec) {
    const command = new import_client_s3.GetObjectCommand({
      Bucket: this.config.bucket,
      Key: fileId
    });
    return (0, import_s3_request_presigner.getSignedUrl)(this.client, command, { expiresIn: expiresInSec });
  }
};

// src/tools/db.ts
var import_zod2 = require("zod");
function ok(data) {
  return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
}
function err(msg) {
  return {
    content: [{ type: "text", text: JSON.stringify({ error: msg }) }],
    isError: true
  };
}
function tryAudit(adapter, entry) {
  if (typeof adapter.auditLog === "function") {
    adapter.auditLog(entry);
  }
}
var ConditionSchema = import_zod2.z.object({
  field: import_zod2.z.string().min(1),
  op: import_zod2.z.enum(["eq", "neq", "gt", "gte", "lt", "lte", "contains", "startsWith", "in"]),
  value: import_zod2.z.unknown()
});
function registerDbTools(server, adapter, cfg) {
  const readOnly = cfg.READ_ONLY;
  server.tool(
    "db_list_collections",
    "List all existing collections (tables/namespaces) in the database.",
    {},
    async () => {
      try {
        const names = await adapter.listCollections();
        return ok({ collections: names, count: names.length });
      } catch (e) {
        return err(String(e));
      }
    }
  );
  server.tool(
    "db_create_collection",
    readOnly ? "[DISABLED \u2014 server is in read-only mode]" : "Create a new collection (table/namespace). Idempotent \u2014 safe to call even if the collection already exists. Provide an optional schemaHint object mapping field names to types (e.g. { title: 'string', done: 'boolean' }) to help adapters that support typed columns.",
    {
      name: import_zod2.z.string().min(1).max(64).regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/, "Name must be alphanumeric/underscores, not start with a digit").describe("Collection name"),
      schemaHint: import_zod2.z.record(import_zod2.z.string(), import_zod2.z.string()).optional().describe("Optional map of field names to JS types (string | number | boolean | object)")
    },
    async ({ name, schemaHint }) => {
      if (readOnly) return err("Server is in read-only mode.");
      try {
        await adapter.createCollection(name, schemaHint);
        tryAudit(adapter, { tool: "db_create_collection", collection: name, summary: `created collection "${name}"` });
        return ok({ ok: true, collection: name });
      } catch (e) {
        return err(String(e));
      }
    }
  );
  server.tool(
    "db_insert",
    readOnly ? "[DISABLED \u2014 server is in read-only mode]" : "Insert a new record into a collection. The adapter assigns a UUID id and sets createdAt/updatedAt automatically. Returns the new record id.",
    {
      collection: import_zod2.z.string().min(1).describe("Target collection name"),
      data: import_zod2.z.record(import_zod2.z.string(), import_zod2.z.unknown()).describe("Key-value record to store. Any JSON-serialisable object.")
    },
    async ({ collection, data }) => {
      if (readOnly) return err("Server is in read-only mode.");
      try {
        const id = await adapter.insert(collection, data);
        tryAudit(adapter, { tool: "db_insert", collection, recordId: id, summary: `inserted record ${id} into "${collection}"` });
        return ok({ ok: true, id, collection });
      } catch (e) {
        return err(String(e));
      }
    }
  );
  server.tool(
    "db_query",
    "Query records from a collection. Supports field-level conditions, full-text search, sorting, limit, and offset. Returns an array of records each with an id, createdAt, updatedAt, and all stored fields.",
    {
      collection: import_zod2.z.string().min(1).describe("Collection to query"),
      conditions: import_zod2.z.array(ConditionSchema).optional().describe(
        "Array of field-level filter conditions. Each has: field (string), op (eq|neq|gt|gte|lt|lte|contains|startsWith|in), value."
      ),
      search: import_zod2.z.string().optional().describe("Full-text search string \u2014 matches anywhere in the record data"),
      sort: import_zod2.z.object({
        field: import_zod2.z.string().describe("Field name to sort by, or 'createdAt'/'updatedAt'"),
        direction: import_zod2.z.enum(["asc", "desc"]).default("desc")
      }).optional().describe("Sort configuration"),
      limit: import_zod2.z.number().int().min(1).max(1e3).default(50).describe("Max records to return (default 50)"),
      offset: import_zod2.z.number().int().min(0).default(0).describe("Pagination offset")
    },
    async ({ collection, conditions, search, sort, limit, offset }) => {
      try {
        const records = await adapter.query(collection, {
          conditions,
          search,
          sort,
          limit,
          offset
        });
        return ok({ records, count: records.length, collection });
      } catch (e) {
        return err(String(e));
      }
    }
  );
  server.tool(
    "db_update",
    readOnly ? "[DISABLED \u2014 server is in read-only mode]" : "Partially update an existing record by id. Only the fields you supply are changed \u2014 other fields are preserved. updatedAt is set automatically.",
    {
      collection: import_zod2.z.string().min(1).describe("Collection containing the record"),
      id: import_zod2.z.string().uuid().describe("Record id (UUID)"),
      patch: import_zod2.z.record(import_zod2.z.string(), import_zod2.z.unknown()).describe("Fields to update (partial patch)")
    },
    async ({ collection, id, patch }) => {
      if (readOnly) return err("Server is in read-only mode.");
      try {
        await adapter.update(collection, id, patch);
        tryAudit(adapter, { tool: "db_update", collection, recordId: id, summary: `updated record ${id} in "${collection}"` });
        return ok({ ok: true, id, collection });
      } catch (e) {
        return err(String(e));
      }
    }
  );
  server.tool(
    "db_delete",
    readOnly ? "[DISABLED \u2014 server is in read-only mode]" : "Hard-delete a record by id from a collection. This is permanent \u2014 use with care.",
    {
      collection: import_zod2.z.string().min(1).describe("Collection containing the record"),
      id: import_zod2.z.string().uuid().describe("Record id (UUID) to delete")
    },
    async ({ collection, id }) => {
      if (readOnly) return err("Server is in read-only mode.");
      try {
        await adapter.delete(collection, id);
        tryAudit(adapter, { tool: "db_delete", collection, recordId: id, summary: `deleted record ${id} from "${collection}"` });
        return ok({ ok: true, id, collection, deleted: true });
      } catch (e) {
        return err(String(e));
      }
    }
  );
  server.tool(
    "db_get_schema",
    "Return the known schema (field \u2192 type map) for a collection. For SQLite the schema is inferred from stored records; for typed backends it reflects the declared types.",
    {
      collection: import_zod2.z.string().min(1).describe("Collection name")
    },
    async ({ collection }) => {
      try {
        const schema = await adapter.getSchema(collection);
        return ok({ collection, schema });
      } catch (e) {
        return err(String(e));
      }
    }
  );
  server.tool(
    "save_note",
    readOnly ? "[DISABLED \u2014 server is in read-only mode]" : "Convenience wrapper: quickly save a text note with optional tags. Notes are stored in the built-in 'notes' collection. Returns the note id.",
    {
      title: import_zod2.z.string().min(1).max(512).describe("Note title"),
      content: import_zod2.z.string().describe("Note body (markdown supported)"),
      tags: import_zod2.z.array(import_zod2.z.string()).optional().describe("Optional tags / categories for the note")
    },
    async ({ title, content, tags }) => {
      if (readOnly) return err("Server is in read-only mode.");
      try {
        await adapter.createCollection("notes");
        const id = await adapter.insert("notes", {
          title,
          content,
          tags: tags ?? [],
          type: "note"
        });
        tryAudit(adapter, { tool: "save_note", collection: "notes", recordId: id, summary: `saved note "${title}"` });
        return ok({ ok: true, id, collection: "notes", title });
      } catch (e) {
        return err(String(e));
      }
    }
  );
  server.tool(
    "search_notes",
    "Convenience wrapper: search notes by text and/or tags. Returns matching notes from the built-in 'notes' collection.",
    {
      query: import_zod2.z.string().optional().describe("Full-text search string"),
      tags: import_zod2.z.array(import_zod2.z.string()).optional().describe("Filter by tags (any match)"),
      limit: import_zod2.z.number().int().min(1).max(200).default(20).describe("Max results")
    },
    async ({ query, tags, limit }) => {
      try {
        const conditions = tags && tags.length > 0 ? [{ field: "tags", op: "contains", value: tags[0] }] : void 0;
        const records = await adapter.query("notes", {
          conditions,
          search: query,
          limit,
          sort: { field: "updatedAt", direction: "desc" }
        });
        return ok({ notes: records, count: records.length });
      } catch (e) {
        return ok({ notes: [], count: 0 });
      }
    }
  );
  server.tool(
    "test_connection",
    "Verify that the current data backend is reachable and operational. Returns backend type and collection count.",
    {},
    async () => {
      try {
        const collections = await adapter.listCollections();
        return ok({
          ok: true,
          backend: cfg.DATA_BACKEND,
          collectionsCount: collections.length,
          readOnly: cfg.READ_ONLY
        });
      } catch (e) {
        return err(`Connection test failed: ${String(e)}`);
      }
    }
  );
}

// src/tools/files.ts
var import_zod3 = require("zod");
function ok2(data) {
  return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
}
function err2(msg) {
  return {
    content: [{ type: "text", text: JSON.stringify({ error: msg }) }],
    isError: true
  };
}
function tryAudit2(dataAdapter, entry) {
  if (typeof dataAdapter.auditLog === "function") {
    dataAdapter.auditLog(entry);
  }
}
var MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
function registerFileTools(server, blob, data, cfg) {
  const readOnly = cfg.READ_ONLY;
  server.tool(
    "upload_file",
    readOnly ? "[DISABLED \u2014 server is in read-only mode]" : "Upload a file (note, image, zip, etc.) to configured blob storage. Pass the file content as a base64-encoded string. Returns the fileId to use for subsequent operations.",
    {
      path: import_zod3.z.string().min(1).max(512).describe(
        "Storage path / key for the file, e.g. 'notes/2024-01-15.md' or 'images/screenshot.png'"
      ),
      contentBase64: import_zod3.z.string().describe("File contents encoded as a base64 string"),
      contentType: import_zod3.z.string().default("application/octet-stream").describe("MIME type, e.g. 'text/markdown', 'image/png', 'application/zip'")
    },
    async ({ path: storagePath, contentBase64, contentType }) => {
      if (readOnly) return err2("Server is in read-only mode.");
      try {
        const buf = Buffer.from(contentBase64, "base64");
        if (buf.length > MAX_UPLOAD_BYTES) {
          return err2(`File too large: ${buf.length} bytes (limit ${MAX_UPLOAD_BYTES} bytes / 50 MB)`);
        }
        const fileId = await blob.upload(storagePath, buf, contentType);
        tryAudit2(data, { tool: "upload_file", fileId, summary: `uploaded file "${storagePath}"` });
        return ok2({ ok: true, fileId, path: storagePath, sizeBytes: buf.length });
      } catch (e) {
        return err2(String(e));
      }
    }
  );
  server.tool(
    "upload_local_file",
    readOnly ? "[DISABLED \u2014 server is in read-only mode]" : "Upload a file directly from local disk path into blob storage (e.g. Storj S3 / local storage). Avoids needing base64 encoding in tool arguments.",
    {
      localFilePath: import_zod3.z.string().min(1).describe("Absolute or relative path to the local file on disk"),
      storagePath: import_zod3.z.string().min(1).max(512).describe("Target storage path / key in blob storage, e.g. 'reports/report.pdf'"),
      contentType: import_zod3.z.string().default("application/octet-stream").describe("MIME type, e.g. 'application/pdf', 'image/png'")
    },
    async ({ localFilePath, storagePath, contentType }) => {
      if (readOnly) return err2("Server is in read-only mode.");
      try {
        const fs3 = await import("fs/promises");
        const pathModule = await import("path");
        const resolvedPath = pathModule.resolve(localFilePath);
        const buf = await fs3.readFile(resolvedPath);
        if (buf.length > MAX_UPLOAD_BYTES) {
          return err2(`File too large: ${buf.length} bytes (limit ${MAX_UPLOAD_BYTES} bytes / 50 MB)`);
        }
        const fileId = await blob.upload(storagePath, buf, contentType);
        tryAudit2(data, { tool: "upload_local_file", fileId, summary: `uploaded local file "${resolvedPath}" to "${storagePath}"` });
        return ok2({ ok: true, fileId, path: storagePath, sizeBytes: buf.length });
      } catch (e) {
        return err2(String(e));
      }
    }
  );
  server.tool(
    "download_file",
    "Download a stored file by its fileId. Returns the file contents as a base64-encoded string and its MIME type.",
    {
      fileId: import_zod3.z.string().min(1).describe("File id returned by upload_file or list_files")
    },
    async ({ fileId }) => {
      try {
        const buf = await blob.download(fileId);
        return ok2({
          ok: true,
          fileId,
          contentBase64: buf.toString("base64"),
          sizeBytes: buf.length
        });
      } catch (e) {
        return err2(String(e));
      }
    }
  );
  server.tool(
    "list_files",
    "List stored files. Optionally filter by a path prefix (e.g. 'notes/' to list only notes). Returns fileId, path, contentType, size, and createdAt for each file.",
    {
      prefix: import_zod3.z.string().optional().describe("Optional path prefix to filter results, e.g. 'images/'")
    },
    async ({ prefix }) => {
      try {
        const files = await blob.list(prefix);
        return ok2({ files, count: files.length });
      } catch (e) {
        return err2(String(e));
      }
    }
  );
  server.tool(
    "delete_file",
    readOnly ? "[DISABLED \u2014 server is in read-only mode]" : "Permanently delete a stored file by its fileId. This is irreversible.",
    {
      fileId: import_zod3.z.string().min(1).describe("File id to delete")
    },
    async ({ fileId }) => {
      if (readOnly) return err2("Server is in read-only mode.");
      try {
        await blob.delete(fileId);
        tryAudit2(data, { tool: "delete_file", fileId, summary: `deleted file "${fileId}"` });
        return ok2({ ok: true, fileId, deleted: true });
      } catch (e) {
        return err2(String(e));
      }
    }
  );
  server.tool(
    "get_file_url",
    "Get a temporary signed URL for a stored file. The URL expires after the specified number of seconds (default 3600 = 1 hour). For local-fs storage this returns a file:// URI.",
    {
      fileId: import_zod3.z.string().min(1).describe("File id to generate a URL for"),
      expiresInSec: import_zod3.z.number().int().min(60).max(604800).default(3600).describe("URL expiry in seconds (60\u2013604800, default 3600 = 1 hour)")
    },
    async ({ fileId, expiresInSec }) => {
      try {
        const url = await blob.getSignedUrl(fileId, expiresInSec);
        const expiresAt = new Date(Date.now() + expiresInSec * 1e3).toISOString();
        return ok2({ ok: true, fileId, url, expiresAt, expiresInSec });
      } catch (e) {
        return err2(String(e));
      }
    }
  );
  server.tool(
    "set_active_backend",
    "Admin tool: report the currently active data and blob backends. Switching backends at runtime is not supported \u2014 restart the server with different env vars to change backends. This tool is informational only.",
    {},
    async () => {
      return ok2({
        dataBackend: cfg.DATA_BACKEND,
        blobBackend: cfg.BLOB_BACKEND,
        readOnly: cfg.READ_ONLY,
        note: "To switch backends, set the appropriate env vars and restart the server.",
        dataConfig: cfg.DATA_BACKEND === "sqlite" ? { path: cfg.SQLITE_PATH } : { url: cfg.SUPABASE_URL ? cfg.SUPABASE_URL.replace(/key=.*/i, "key=***") : void 0 },
        blobConfig: cfg.BLOB_BACKEND === "local" ? { path: cfg.LOCAL_STORAGE_PATH } : { bucket: cfg.S3_BUCKET, region: cfg.S3_REGION, endpoint: cfg.S3_ENDPOINT }
      });
    }
  );
}

// src/server.ts
async function main() {
  let cfg;
  try {
    cfg = loadConfig();
  } catch (e) {
    process.stderr.write(`[mcp-memory] Config error: ${String(e)}
`);
    process.exit(1);
  }
  let dataAdapter;
  if (cfg.DATA_BACKEND === "supabase") {
    dataAdapter = new SupabaseAdapter(cfg.SUPABASE_URL, cfg.SUPABASE_KEY);
  } else {
    dataAdapter = new SQLiteAdapter(cfg.SQLITE_PATH);
  }
  let blobAdapter;
  if (cfg.BLOB_BACKEND === "s3") {
    blobAdapter = new S3Adapter({
      bucket: cfg.S3_BUCKET,
      region: cfg.S3_REGION,
      accessKeyId: cfg.S3_ACCESS_KEY_ID,
      secretAccessKey: cfg.S3_SECRET_ACCESS_KEY,
      endpoint: cfg.S3_ENDPOINT,
      forcePathStyle: cfg.S3_FORCE_PATH_STYLE
    });
  } else {
    blobAdapter = new LocalFsAdapter(cfg.LOCAL_STORAGE_PATH);
  }
  try {
    await dataAdapter.connect();
    await blobAdapter.connect();
  } catch (e) {
    process.stderr.write(`[mcp-memory] Adapter init failed: ${String(e)}
`);
    process.exit(1);
  }
  const server = new import_mcp.McpServer({
    name: "mcp-memory",
    version: "0.1.0"
  });
  registerDbTools(server, dataAdapter, cfg);
  registerFileTools(server, blobAdapter, dataAdapter, cfg);
  if (cfg.MCP_TRANSPORT === "http") {
    await startHttpTransport(server, cfg.MCP_PORT);
  } else {
    await startStdioTransport(server);
  }
  const shutdown = async () => {
    process.stderr.write("[mcp-memory] Shutting down...\n");
    await dataAdapter.disconnect();
    await blobAdapter.disconnect();
    process.exit(0);
  };
  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());
}
async function startStdioTransport(server) {
  const transport = new import_stdio.StdioServerTransport();
  await server.connect(transport);
  process.stderr.write("[mcp-memory] Ready (stdio transport)\n");
}
async function startHttpTransport(server, port) {
  const transports = /* @__PURE__ */ new Map();
  const httpServer = import_http.default.createServer(async (req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "POST, GET, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, mcp-session-id");
    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }
    if (req.url !== "/mcp") {
      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Not found. Use POST /mcp" }));
      return;
    }
    if (req.method === "POST") {
      const sessionId = req.headers["mcp-session-id"];
      let transport;
      if (sessionId && transports.has(sessionId)) {
        transport = transports.get(sessionId);
      } else {
        transport = new import_streamableHttp.StreamableHTTPServerTransport({
          sessionIdGenerator: () => Math.random().toString(36).slice(2),
          onsessioninitialized: (id) => {
            transports.set(id, transport);
          }
        });
        transport.onclose = () => {
          if (transport.sessionId) transports.delete(transport.sessionId);
        };
        await server.connect(transport);
      }
      await transport.handleRequest(req, res);
      return;
    }
    if (req.method === "GET" || req.method === "DELETE") {
      const sessionId = req.headers["mcp-session-id"];
      if (!sessionId || !transports.has(sessionId)) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Invalid or missing session id" }));
        return;
      }
      await transports.get(sessionId).handleRequest(req, res);
      return;
    }
    res.writeHead(405);
    res.end();
  });
  httpServer.listen(port, () => {
    process.stderr.write(
      `[mcp-memory] Ready (HTTP transport) \u2014 listening on port ${port}
`
    );
  });
}
main().catch((e) => {
  process.stderr.write(`[mcp-memory] Fatal: ${String(e)}
`);
  process.exit(1);
});
