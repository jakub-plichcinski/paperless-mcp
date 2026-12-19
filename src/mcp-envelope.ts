// src/mcp-envelope.ts — MCP protocol envelope using the v2 SDK.
// Creates an McpServer and registers all Paperless-ngx tools.
// One McpServer per request (stateless, per the 2026-07-28 spec).

import { McpServer } from "@modelcontextprotocol/server";
import { registerAllTools } from "./tools/definitions.js";

export const MCP_SERVER_INFO = { name: "paperless-mcp", version: "0.2.0" } as const;

export type McpToolCall = (name: string, args: Record<string, unknown>) => string | Promise<string>;

/** Create a fresh McpServer with all tools registered.
 *  Called per-request by createMcpHandler for stateless operation. */
export function createMcpServerInstance(call: McpToolCall): McpServer {
  const server = new McpServer(MCP_SERVER_INFO, {
    capabilities: { tools: {} },
  });
  registerAllTools(server, call);
  return server;
}
