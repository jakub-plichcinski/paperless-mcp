// src/tools/handlers.ts — Tool call dispatcher. Maps MCP tool names to PaperlessClient methods.
// Errors are caught and returned as "error: ..." strings (text-in/text-out contract).

import type { PaperlessClient } from "../paperless-client.js";

const errMsg = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export function createToolHandler(client: PaperlessClient) {
  return async (name: string, args: Record<string, unknown>): Promise<string> => {
    try {
      switch (name) {
        // ── Documents ──────────────────────────────────────────────────────

        case "search_documents": {
          const mode = typeof args.mode === "string" ? args.mode : "query";
          const result = await client.searchDocuments({
            query: typeof args.query === "string" ? args.query : undefined,
            tags: Array.isArray(args.tags) ? (args.tags as number[]) : undefined,
            correspondent: typeof args.correspondent === "number" ? args.correspondent : undefined,
            documentType: typeof args.documentType === "number" ? args.documentType : undefined,
            ordering: typeof args.ordering === "string" ? args.ordering : undefined,
            page: typeof args.page === "number" ? args.page : undefined,
            pageSize: typeof args.pageSize === "number" ? args.pageSize : undefined,
          });

          // For "text" mode, use title__icontains instead of full-text query
          if (mode === "text" && typeof args.query === "string") {
            const textResult = await client.searchDocuments({
              title: args.query,
              tags: Array.isArray(args.tags) ? (args.tags as number[]) : undefined,
              correspondent: typeof args.correspondent === "number" ? args.correspondent : undefined,
              documentType: typeof args.documentType === "number" ? args.documentType : undefined,
              ordering: typeof args.ordering === "string" ? args.ordering : undefined,
              page: typeof args.page === "number" ? args.page : undefined,
              pageSize: typeof args.pageSize === "number" ? args.pageSize : undefined,
            });
            return formatDocumentList(textResult);
          }

          if (mode === "title" && typeof args.query === "string") {
            const titleResult = await client.searchDocuments({
              title: args.query,
              tags: Array.isArray(args.tags) ? (args.tags as number[]) : undefined,
              correspondent: typeof args.correspondent === "number" ? args.correspondent : undefined,
              documentType: typeof args.documentType === "number" ? args.documentType : undefined,
              ordering: typeof args.ordering === "string" ? args.ordering : undefined,
              page: typeof args.page === "number" ? args.page : undefined,
              pageSize: typeof args.pageSize === "number" ? args.pageSize : undefined,
            });
            return formatDocumentList(titleResult);
          }

          return formatDocumentList(result);
        }

        case "list_documents": {
          const result = await client.listDocuments({
            page: typeof args.page === "number" ? args.page : undefined,
            pageSize: typeof args.pageSize === "number" ? args.pageSize : undefined,
            ordering: typeof args.ordering === "string" ? args.ordering : undefined,
          });
          return formatDocumentList(result);
        }

        case "get_document": {
          if (typeof args.id !== "number") return "error: get_document requires a numeric id";
          const doc = await client.getDocument(args.id);
          return JSON.stringify(doc, null, 2);
        }

        case "get_document_content": {
          if (typeof args.id !== "number") return "error: get_document_content requires a numeric id";
          const maxChars = typeof args.maxChars === "number" ? args.maxChars : undefined;
          const offset = typeof args.offset === "number" ? args.offset : undefined;
          const result = await client.getDocumentContent(args.id, maxChars, offset);
          return JSON.stringify(result, null, 2);
        }

        case "upload_document": {
          if (typeof args.file !== "string") return "error: upload_document requires a string file (base64)";
          if (typeof args.filename !== "string") return "error: upload_document requires a string filename";
          const result = await client.uploadDocument({
            file: args.file,
            filename: args.filename,
            title: typeof args.title === "string" ? args.title : undefined,
            created: typeof args.created === "string" ? args.created : undefined,
            correspondent: typeof args.correspondent === "number" ? args.correspondent : undefined,
            documentType: typeof args.documentType === "number" ? args.documentType : undefined,
            tags: Array.isArray(args.tags) ? (args.tags as number[]) : undefined,
            archiveSerialNumber: typeof args.archiveSerialNumber === "number" ? args.archiveSerialNumber : undefined,
          });
          return JSON.stringify({ message: "Document upload accepted", task_id: result.task_id, status: result.status });
        }

        case "update_document": {
          if (typeof args.id !== "number") return "error: update_document requires a numeric id";
          const result = await client.updateDocument(args.id, {
            title: typeof args.title === "string" ? args.title : undefined,
            correspondent: typeof args.correspondent === "number" ? args.correspondent : (args.correspondent === null ? null : undefined),
            documentType: typeof args.documentType === "number" ? args.documentType : (args.documentType === null ? null : undefined),
            tags: Array.isArray(args.tags) ? (args.tags as number[]) : undefined,
            addTags: Array.isArray(args.addTags) ? (args.addTags as number[]) : undefined,
            removeTags: Array.isArray(args.removeTags) ? (args.removeTags as number[]) : undefined,
            storagePath: typeof args.storagePath === "number" ? args.storagePath : (args.storagePath === null ? null : undefined),
            created: typeof args.created === "string" ? args.created : undefined,
            archiveSerialNumber: typeof args.archiveSerialNumber === "number" ? args.archiveSerialNumber : (args.archiveSerialNumber === null ? null : undefined),
            content: typeof args.content === "string" ? args.content : undefined,
          });
          return JSON.stringify({ message: "Document updated", document: result }, null, 2);
        }

        case "get_document_file": {
          if (typeof args.id !== "number") return "error: get_document_file requires a numeric id";
          const result = await client.getDocumentFile(args.id, {
            original: typeof args.original === "boolean" ? args.original : undefined,
            thumbnail: typeof args.thumbnail === "boolean" ? args.thumbnail : undefined,
          });
          return JSON.stringify(result, null, 2);
        }

        // ── Tags ───────────────────────────────────────────────────────────

        case "list_tags": {
          const result = await client.listTags({
            page: typeof args.page === "number" ? args.page : undefined,
            pageSize: typeof args.pageSize === "number" ? args.pageSize : undefined,
          });
          return JSON.stringify(result, null, 2);
        }

        case "create_tag": {
          if (typeof args.name !== "string") return "error: create_tag requires a string name";
          const result = await client.createTag({
            name: args.name,
            match: typeof args.match === "string" ? args.match : undefined,
            matchingAlgorithm: typeof args.matchingAlgorithm === "number" ? args.matchingAlgorithm : undefined,
            isInboxTag: typeof args.isInboxTag === "boolean" ? args.isInboxTag : undefined,
            colour: typeof args.colour === "string" ? args.colour : undefined,
          });
          return JSON.stringify({ message: `Tag "${result.name}" created (id: ${result.id})`, tag: result }, null, 2);
        }

        // ── Correspondents ─────────────────────────────────────────────────

        case "list_correspondents": {
          const result = await client.listCorrespondents({
            page: typeof args.page === "number" ? args.page : undefined,
            pageSize: typeof args.pageSize === "number" ? args.pageSize : undefined,
          });
          return JSON.stringify(result, null, 2);
        }

        case "create_correspondent": {
          if (typeof args.name !== "string") return "error: create_correspondent requires a string name";
          const result = await client.createCorrespondent({
            name: args.name,
            match: typeof args.match === "string" ? args.match : undefined,
            matchingAlgorithm: typeof args.matchingAlgorithm === "number" ? args.matchingAlgorithm : undefined,
          });
          return JSON.stringify({ message: `Correspondent "${result.name}" created (id: ${result.id})`, correspondent: result }, null, 2);
        }

        // ── Document Types ─────────────────────────────────────────────────

        case "list_document_types": {
          const result = await client.listDocumentTypes({
            page: typeof args.page === "number" ? args.page : undefined,
            pageSize: typeof args.pageSize === "number" ? args.pageSize : undefined,
          });
          return JSON.stringify(result, null, 2);
        }

        case "create_document_type": {
          if (typeof args.name !== "string") return "error: create_document_type requires a string name";
          const result = await client.createDocumentType({
            name: args.name,
            match: typeof args.match === "string" ? args.match : undefined,
            matchingAlgorithm: typeof args.matchingAlgorithm === "number" ? args.matchingAlgorithm : undefined,
          });
          return JSON.stringify({ message: `Document type "${result.name}" created (id: ${result.id})`, documentType: result }, null, 2);
        }

        // ── Filing Options ─────────────────────────────────────────────────

        case "get_filing_options": {
          const result = await client.getFilingOptions();
          return JSON.stringify(result, null, 2);
        }

        // ── Bulk Operations ────────────────────────────────────────────────

        case "bulk_edit_documents": {
          if (!Array.isArray(args.documents)) return "error: bulk_edit_documents requires an array of document IDs";
          if (typeof args.method !== "string") return "error: bulk_edit_documents requires a string method";
          const parameters = typeof args.parameters === "object" && args.parameters !== null
            ? (args.parameters as Record<string, unknown>)
            : {};
          const result = await client.bulkEditDocuments(args.documents as number[], args.method, parameters);
          return JSON.stringify({ message: `Bulk operation "${args.method}" initiated on ${args.documents.length} document(s)`, result }, null, 2);
        }

        case "reprocess_documents": {
          if (!Array.isArray(args.documents)) return "error: reprocess_documents requires an array of document IDs";
          const remoteOcr = typeof args.remoteOcr === "boolean" ? args.remoteOcr : undefined;
          const result = await client.reprocessDocuments(args.documents as number[], remoteOcr);
          return JSON.stringify({ message: `Reprocessing initiated on ${args.documents.length} document(s)`, result }, null, 2);
        }

        // ── Classification Management ──────────────────────────────────────

        case "list_classification": {
          if (typeof args.type !== "string") return "error: list_classification requires a type parameter";
          const validTypes = ["tags", "correspondents", "document_types", "storage_paths"];
          if (!validTypes.includes(args.type)) return `error: list_classification type must be one of: ${validTypes.join(", ")}`;
          const result = await client.listClassification(args.type as "tags" | "correspondents" | "document_types" | "storage_paths", {
            page: typeof args.page === "number" ? args.page : undefined,
            pageSize: typeof args.pageSize === "number" ? args.pageSize : undefined,
          });
          return JSON.stringify(result, null, 2);
        }

        case "create_classification": {
          if (typeof args.type !== "string") return "error: create_classification requires a type parameter";
          if (typeof args.name !== "string") return "error: create_classification requires a string name";
          const data: Record<string, unknown> = { name: args.name };
          if (typeof args.match === "string") data.match = args.match;
          if (typeof args.matchingAlgorithm === "number") data.matching_algorithm = args.matchingAlgorithm;
          if (typeof args.colour === "string") data.colour = args.colour;
          if (typeof args.isInboxTag === "boolean") data.is_inbox_tag = args.isInboxTag;
          const result = await client.createClassification(args.type, data);
          return JSON.stringify({ message: `Classification item "${args.name}" created`, item: result }, null, 2);
        }

        case "update_classification": {
          if (typeof args.type !== "string") return "error: update_classification requires a type parameter";
          if (typeof args.id !== "number") return "error: update_classification requires a numeric id";
          const data: Record<string, unknown> = {};
          if (typeof args.name === "string") data.name = args.name;
          if (typeof args.match === "string") data.match = args.match;
          if (typeof args.matchingAlgorithm === "number") data.matching_algorithm = args.matchingAlgorithm;
          if (typeof args.colour === "string") data.colour = args.colour;
          if (typeof args.isInboxTag === "boolean") data.is_inbox_tag = args.isInboxTag;
          const result = await client.updateClassification(args.type, args.id, data);
          return JSON.stringify({ message: `Classification item updated (id: ${args.id})`, item: result }, null, 2);
        }

        // ── Custom Fields ──────────────────────────────────────────────────

        case "list_custom_fields": {
          const result = await client.listCustomFields({
            page: typeof args.page === "number" ? args.page : undefined,
            pageSize: typeof args.pageSize === "number" ? args.pageSize : undefined,
          });
          return JSON.stringify(result, null, 2);
        }

        case "create_custom_field": {
          if (typeof args.name !== "string") return "error: create_custom_field requires a string name";
          if (typeof args.dataType !== "string") return "error: create_custom_field requires a string dataType";
          const data: Record<string, unknown> = { name: args.name, data_type: args.dataType };
          if (typeof args.extraData === "object" && args.extraData !== null) data.extra_data = args.extraData;
          const result = await client.createCustomField(data);
          return JSON.stringify({ message: `Custom field "${args.name}" created`, field: result }, null, 2);
        }

        // ── Workflows ──────────────────────────────────────────────────────

        case "list_workflows": {
          const result = await client.listWorkflows({
            page: typeof args.page === "number" ? args.page : undefined,
            pageSize: typeof args.pageSize === "number" ? args.pageSize : undefined,
          });
          return JSON.stringify(result, null, 2);
        }

        case "get_workflow": {
          if (typeof args.id !== "number") return "error: get_workflow requires a numeric id";
          const result = await client.getWorkflow(args.id);
          return JSON.stringify(result, null, 2);
        }

        case "update_workflow": {
          if (typeof args.id !== "number") return "error: update_workflow requires a numeric id";
          const data: Record<string, unknown> = {};
          if (typeof args.name === "string") data.name = args.name;
          if (typeof args.enabled === "boolean") data.enabled = args.enabled;
          if (Array.isArray(args.triggers)) data.triggers = args.triggers;
          if (Array.isArray(args.actions)) data.actions = args.actions;
          const result = await client.updateWorkflow(args.id, data);
          return JSON.stringify({ message: `Workflow updated (id: ${args.id})`, workflow: result }, null, 2);
        }

        // ── Tasks ──────────────────────────────────────────────────────────

        case "list_tasks": {
          const result = await client.listTasks({
            page: typeof args.page === "number" ? args.page : undefined,
            pageSize: typeof args.pageSize === "number" ? args.pageSize : undefined,
          });
          return JSON.stringify(result, null, 2);
        }

        default:
          return `error: unknown tool "${name}"`;
      }
    } catch (e) {
      return `error: ${errMsg(e)}`;
    }
  };
}

// ── Formatting helpers ───────────────────────────────────────────────────────

function formatDocumentList(result: {
  count: number;
  next: string | null;
  previous: string | null;
  results: Array<{
    id: number;
    title: string;
    correspondent?: number | null;
    document_type?: number | null;
    tags: number[];
    created: string;
    added: string;
  }>;
}): string {
  const summary = {
    total: result.count,
    has_next: result.next !== null,
    has_previous: result.previous !== null,
    documents: result.results.map((d) => ({
      id: d.id,
      title: d.title,
      correspondent: d.correspondent ?? null,
      document_type: d.document_type ?? null,
      tags: d.tags,
      created: d.created,
      added: d.added,
    })),
  };
  return JSON.stringify(summary, null, 2);
}
