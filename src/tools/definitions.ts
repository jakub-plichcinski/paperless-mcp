// src/tools/definitions.ts — MCP tool schemas for Paperless-ngx operations.
// Verb-first naming convention: list_*, get_*, search_*, create_*, update_*, upload_*.
// No delete operations (by design). Tool annotations guide client UX.

import type { ToolSchema } from "../types.js";

export const TOOLS: ToolSchema[] = [
  // ── Documents ────────────────────────────────────────────────────────────
  {
    name: "search_documents",
    description:
      "Search documents using Paperless full-text index. Supports query syntax (mode=query), plain text (mode=text), or title-only (mode=title). Returns paginated results with id, title, correspondent, type, tags, dates.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Search query (full-text syntax when mode=query)" },
        mode: { type: "string", enum: ["query", "text", "title"], description: "Search mode: query (advanced, default), text (plain words), title (title only)" },
        tags: { type: "array", items: { type: "number" }, description: "Filter: require all these tag IDs" },
        correspondent: { type: "number", description: "Filter by correspondent ID" },
        documentType: { type: "number", description: "Filter by document type ID" },
        ordering: { type: "string", description: "Sort field (e.g. created, -created, title, -title)" },
        page: { type: "number", description: "Page number (default 1)" },
        pageSize: { type: "number", description: "Results per page (default 25)" },
      },
    },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: true },
  },
  {
    name: "list_documents",
    description:
      "List documents with optional pagination and ordering. Returns all documents or a page. Use search_documents for full-text search; this does substring matching on titles.",
    inputSchema: {
      type: "object",
      properties: {
        page: { type: "number", description: "Page number (default 1)" },
        pageSize: { type: "number", description: "Results per page (default 25)" },
        ordering: { type: "string", description: "Sort field (e.g. -created for newest first)" },
      },
    },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
  {
    name: "get_document",
    description:
      "Get full metadata for a single document: title, correspondent, document type, tags, dates, custom fields, file names.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "number", description: "Document ID" },
      },
      required: ["id"],
    },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
  {
    name: "get_document_content",
    description:
      "Get the extracted text content of a document. Supports pagination via max_chars and offset for large documents. Reports total_chars and whether the result was truncated.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "number", description: "Document ID" },
        maxChars: { type: "number", description: "Maximum characters to return" },
        offset: { type: "number", description: "Character offset to start from" },
      },
      required: ["id"],
    },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
  {
    name: "upload_document",
    description:
      "Upload a new document to Paperless. File can be base64-encoded content or a filename. Returns a task_id for tracking consumption (OCR + indexing). Optional metadata: title, correspondent, document_type, tags, created date.",
    inputSchema: {
      type: "object",
      properties: {
        file: { type: "string", description: "Base64-encoded file content" },
        filename: { type: "string", description: "Original filename (including extension)" },
        title: { type: "string", description: "Document title (optional; Paperless derives from filename if omitted)" },
        created: { type: "string", description: "Document creation date (ISO 8601, e.g. 2024-01-15)" },
        correspondent: { type: "number", description: "Correspondent ID" },
        documentType: { type: "number", description: "Document type ID" },
        tags: { type: "array", items: { type: "number" }, description: "Tag IDs to assign" },
        archiveSerialNumber: { type: "number", description: "Archive serial number" },
      },
      required: ["file", "filename"],
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
  },
  {
    name: "update_document",
    description:
      "Update document metadata. All fields optional — only provided fields are changed. Use addTags/removeTags to adjust tags incrementally, or tags to replace the full list.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "number", description: "Document ID" },
        title: { type: "string", description: "New title" },
        correspondent: { type: "number", description: "New correspondent ID (null to clear)" },
        documentType: { type: "number", description: "New document type ID (null to clear)" },
        tags: { type: "array", items: { type: "number" }, description: "Replace entire tag list" },
        addTags: { type: "array", items: { type: "number" }, description: "Add these tags (incremental)" },
        removeTags: { type: "array", items: { type: "number" }, description: "Remove these tags (incremental)" },
        storagePath: { type: "number", description: "New storage path ID (null to clear)" },
        created: { type: "string", description: "New creation date (ISO 8601)" },
        archiveSerialNumber: { type: "number", description: "New archive serial number (null to clear)" },
      },
      required: ["id"],
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  },
  // ── Tags ─────────────────────────────────────────────────────────────────
  {
    name: "list_tags",
    description:
      "List all tags with optional pagination. Returns id, name, slug, colour, matching algorithm, inbox flag, and document count.",
    inputSchema: {
      type: "object",
      properties: {
        page: { type: "number", description: "Page number (default 1)" },
        pageSize: { type: "number", description: "Results per page (default 100)" },
      },
    },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
  {
    name: "create_tag",
    description:
      "Create a new tag. Name is required. Optional: match string, matching algorithm (0=None, 1=Any word, 2=All words, 3=Exact, 4=Regex, 5=Fuzzy, 6=Auto), inbox flag, colour (hex e.g. #a6cee3).",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", description: "Tag name" },
        match: { type: "string", description: "Match string for auto-assignment" },
        matchingAlgorithm: { type: "number", description: "0=None, 1=Any word, 2=All words, 3=Exact, 4=Regex, 5=Fuzzy, 6=Auto" },
        isInboxTag: { type: "boolean", description: "Whether this is an inbox tag" },
        colour: { type: "string", description: "Tag colour (hex, e.g. #a6cee3)" },
      },
      required: ["name"],
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  },
  // ── Correspondents ───────────────────────────────────────────────────────
  {
    name: "list_correspondents",
    description:
      "List all correspondents with optional pagination. Returns id, name, slug, matching info, and document count.",
    inputSchema: {
      type: "object",
      properties: {
        page: { type: "number", description: "Page number (default 1)" },
        pageSize: { type: "number", description: "Results per page (default 100)" },
      },
    },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
  {
    name: "create_correspondent",
    description:
      "Create a new correspondent (sender/source of documents). Name is required. Optional: match string and matching algorithm for auto-assignment.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", description: "Correspondent name" },
        match: { type: "string", description: "Match string for auto-assignment" },
        matchingAlgorithm: { type: "number", description: "0=None, 1=Any word, 2=All words, 3=Exact, 4=Regex, 5=Fuzzy, 6=Auto" },
      },
      required: ["name"],
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  },
  // ── Document Types ───────────────────────────────────────────────────────
  {
    name: "list_document_types",
    description:
      "List all document types with optional pagination. Returns id, name, slug, matching info, and document count.",
    inputSchema: {
      type: "object",
      properties: {
        page: { type: "number", description: "Page number (default 1)" },
        pageSize: { type: "number", description: "Results per page (default 100)" },
      },
    },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
  {
    name: "create_document_type",
    description:
      "Create a new document type. Name is required. Optional: match string and matching algorithm for auto-assignment.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", description: "Document type name" },
        match: { type: "string", description: "Match string for auto-assignment" },
        matchingAlgorithm: { type: "number", description: "0=None, 1=Any word, 2=All words, 3=Exact, 4=Regex, 5=Fuzzy, 6=Auto" },
      },
      required: ["name"],
    },
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  },
  // ── Filing Options ───────────────────────────────────────────────────────
  {
    name: "get_filing_options",
    description:
      "Get all available tags, correspondents, document types, storage paths, and custom fields in one call. Use this before filing documents to see what metadata values are available.",
    inputSchema: {
      type: "object",
      properties: {},
    },
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
];

export function listTools(): ToolSchema[] {
  return TOOLS;
}
