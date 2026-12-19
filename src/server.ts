#!/usr/bin/env node
// src/server.ts — Paperless-ngx MCP server with Streamable HTTP transport.
// Implements MCP spec 2026-07-28 with dual-era support (modern + legacy clients).
// Binds 0.0.0.0:3002 (configurable via PORT env). Accessible from local network
// and via Cloudflare Tunnel + Access for external access with OAuth/DCR.
//
// Architecture:
//   ChatGPT → Cloudflare Access (OAuth/DCR) → Tunnel → this server (0.0.0.0:3002)
//   Local network → this server (0.0.0.0:3002)
//   This server → Paperless-ngx API (token auth via PAPERLESS_API_TOKEN)
//
// The server does NOT validate OAuth tokens — Cloudflare Access handles authentication.
// Requests reaching this server are already authenticated.

import http from "node:http";
import net from "node:net";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { toNodeHandler } from "@modelcontextprotocol/node";
import { createMcpServerInstance } from "./mcp-envelope.js";
import { PaperlessClient } from "./paperless-client.js";
import { createToolHandler } from "./tools/handlers.js";

// ── Configuration ────────────────────────────────────────────────────────────

const BIND = "0.0.0.0";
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

// ── Server Startup ───────────────────────────────────────────────────────────

async function main(): Promise<void> {
  const config = getConfig();
  const client = new PaperlessClient({
    url: config.paperlessUrl,
    token: config.paperlessToken,
  });
  const call = createToolHandler(client);
  let boundPort = config.port;

  // Create the MCP handler with dual-era support (2026-07-28 + legacy).
  // The factory creates a fresh McpServer per request (stateless).
  const mcpHandler = createMcpHandler(() => createMcpServerInstance(call));
  const nodeHandler = toNodeHandler(mcpHandler);

  const httpServer = http.createServer(async (req, res) => {
    req.on("error", () => { /* client may vanish mid-request */ });
    res.on("error", () => { /* sink */ });

    const url = new URL(req.url ?? "/", `http://127.0.0.1:${boundPort}`);

    // Health check endpoint
    if (url.pathname === "/health" && req.method === "GET") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ status: "ok", server: "paperless-mcp", version: "0.3.1" }));
      return;
    }

    // MCP endpoint — delegate to the SDK handler
    if (url.pathname === "/mcp") {
      try {
        await nodeHandler(req, res);
      } catch (e) {
        process.stderr.write(`paperless-mcp: handler error (sunk): ${e instanceof Error ? e.message : String(e)}\n`);
        if (!res.headersSent) {
          res.writeHead(500);
          res.end();
        }
      }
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
    console.log(`paperless-mcp: Protocol: MCP 2026-07-28 (dual-era: modern + legacy)`);
  });

  // Graceful shutdown
  const shutdown = (): void => {
    console.log("paperless-mcp: shutting down...");
    httpServer.close(() => {
      void mcpHandler.close().then(() => process.exit(0));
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
