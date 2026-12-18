// src/types.ts — Shared type definitions for the Paperless MCP server.

export type ToolSchema = {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations?: {
    readOnlyHint: boolean;
    destructiveHint: boolean;
    openWorldHint: boolean;
  };
};
