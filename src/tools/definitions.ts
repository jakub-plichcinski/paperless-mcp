// src/tools/definitions.ts — MCP tool schemas for Paperless-ngx operations.
// Verb-first naming convention: list_*, get_*, search_*, create_*, update_*, upload_*.
// No delete operations (by design). Tool annotations guide client UX.
// Uses Zod v4 schemas for the v2 MCP SDK.

import { z } from "zod/v4";
import type { McpServer } from "@modelcontextprotocol/server";
import type { McpToolCall } from "../mcp-envelope.js";

const errMsg = (e: unknown): string => (e instanceof Error ? e.message : String(e));

// ── Zod Schemas ──────────────────────────────────────────────────────────────

const SearchDocumentsSchema = z.object({
  query: z.string().describe("Search query (full-text syntax when mode=query)").optional(),
  mode: z.enum(["query", "text", "title"]).describe("Search mode: query (advanced, default), text (plain words), title (title only)").optional(),
  tags: z.array(z.number()).describe("Filter: require all these tag IDs").optional(),
  correspondent: z.number().describe("Filter by correspondent ID").optional(),
  documentType: z.number().describe("Filter by document type ID").optional(),
  ordering: z.string().describe("Sort field (e.g. created, -created, title, -title)").optional(),
  page: z.number().describe("Page number (default 1)").optional(),
  pageSize: z.number().describe("Results per page (default 25)").optional(),
});

const ListDocumentsSchema = z.object({
  page: z.number().describe("Page number (default 1)").optional(),
  pageSize: z.number().describe("Results per page (default 25)").optional(),
  ordering: z.string().describe("Sort field (e.g. -created for newest first)").optional(),
});

const GetDocumentSchema = z.object({
  id: z.number().describe("Document ID"),
});

const GetDocumentContentSchema = z.object({
  id: z.number().describe("Document ID"),
  maxChars: z.number().describe("Maximum characters to return").optional(),
  offset: z.number().describe("Character offset to start from").optional(),
});

const UploadDocumentSchema = z.object({
  file: z.string().describe("Base64-encoded file content"),
  filename: z.string().describe("Original filename (including extension)"),
  title: z.string().describe("Document title (optional; Paperless derives from filename if omitted)").optional(),
  created: z.string().describe("Document creation date (ISO 8601, e.g. 2024-01-15)").optional(),
  correspondent: z.number().describe("Correspondent ID").optional(),
  documentType: z.number().describe("Document type ID").optional(),
  tags: z.array(z.number()).describe("Tag IDs to assign").optional(),
  archiveSerialNumber: z.number().describe("Archive serial number").optional(),
});

const UpdateDocumentSchema = z.object({
  id: z.number().describe("Document ID"),
  title: z.string().describe("New title").optional(),
  correspondent: z.number().nullable().describe("New correspondent ID (null to clear)").optional(),
  documentType: z.number().nullable().describe("New document type ID (null to clear)").optional(),
  tags: z.array(z.number()).describe("Replace entire tag list").optional(),
  addTags: z.array(z.number()).describe("Add these tags (incremental)").optional(),
  removeTags: z.array(z.number()).describe("Remove these tags (incremental)").optional(),
  storagePath: z.number().nullable().describe("New storage path ID (null to clear)").optional(),
  created: z.string().describe("New creation date (ISO 8601)").optional(),
  archiveSerialNumber: z.number().nullable().describe("New archive serial number (null to clear)").optional(),
  content: z.string().describe("Replace extracted OCR text content. Does not re-run OCR or update search index — use reprocess_documents for that.").optional(),
});

const GetDocumentFileSchema = z.object({
  id: z.number().describe("Document ID"),
  original: z.boolean().describe("Return original uploaded file instead of archive PDF").optional(),
  thumbnail: z.boolean().describe("Return thumbnail image (WebP) instead of PDF").optional(),
});

const ListTagsSchema = z.object({
  page: z.number().describe("Page number (default 1)").optional(),
  pageSize: z.number().describe("Results per page (default 100)").optional(),
});

const CreateTagSchema = z.object({
  name: z.string().describe("Tag name"),
  match: z.string().describe("Match string for auto-assignment").optional(),
  matchingAlgorithm: z.number().describe("0=None, 1=Any word, 2=All words, 3=Exact, 4=Regex, 5=Fuzzy, 6=Auto").optional(),
  isInboxTag: z.boolean().describe("Whether this is an inbox tag").optional(),
  colour: z.string().describe("Tag colour (hex, e.g. #a6cee3)").optional(),
});

const ListCorrespondentsSchema = z.object({
  page: z.number().describe("Page number (default 1)").optional(),
  pageSize: z.number().describe("Results per page (default 100)").optional(),
});

const CreateCorrespondentSchema = z.object({
  name: z.string().describe("Correspondent name"),
  match: z.string().describe("Match string for auto-assignment").optional(),
  matchingAlgorithm: z.number().describe("0=None, 1=Any word, 2=All words, 3=Exact, 4=Regex, 5=Fuzzy, 6=Auto").optional(),
});

const ListDocumentTypesSchema = z.object({
  page: z.number().describe("Page number (default 1)").optional(),
  pageSize: z.number().describe("Results per page (default 100)").optional(),
});

const CreateDocumentTypeSchema = z.object({
  name: z.string().describe("Document type name"),
  match: z.string().describe("Match string for auto-assignment").optional(),
  matchingAlgorithm: z.number().describe("0=None, 1=Any word, 2=All words, 3=Exact, 4=Regex, 5=Fuzzy, 6=Auto").optional(),
});

const GetFilingOptionsSchema = z.object({});

// ── New Tool Schemas ─────────────────────────────────────────────────────────

const BulkEditDocumentsSchema = z.object({
  documents: z.array(z.number()).describe("Array of document IDs to operate on"),
  method: z.enum([
    "set_tags", "add_tags", "remove_tags",
    "set_correspondent", "set_document_type", "set_storage_path",
    "set_custom_fields", "reprocess", "delete",
    "modify_tags", "modify_custom_fields",
    "run_workflow",
  ]).describe("Bulk operation method"),
  parameters: z.record(z.string(), z.unknown()).describe("Method-specific parameters (e.g. { tag: 1 } for set_correspondent, { tags: [1,2] } for set_tags, { workflow: 1 } for run_workflow)").optional(),
});

const ReprocessDocumentssSchema = z.object({
  documents: z.array(z.number()).describe("Array of document IDs to reprocess"),
  remoteOcr: z.boolean().describe("Use remote OCR service instead of local").optional(),
});

const ListClassificationSchema = z.object({
  type: z.enum(["tags", "correspondents", "document_types", "storage_paths"]).describe("Classification type to list"),
  page: z.number().describe("Page number (default 1)").optional(),
  pageSize: z.number().describe("Results per page (default 100)").optional(),
});

const CreateClassificationSchema = z.object({
  type: z.enum(["tags", "correspondents", "document_types", "storage_paths"]).describe("Classification type to create"),
  name: z.string().describe("Name of the classification item"),
  match: z.string().describe("Match string for auto-assignment").optional(),
  matchingAlgorithm: z.number().describe("0=None, 1=Any word, 2=All words, 3=Exact, 4=Regex, 5=Fuzzy, 6=Auto").optional(),
  colour: z.string().describe("Colour (hex, e.g. #a6cee3) — tags only").optional(),
  isInboxTag: z.boolean().describe("Whether this is an inbox tag — tags only").optional(),
});

const UpdateClassificationSchema = z.object({
  type: z.enum(["tags", "correspondents", "document_types", "storage_paths"]).describe("Classification type"),
  id: z.number().describe("ID of the item to update"),
  name: z.string().describe("New name").optional(),
  match: z.string().describe("New match string").optional(),
  matchingAlgorithm: z.number().describe("New matching algorithm").optional(),
  colour: z.string().describe("New colour — tags only").optional(),
  isInboxTag: z.boolean().describe("New inbox flag — tags only").optional(),
});

const ListCustomFieldsSchema = z.object({
  page: z.number().describe("Page number (default 1)").optional(),
  pageSize: z.number().describe("Results per page (default 100)").optional(),
});

const CreateCustomFieldSchema = z.object({
  name: z.string().describe("Field name"),
  dataType: z.enum(["string", "text", "date", "boolean", "integer", "float", "url", "json", "select"]).describe("Field data type"),
  extraData: z.record(z.string(), z.unknown()).describe("Extra configuration (e.g. select options)").optional(),
});

const ListWorkflowsSchema = z.object({
  page: z.number().describe("Page number (default 1)").optional(),
  pageSize: z.number().describe("Results per page (default 100)").optional(),
});

const GetWorkflowSchema = z.object({
  id: z.number().describe("Workflow ID"),
});

const UpdateWorkflowSchema = z.object({
  id: z.number().describe("Workflow ID"),
  name: z.string().describe("New workflow name").optional(),
  enabled: z.boolean().describe("Enable or disable the workflow").optional(),
  triggers: z.array(z.record(z.string(), z.unknown())).describe("Workflow triggers").optional(),
  actions: z.array(z.record(z.string(), z.unknown())).describe("Workflow actions").optional(),
});

const ListTasksSchema = z.object({
  page: z.number().describe("Page number (default 1)").optional(),
  pageSize: z.number().describe("Results per page (default 100)").optional(),
});

// ── Registration ─────────────────────────────────────────────────────────────

/** Register all Paperless-ngx tools on an McpServer. */
export function registerAllTools(server: McpServer, call: McpToolCall): void {
  // ── Documents ────────────────────────────────────────────────────────────

  server.registerTool("search_documents", {
    description: "Search documents using Paperless full-text index. Supports query syntax (mode=query), plain text (mode=text), or title-only (mode=title). Returns paginated results with id, title, correspondent, type, tags, dates.",
    inputSchema: SearchDocumentsSchema,
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: true },
  }, async (args) => {
    try {
      const text = await call("search_documents", args as Record<string, unknown>);
      return { content: [{ type: "text", text }] };
    } catch (e) {
      return { content: [{ type: "text", text: `error: ${errMsg(e)}` }], isError: true };
    }
  });

  server.registerTool("list_documents", {
    description: "List documents with optional pagination and ordering. Returns all documents or a page. Use search_documents for full-text search; this does substring matching on titles.",
    inputSchema: ListDocumentsSchema,
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  }, async (args) => {
    try {
      const text = await call("list_documents", args as Record<string, unknown>);
      return { content: [{ type: "text", text }] };
    } catch (e) {
      return { content: [{ type: "text", text: `error: ${errMsg(e)}` }], isError: true };
    }
  });

  server.registerTool("get_document", {
    description: "Get full metadata for a single document: title, correspondent, document type, tags, dates, custom fields, file names.",
    inputSchema: GetDocumentSchema,
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  }, async (args) => {
    try {
      const text = await call("get_document", args as Record<string, unknown>);
      return { content: [{ type: "text", text }] };
    } catch (e) {
      return { content: [{ type: "text", text: `error: ${errMsg(e)}` }], isError: true };
    }
  });

  server.registerTool("get_document_content", {
    description: "Get the extracted text content of a document. Supports pagination via max_chars and offset for large documents. Reports total_chars and whether the result was truncated.",
    inputSchema: GetDocumentContentSchema,
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  }, async (args) => {
    try {
      const text = await call("get_document_content", args as Record<string, unknown>);
      return { content: [{ type: "text", text }] };
    } catch (e) {
      return { content: [{ type: "text", text: `error: ${errMsg(e)}` }], isError: true };
    }
  });

  server.registerTool("upload_document", {
    description: "Upload a new document to Paperless. File can be base64-encoded content or a filename. Returns a task_id for tracking consumption (OCR + indexing). Optional metadata: title, correspondent, document_type, tags, created date.",
    inputSchema: UploadDocumentSchema,
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
  }, async (args) => {
    try {
      const text = await call("upload_document", args as Record<string, unknown>);
      return { content: [{ type: "text", text }] };
    } catch (e) {
      return { content: [{ type: "text", text: `error: ${errMsg(e)}` }], isError: true };
    }
  });

  server.registerTool("update_document", {
    description: "Update document metadata. All fields optional — only provided fields are changed. Use addTags/removeTags to adjust tags incrementally, or tags to replace the full list. Use content to replace extracted OCR text.",
    inputSchema: UpdateDocumentSchema,
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  }, async (args) => {
    try {
      const text = await call("update_document", args as Record<string, unknown>);
      return { content: [{ type: "text", text }] };
    } catch (e) {
      return { content: [{ type: "text", text: `error: ${errMsg(e)}` }], isError: true };
    }
  });

  server.registerTool("get_document_file", {
    description: "Download the file for a document. Returns base64-encoded content with mime type and filename. By default returns the archived PDF. Set original=true for the original uploaded file, or thumbnail=true for a WebP thumbnail image.",
    inputSchema: GetDocumentFileSchema,
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  }, async (args) => {
    try {
      const text = await call("get_document_file", args as Record<string, unknown>);
      return { content: [{ type: "text", text }] };
    } catch (e) {
      return { content: [{ type: "text", text: `error: ${errMsg(e)}` }], isError: true };
    }
  });

  // ── Tags ─────────────────────────────────────────────────────────────────

  server.registerTool("list_tags", {
    description: "DEPRECATED: Use list_classification(type=\"tags\") instead. List all tags with optional pagination. Returns id, name, slug, colour, matching algorithm, inbox flag, and document count.",
    inputSchema: ListTagsSchema,
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  }, async (args) => {
    try {
      const text = await call("list_tags", args as Record<string, unknown>);
      return { content: [{ type: "text", text }] };
    } catch (e) {
      return { content: [{ type: "text", text: `error: ${errMsg(e)}` }], isError: true };
    }
  });

  server.registerTool("create_tag", {
    description: "DEPRECATED: Use create_classification(type=\"tags\", ...) instead. Create a new tag. Name is required. Optional: match string, matching algorithm (0=None, 1=Any word, 2=All words, 3=Exact, 4=Regex, 5=Fuzzy, 6=Auto), inbox flag, colour (hex e.g. #a6cee3).",
    inputSchema: CreateTagSchema,
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  }, async (args) => {
    try {
      const text = await call("create_tag", args as Record<string, unknown>);
      return { content: [{ type: "text", text }] };
    } catch (e) {
      return { content: [{ type: "text", text: `error: ${errMsg(e)}` }], isError: true };
    }
  });

  // ── Correspondents ───────────────────────────────────────────────────────

  server.registerTool("list_correspondents", {
    description: "DEPRECATED: Use list_classification(type=\"correspondents\") instead. List all correspondents with optional pagination. Returns id, name, slug, matching info, and document count.",
    inputSchema: ListCorrespondentsSchema,
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  }, async (args) => {
    try {
      const text = await call("list_correspondents", args as Record<string, unknown>);
      return { content: [{ type: "text", text }] };
    } catch (e) {
      return { content: [{ type: "text", text: `error: ${errMsg(e)}` }], isError: true };
    }
  });

  server.registerTool("create_correspondent", {
    description: "DEPRECATED: Use create_classification(type=\"correspondents\", ...) instead. Create a new correspondent (sender/source of documents). Name is required. Optional: match string and matching algorithm for auto-assignment.",
    inputSchema: CreateCorrespondentSchema,
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  }, async (args) => {
    try {
      const text = await call("create_correspondent", args as Record<string, unknown>);
      return { content: [{ type: "text", text }] };
    } catch (e) {
      return { content: [{ type: "text", text: `error: ${errMsg(e)}` }], isError: true };
    }
  });

  // ── Document Types ───────────────────────────────────────────────────────

  server.registerTool("list_document_types", {
    description: "DEPRECATED: Use list_classification(type=\"document_types\") instead. List all document types with optional pagination. Returns id, name, slug, matching info, and document count.",
    inputSchema: ListDocumentTypesSchema,
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  }, async (args) => {
    try {
      const text = await call("list_document_types", args as Record<string, unknown>);
      return { content: [{ type: "text", text }] };
    } catch (e) {
      return { content: [{ type: "text", text: `error: ${errMsg(e)}` }], isError: true };
    }
  });

  server.registerTool("create_document_type", {
    description: "DEPRECATED: Use create_classification(type=\"document_types\", ...) instead. Create a new document type. Name is required. Optional: match string and matching algorithm for auto-assignment.",
    inputSchema: CreateDocumentTypeSchema,
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  }, async (args) => {
    try {
      const text = await call("create_document_type", args as Record<string, unknown>);
      return { content: [{ type: "text", text }] };
    } catch (e) {
      return { content: [{ type: "text", text: `error: ${errMsg(e)}` }], isError: true };
    }
  });

  // ── Filing Options ───────────────────────────────────────────────────────

  server.registerTool("get_filing_options", {
    description: "Get all available tags, correspondents, document types, storage paths, and custom fields in one call. Use this before filing documents to see what metadata values are available.",
    inputSchema: GetFilingOptionsSchema,
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  }, async () => {
    try {
      const text = await call("get_filing_options", {});
      return { content: [{ type: "text", text }] };
    } catch (e) {
      return { content: [{ type: "text", text: `error: ${errMsg(e)}` }], isError: true };
    }
  });

  // ── Bulk Operations ──────────────────────────────────────────────────────

  server.registerTool("bulk_edit_documents", {
    description: "Perform bulk operations on multiple documents. Methods: set_tags, add_tags, remove_tags, set_correspondent, set_document_type, set_storage_path, set_custom_fields, reprocess, delete, modify_tags, modify_custom_fields, run_workflow. Parameters vary by method (e.g. { tag: 1 } for set_correspondent, { tags: [1,2] } for set_tags, { workflow: 1 } for run_workflow).",
    inputSchema: BulkEditDocumentsSchema,
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  }, async (args) => {
    try {
      const text = await call("bulk_edit_documents", args as Record<string, unknown>);
      return { content: [{ type: "text", text }] };
    } catch (e) {
      return { content: [{ type: "text", text: `error: ${errMsg(e)}` }], isError: true };
    }
  });

  server.registerTool("reprocess_documents", {
    description: "Reprocess documents to re-run OCR and text extraction. Optionally use remote OCR service. Returns task IDs for tracking progress.",
    inputSchema: ReprocessDocumentssSchema,
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  }, async (args) => {
    try {
      const text = await call("reprocess_documents", args as Record<string, unknown>);
      return { content: [{ type: "text", text }] };
    } catch (e) {
      return { content: [{ type: "text", text: `error: ${errMsg(e)}` }], isError: true };
    }
  });

  // ── Classification Management ────────────────────────────────────────────

  server.registerTool("list_classification", {
    description: "List classification items: tags, correspondents, document_types, or storage_paths. Unified interface for all classification types.",
    inputSchema: ListClassificationSchema,
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  }, async (args) => {
    try {
      const text = await call("list_classification", args as Record<string, unknown>);
      return { content: [{ type: "text", text }] };
    } catch (e) {
      return { content: [{ type: "text", text: `error: ${errMsg(e)}` }], isError: true };
    }
  });

  server.registerTool("create_classification", {
    description: "Create a new classification item (tag, correspondent, document_type, or storage_path). Name is required. Optional: match string, matching algorithm, colour (tags only), inbox flag (tags only).",
    inputSchema: CreateClassificationSchema,
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  }, async (args) => {
    try {
      const text = await call("create_classification", args as Record<string, unknown>);
      return { content: [{ type: "text", text }] };
    } catch (e) {
      return { content: [{ type: "text", text: `error: ${errMsg(e)}` }], isError: true };
    }
  });

  server.registerTool("update_classification", {
    description: "Update an existing classification item. Only provided fields are changed. Supports tags, correspondents, document_types, and storage_paths.",
    inputSchema: UpdateClassificationSchema,
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  }, async (args) => {
    try {
      const text = await call("update_classification", args as Record<string, unknown>);
      return { content: [{ type: "text", text }] };
    } catch (e) {
      return { content: [{ type: "text", text: `error: ${errMsg(e)}` }], isError: true };
    }
  });

  // ── Custom Fields ────────────────────────────────────────────────────────

  server.registerTool("list_custom_fields", {
    description: "List all custom field definitions with optional pagination. Returns field schemas including name, data_type, and extra_data.",
    inputSchema: ListCustomFieldsSchema,
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  }, async (args) => {
    try {
      const text = await call("list_custom_fields", args as Record<string, unknown>);
      return { content: [{ type: "text", text }] };
    } catch (e) {
      return { content: [{ type: "text", text: `error: ${errMsg(e)}` }], isError: true };
    }
  });

  server.registerTool("create_custom_field", {
    description: "Create a new custom field definition. Name and data_type are required. Supported types: string, text, date, boolean, integer, float, url, json, select. Optional extra_data for configuration (e.g. select options).",
    inputSchema: CreateCustomFieldSchema,
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  }, async (args) => {
    try {
      const text = await call("create_custom_field", args as Record<string, unknown>);
      return { content: [{ type: "text", text }] };
    } catch (e) {
      return { content: [{ type: "text", text: `error: ${errMsg(e)}` }], isError: true };
    }
  });

  // ── Workflows ────────────────────────────────────────────────────────────

  server.registerTool("list_workflows", {
    description: "List all workflows with optional pagination. Returns workflow definitions including triggers, actions, and enabled status.",
    inputSchema: ListWorkflowsSchema,
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  }, async (args) => {
    try {
      const text = await call("list_workflows", args as Record<string, unknown>);
      return { content: [{ type: "text", text }] };
    } catch (e) {
      return { content: [{ type: "text", text: `error: ${errMsg(e)}` }], isError: true };
    }
  });

  server.registerTool("get_workflow", {
    description: "Get detailed information about a specific workflow including triggers, actions, and configuration.",
    inputSchema: GetWorkflowSchema,
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  }, async (args) => {
    try {
      const text = await call("get_workflow", args as Record<string, unknown>);
      return { content: [{ type: "text", text }] };
    } catch (e) {
      return { content: [{ type: "text", text: `error: ${errMsg(e)}` }], isError: true };
    }
  });

  server.registerTool("update_workflow", {
    description: "Update a workflow. Can enable/disable, modify name, triggers, or actions. Only provided fields are changed.",
    inputSchema: UpdateWorkflowSchema,
    annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  }, async (args) => {
    try {
      const text = await call("update_workflow", args as Record<string, unknown>);
      return { content: [{ type: "text", text }] };
    } catch (e) {
      return { content: [{ type: "text", text: `error: ${errMsg(e)}` }], isError: true };
    }
  });

  // ── Tasks ────────────────────────────────────────────────────────────────

  server.registerTool("list_tasks", {
    description: "List async tasks with optional pagination. Use to monitor bulk operations, document uploads, and reprocessing jobs. Returns task status, progress, and results.",
    inputSchema: ListTasksSchema,
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  }, async (args) => {
    try {
      const text = await call("list_tasks", args as Record<string, unknown>);
      return { content: [{ type: "text", text }] };
    } catch (e) {
      return { content: [{ type: "text", text: `error: ${errMsg(e)}` }], isError: true };
    }
  });
}

// ── Tool Metadata (for testing) ──────────────────────────────────────────────

export interface ToolMeta {
  name: string;
  description: string;
  annotations: { readOnlyHint: boolean; destructiveHint: boolean; openWorldHint: boolean };
  requiredFields: string[];
}

export const TOOL_META: ToolMeta[] = [
  { name: "search_documents", description: "Search documents using Paperless full-text index.", annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: true }, requiredFields: [] },
  { name: "list_documents", description: "List documents with optional pagination.", annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false }, requiredFields: [] },
  { name: "get_document", description: "Get full metadata for a single document.", annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false }, requiredFields: ["id"] },
  { name: "get_document_content", description: "Get the extracted text content of a document.", annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false }, requiredFields: ["id"] },
  { name: "upload_document", description: "Upload a new document to Paperless.", annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true }, requiredFields: ["file", "filename"] },
  { name: "update_document", description: "Update document metadata.", annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false }, requiredFields: ["id"] },
  { name: "get_document_file", description: "Download document file (PDF, original, or thumbnail) as base64.", annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false }, requiredFields: ["id"] },
  { name: "list_tags", description: "DEPRECATED: Use list_classification(type=\"tags\") instead. List all tags with optional pagination.", annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false }, requiredFields: [] },
  { name: "create_tag", description: "DEPRECATED: Use create_classification(type=\"tags\", ...) instead. Create a new tag.", annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false }, requiredFields: ["name"] },
  { name: "list_correspondents", description: "DEPRECATED: Use list_classification(type=\"correspondents\") instead. List all correspondents.", annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false }, requiredFields: [] },
  { name: "create_correspondent", description: "DEPRECATED: Use create_classification(type=\"correspondents\", ...) instead. Create a new correspondent.", annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false }, requiredFields: ["name"] },
  { name: "list_document_types", description: "DEPRECATED: Use list_classification(type=\"document_types\") instead. List all document types.", annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false }, requiredFields: [] },
  { name: "create_document_type", description: "DEPRECATED: Use create_classification(type=\"document_types\", ...) instead. Create a new document type.", annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false }, requiredFields: ["name"] },
  { name: "get_filing_options", description: "Get all available filing metadata.", annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false }, requiredFields: [] },
  { name: "bulk_edit_documents", description: "Perform bulk operations on multiple documents.", annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false }, requiredFields: ["documents", "method"] },
  { name: "reprocess_documents", description: "Reprocess documents to re-run OCR and text extraction.", annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false }, requiredFields: ["documents"] },
  { name: "list_classification", description: "List classification items: tags, correspondents, document_types, or storage_paths.", annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false }, requiredFields: ["type"] },
  { name: "create_classification", description: "Create a new classification item.", annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false }, requiredFields: ["type", "name"] },
  { name: "update_classification", description: "Update an existing classification item.", annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false }, requiredFields: ["type", "id"] },
  { name: "list_custom_fields", description: "List all custom field definitions.", annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false }, requiredFields: [] },
  { name: "create_custom_field", description: "Create a new custom field definition.", annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false }, requiredFields: ["name", "dataType"] },
  { name: "list_workflows", description: "List all workflows.", annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false }, requiredFields: [] },
  { name: "get_workflow", description: "Get detailed information about a specific workflow.", annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false }, requiredFields: ["id"] },
  { name: "update_workflow", description: "Update a workflow.", annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false }, requiredFields: ["id"] },
  { name: "list_tasks", description: "List async tasks.", annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false }, requiredFields: [] },
];

export function listToolMeta(): ToolMeta[] {
  return TOOL_META;
}
