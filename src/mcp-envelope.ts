// src/mcp-envelope.ts — MCP protocol envelope using the official SDK.
// Binds tool list + tool call handlers to an SDK Server instance.
// One Server per session (connect() rejects on a bound instance).

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { listTools } from "./tools/definitions.js";

export const MCP_SERVER_INFO = { name: "paperless-mcp", version: "0.1.0" } as const;

/** The Accept value the SDK Streamable-HTTP transport demands. */
export const MCP_ACCEPT = "application/json, text/event-stream";

export type McpToolCall = (name: string, args: Record<string, unknown>) => string | Promise<string>;

const errMsg = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** Create a fresh SDK Server bound to our tool list and call handler.
 *  One instance per session — Server is single-transport. */
export function bindMcpServer(call: McpToolCall): Server {
  const server = new Server(MCP_SERVER_INFO, {
    capabilities: { tools: {} },
  });

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: listTools(),
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: rawArgs } = request.params;
    const args = typeof rawArgs === "object" && rawArgs !== null ? (rawArgs as Record<string, unknown>) : {};
    let text: string;
    try {
      text = await call(name, args);
    } catch (e) {
      text = `error: ${errMsg(e)}`;
    }
    const isError = text.startsWith("error:");
    return {
      content: [{ type: "text", text }],
      ...(isError ? { isError: true } : {}),
    };
  });

  return server;
}
