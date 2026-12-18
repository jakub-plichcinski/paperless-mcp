#!/usr/bin/env node
// src/server.ts — Paperless-ngx MCP server with streamable HTTP transport.
// Binds 127.0.0.1:3002 (configurable via PORT env). Cloudflare Tunnel + Access
// provides external access with OAuth/DCR for ChatGPT plugin compatibility.
//
// Architecture:
//   ChatGPT → Cloudflare Access (OAuth/DCR) → Tunnel → this server (127.0.0.1:3002)
//   This server → Paperless-ngx API (token auth via PAPERLESS_API_TOKEN)
//
// The server does NOT validate OAuth tokens — Cloudflare Access handles authentication.
// Requests reaching this server are already authenticated.

import http from "node:http";
import net from "node:net";
import { randomUUID } from "node:crypto";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import type { Server as McpServer } from "@modelcontextprotocol/sdk/server/index.js";
import { bindMcpServer } from "./mcp-envelope.js";
import { PaperlessClient } from "./paperless-client.js";
import { createToolHandler } from "./tools/handlers.js";

// ── Configuration ────────────────────────────────────────────────────────────

const BIND = "127.0.0.1";
const DEFAULT_PORT = 3002;

function getConfig(): { port: number; paperlessUrl: string; paperlessToken: string } {
  const port = parseInt(process.env["PORT"] ?? String(DEFAULT_PORT), 10);
  const paperlessUrl = process.env["PAPERLESS_URL"];
  const paperlessToken = process.env["PAPERLESS_API_TOKEN"];

  if (!paperlessUrl) {
    console.error("ERROR: PAPERLESS_URL environment variable is required");
    process.exit(1);
  }
  if (!paperlessToken) {
    console.error("ERROR: PAPERLESS_API_TOKEN environment variable is required");
    process.exit(1);
  }

  return { port, paperlessUrl, paperlessToken };
}

// ── HTTP Session Management ──────────────────────────────────────────────────

type ToolCall = (name: string, args: Record<string, unknown>) => Promise<string>;

interface HttpSession {
  server: McpServer;
  transport: StreamableHTTPServerTransport;
}

async function closeHttpSession(s: HttpSession): Promise<void> {
  try { await s.transport.close(); } catch { /* already closed */ }
  try { await s.server.close(); } catch { /* already closed */ }
}

/** Create a new per-session SDK server + transport.
 *  The SDK's StreamableHTTPServerTransport handles Node.js IncomingMessage/ServerResponse
 *  directly, including JSON-RPC framing, session management, and SSE/JSON responses. */
function newHttpSession(call: ToolCall, sessions: Map<string, HttpSession>): HttpSession {
  const server = bindMcpServer(call);
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: () => randomUUID(),
    enableJsonResponse: true,
    onsessioninitialized: (sessionId: string) => {
      sessions.set(sessionId, session);
    },
    onsessionclosed: (sessionId: string) => {
      sessions.delete(sessionId);
    },
  });
  transport.onerror = (e: Error) => {
    process.stderr.write(`paperless-mcp: transport error (sunk): ${e.message}\n`);
  };

  const session: HttpSession = { server, transport };
  void server.connect(transport);
  return session;
}

// ── Server Startup ───────────────────────────────────────────────────────────

async function main(): Promise<void> {
  const config = getConfig();
  const client = new PaperlessClient({
    url: config.paperlessUrl,
    token: config.paperlessToken,
  });
  const call = createToolHandler(client);
  const sessions = new Map<string, HttpSession>();
  let boundPort = config.port;

  const httpServer = http.createServer((req, res) => {
    req.on("error", () => { /* client may vanish mid-request */ });
    res.on("error", () => { /* sink */ });

    const url = new URL(req.url ?? "/", `http://127.0.0.1:${boundPort}`);

    // Health check endpoint
    if (url.pathname === "/health" && req.method === "GET") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ status: "ok", server: "paperless-mcp", version: "0.1.0" }));
      return;
    }

    // MCP endpoint routing
    if (url.pathname === "/mcp") {
      if (req.method === "GET") {
        // No SSE/server-push — clients use POST for all MCP operations
        res.writeHead(405);
        res.end();
        return;
      }

      if (req.method === "DELETE") {
        // Session close — delegate to SDK transport
        const sidHdr = req.headers["mcp-session-id"];
        const sid = typeof sidHdr === "string" ? sidHdr : undefined;
        if (sid !== undefined) {
          const dying = sessions.get(sid);
          if (dying !== undefined) {
            sessions.delete(sid);
            void closeHttpSession(dying);
          }
        }
        res.writeHead(200);
        res.end();
        return;
      }

      if (req.method !== "POST") {
        res.writeHead(405);
        res.end();
        return;
      }

      // POST /mcp — read body, parse JSON, dispatch to SDK transport
      let body = "";
      req.on("data", (d: Buffer) => { body += d.toString("utf8"); });
      req.on("end", () => {
        let parsed: unknown;
        try {
          parsed = JSON.parse(body);
        } catch {
          res.writeHead(400, { "content-type": "application/json" });
          res.end(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }));
          return;
        }

        if (typeof parsed !== "object" || parsed === null) {
          res.writeHead(400, { "content-type": "application/json" });
          res.end(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid request" } }));
          return;
        }

        const msg = parsed as Record<string, unknown>;
        const method = msg["method"];

        // Session gate: notifications/initialized arrives without session id after initialize.
        // The SDK transport handles session validation, but this notification is special —
        // it arrives right after initialize before the client has the session ID.
        const sidHdr = req.headers["mcp-session-id"];
        const sid = typeof sidHdr === "string" ? sidHdr : undefined;

        if (method === "notifications/initialized" && sid === undefined) {
          res.writeHead(202);
          res.end();
          return;
        }

        // Find existing session or create new one for initialize
        let session = sid !== undefined ? sessions.get(sid) : undefined;

        if (session === undefined) {
          if (method !== "initialize") {
            res.writeHead(400, { "content-type": "application/json" });
            res.end(JSON.stringify({
              jsonrpc: "2.0",
              id: msg["id"] ?? null,
              error: { code: -32600, message: "missing or invalid Mcp-Session-Id" },
            }));
            return;
          }
          // New session — create transport + server
          session = newHttpSession(call, sessions);
        }

        // Delegate to SDK transport — it handles the full MCP protocol lifecycle
        session.transport.handleRequest(req, res, parsed).catch((e) => {
          process.stderr.write(`paperless-mcp: request error (sunk): ${e instanceof Error ? e.message : String(e)}\n`);
          if (!res.headersSent) {
            res.writeHead(500);
            res.end();
          }
        });
      });

      return;
    }

    // 404 for anything else
    res.writeHead(404, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: "not found" }));
  });

  httpServer.on("error", (e: Error) => {
    console.error(`paperless-mcp: server error: ${e.message}`);
    process.exit(1);
  });

  httpServer.listen(config.port, BIND, () => {
    boundPort = (httpServer.address() as net.AddressInfo).port;
    console.log(`paperless-mcp: listening on ${BIND}:${boundPort}`);
    console.log(`paperless-mcp: Paperless-ngx API at ${config.paperlessUrl}`);
    console.log(`paperless-mcp: MCP endpoint: http://${BIND}:${boundPort}/mcp`);
  });

  // Graceful shutdown
  const shutdown = (): void => {
    console.log("paperless-mcp: shutting down...");
    httpServer.close(() => {
      const closeAll = async (): Promise<void> => {
        for (const s of [...sessions.values()]) await closeHttpSession(s);
        sessions.clear();
      };
      void closeAll().then(() => process.exit(0));
    });
    httpServer.closeAllConnections();
  };

  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

main().catch((e) => {
  console.error(`paperless-mcp: fatal: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
});
