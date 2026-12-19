// src/tools/handlers.test.ts — Tests for tool call handler with mock client.
// Run with: node --test dist/tools/handlers.test.js

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createToolHandler } from "./handlers.js";
import type { PaperlessClient } from "../paperless-client.js";

// Minimal mock — only the methods the handler dispatches to.
function mockClient(overrides: Partial<PaperlessClient> = {}): PaperlessClient {
  return {
    searchDocuments: async () => ({
      count: 1,
      next: null,
      previous: null,
      results: [{ id: 42, title: "Test Doc", tags: [], created: "2024-01-01", added: "2024-01-01" }],
    }),
    listDocuments: async () => ({
      count: 0,
      next: null,
      previous: null,
      results: [],
    }),
    getDocument: async (id: number) => ({
      id,
      title: "Test",
      tags: [],
      created: "2024-01-01",
      modified: "2024-01-01",
      added: "2024-01-01",
    }),
    getDocumentContent: async () => ({
      content: "Hello world",
      totalChars: 11,
      truncated: false,
    }),
    uploadDocument: async () => ({
      task_id: "task-123",
      status: "pending",
    }),
    updateDocument: async (id: number) => ({
      id,
      title: "Updated",
      tags: [],
      created: "2024-01-01",
      modified: "2024-01-02",
      added: "2024-01-01",
    }),
    listTags: async () => ({
      count: 1,
      next: null,
      previous: null,
      results: [{ id: 1, name: "inbox", slug: "inbox", match: "", matching_algorithm: 0, is_inbox_tag: true }],
    }),
    createTag: async (data: { name: string }) => ({
      id: 99,
      name: data.name,
      slug: data.name.toLowerCase(),
      match: "",
      matching_algorithm: 0,
      is_inbox_tag: false,
    }),
    listCorrespondents: async () => ({
      count: 0,
      next: null,
      previous: null,
      results: [],
    }),
    createCorrespondent: async (data: { name: string }) => ({
      id: 50,
      name: data.name,
      slug: data.name.toLowerCase(),
      match: "",
      matching_algorithm: 0,
    }),
    listDocumentTypes: async () => ({
      count: 0,
      next: null,
      previous: null,
      results: [],
    }),
    createDocumentType: async (data: { name: string }) => ({
      id: 60,
      name: data.name,
      slug: data.name.toLowerCase(),
      match: "",
      matching_algorithm: 0,
    }),
    getFilingOptions: async () => ({
      tags: [{ id: 1, name: "inbox" }],
      correspondents: [{ id: 2, name: "Bank" }],
      document_types: [{ id: 3, name: "Invoice" }],
      storage_paths: [{ id: 4, name: "Default" }],
      custom_fields: [],
    }),
    bulkEditDocuments: async () => ({ result: "OK" }),
    reprocessDocuments: async () => ({ result: "OK" }),
    listClassification: async () => ({
      count: 1,
      next: null,
      previous: null,
      results: [{ id: 1, name: "test" }],
    }),
    createClassification: async (_type: string, data: Record<string, unknown>) => ({
      id: 100,
      name: data.name as string,
      slug: (data.name as string).toLowerCase(),
    }),
    updateClassification: async (_type: string, id: number, data: Record<string, unknown>) => ({
      id,
      name: data.name as string,
    }),
    listCustomFields: async () => ({
      count: 0,
      next: null,
      previous: null,
      results: [],
    }),
    createCustomField: async (data: Record<string, unknown>) => ({
      id: 200,
      name: data.name as string,
      data_type: data.data_type as string,
    }),
    listWorkflows: async () => ({
      count: 1,
      next: null,
      previous: null,
      results: [{ id: 1, name: "Test Workflow", enabled: true }],
    }),
    getWorkflow: async (id: number) => ({
      id,
      name: "Test Workflow",
      enabled: true,
      triggers: [],
      actions: [],
    }),
    updateWorkflow: async (id: number) => ({
      id,
      name: "Updated Workflow",
      enabled: true,
    }),
    listTasks: async () => ({
      count: 1,
      next: null,
      previous: null,
      results: [{ task_id: "task-123", status: "SUCCESS" }],
    }),
    ...overrides,
  } as unknown as PaperlessClient;
}

describe("Tool handler", () => {
  it("returns error for unknown tool", async () => {
    const handler = createToolHandler(mockClient());
    const result = await handler("nonexistent_tool", {});
    assert.ok(result.startsWith("error:"));
    assert.ok(result.includes("unknown tool"));
  });

  it("search_documents returns formatted results", async () => {
    const handler = createToolHandler(mockClient());
    const result = await handler("search_documents", { query: "test" });
    const parsed = JSON.parse(result);
    assert.equal(parsed.total, 1);
    assert.equal(parsed.documents[0].id, 42);
    assert.equal(parsed.documents[0].title, "Test Doc");
  });

  it("get_document requires numeric id", async () => {
    const handler = createToolHandler(mockClient());
    const result = await handler("get_document", {});
    assert.ok(result.startsWith("error:"));
    assert.ok(result.includes("numeric id"));
  });

  it("get_document returns document JSON", async () => {
    const handler = createToolHandler(mockClient());
    const result = await handler("get_document", { id: 42 });
    const parsed = JSON.parse(result);
    assert.equal(parsed.id, 42);
    assert.equal(parsed.title, "Test");
  });

  it("get_document_content returns text with metadata", async () => {
    const handler = createToolHandler(mockClient());
    const result = await handler("get_document_content", { id: 1 });
    const parsed = JSON.parse(result);
    assert.equal(parsed.content, "Hello world");
    assert.equal(parsed.totalChars, 11);
    assert.equal(parsed.truncated, false);
  });

  it("upload_document requires file and filename", async () => {
    const handler = createToolHandler(mockClient());
    const r1 = await handler("upload_document", { filename: "test.pdf" });
    assert.ok(r1.startsWith("error:"));
    const r2 = await handler("upload_document", { file: "base64data" });
    assert.ok(r2.startsWith("error:"));
  });

  it("upload_document returns task info", async () => {
    const handler = createToolHandler(mockClient());
    const result = await handler("upload_document", { file: "dGVzdA==", filename: "test.pdf" });
    const parsed = JSON.parse(result);
    assert.equal(parsed.task_id, "task-123");
    assert.ok(parsed.message.includes("accepted"));
  });

  it("update_document requires numeric id", async () => {
    const handler = createToolHandler(mockClient());
    const result = await handler("update_document", { title: "New" });
    assert.ok(result.startsWith("error:"));
  });

  it("create_tag requires string name", async () => {
    const handler = createToolHandler(mockClient());
    const result = await handler("create_tag", {});
    assert.ok(result.startsWith("error:"));
    assert.ok(result.includes("string name"));
  });

  it("create_tag returns created tag", async () => {
    const handler = createToolHandler(mockClient());
    const result = await handler("create_tag", { name: "urgent" });
    const parsed = JSON.parse(result);
    assert.equal(parsed.tag.id, 99);
    assert.equal(parsed.tag.name, "urgent");
  });

  it("get_filing_options returns all metadata", async () => {
    const handler = createToolHandler(mockClient());
    const result = await handler("get_filing_options", {});
    const parsed = JSON.parse(result);
    assert.equal(parsed.tags.length, 1);
    assert.equal(parsed.correspondents.length, 1);
    assert.equal(parsed.document_types.length, 1);
  });

  it("handles API errors gracefully", async () => {
    const failingClient = mockClient({
      searchDocuments: async () => { throw new Error("connection refused"); },
    });
    const handler = createToolHandler(failingClient);
    const result = await handler("search_documents", { query: "test" });
    assert.ok(result.startsWith("error:"));
    assert.ok(result.includes("connection refused"));
  });

  // ── New Tool Tests ───────────────────────────────────────────────────────

  it("bulk_edit_documents requires documents array and method", async () => {
    const handler = createToolHandler(mockClient());
    const r1 = await handler("bulk_edit_documents", { method: "set_tags" });
    assert.ok(r1.startsWith("error:"));
    assert.ok(r1.includes("array of document IDs"));
    const r2 = await handler("bulk_edit_documents", { documents: [1, 2, 3] });
    assert.ok(r2.startsWith("error:"));
    assert.ok(r2.includes("string method"));
  });

  it("bulk_edit_documents returns success message", async () => {
    const handler = createToolHandler(mockClient());
    const result = await handler("bulk_edit_documents", {
      documents: [1, 2, 3],
      method: "set_tags",
      parameters: { tags: [10, 20] },
    });
    const parsed = JSON.parse(result);
    assert.ok(parsed.message.includes("set_tags"));
    assert.ok(parsed.message.includes("3 document(s)"));
  });

  it("reprocess_documents requires documents array", async () => {
    const handler = createToolHandler(mockClient());
    const result = await handler("reprocess_documents", {});
    assert.ok(result.startsWith("error:"));
    assert.ok(result.includes("array of document IDs"));
  });

  it("reprocess_documents returns success message", async () => {
    const handler = createToolHandler(mockClient());
    const result = await handler("reprocess_documents", {
      documents: [1, 2],
      remoteOcr: true,
    });
    const parsed = JSON.parse(result);
    assert.ok(parsed.message.includes("Reprocessing"));
    assert.ok(parsed.message.includes("2 document(s)"));
  });

  it("list_classification requires valid type", async () => {
    const handler = createToolHandler(mockClient());
    const r1 = await handler("list_classification", {});
    assert.ok(r1.startsWith("error:"));
    assert.ok(r1.includes("type parameter"));
    const r2 = await handler("list_classification", { type: "invalid" });
    assert.ok(r2.startsWith("error:"));
    assert.ok(r2.includes("must be one of"));
  });

  it("list_classification returns results for all types", async () => {
    const handler = createToolHandler(mockClient());
    for (const type of ["tags", "correspondents", "document_types", "storage_paths"]) {
      const result = await handler("list_classification", { type });
      const parsed = JSON.parse(result);
      assert.ok(parsed.count !== undefined);
      assert.ok(Array.isArray(parsed.results));
    }
  });

  it("create_classification requires type and name", async () => {
    const handler = createToolHandler(mockClient());
    const r1 = await handler("create_classification", { name: "test" });
    assert.ok(r1.startsWith("error:"));
    assert.ok(r1.includes("type parameter"));
    const r2 = await handler("create_classification", { type: "tags" });
    assert.ok(r2.startsWith("error:"));
    assert.ok(r2.includes("string name"));
  });

  it("create_classification returns created item", async () => {
    const handler = createToolHandler(mockClient());
    const result = await handler("create_classification", {
      type: "tags",
      name: "urgent",
      colour: "#ff0000",
    });
    const parsed = JSON.parse(result);
    assert.ok(parsed.message.includes("created"));
    assert.equal(parsed.item.name, "urgent");
  });

  it("update_classification requires type and id", async () => {
    const handler = createToolHandler(mockClient());
    const r1 = await handler("update_classification", { id: 1 });
    assert.ok(r1.startsWith("error:"));
    const r2 = await handler("update_classification", { type: "tags" });
    assert.ok(r2.startsWith("error:"));
  });

  it("update_classification returns updated item", async () => {
    const handler = createToolHandler(mockClient());
    const result = await handler("update_classification", {
      type: "tags",
      id: 1,
      name: "renamed",
    });
    const parsed = JSON.parse(result);
    assert.ok(parsed.message.includes("updated"));
  });

  it("list_custom_fields returns results", async () => {
    const handler = createToolHandler(mockClient());
    const result = await handler("list_custom_fields", {});
    const parsed = JSON.parse(result);
    assert.ok(parsed.count !== undefined);
  });

  it("create_custom_field requires name and dataType", async () => {
    const handler = createToolHandler(mockClient());
    const r1 = await handler("create_custom_field", { dataType: "string" });
    assert.ok(r1.startsWith("error:"));
    assert.ok(r1.includes("string name"));
    const r2 = await handler("create_custom_field", { name: "test" });
    assert.ok(r2.startsWith("error:"));
    assert.ok(r2.includes("string dataType"));
  });

  it("create_custom_field returns created field", async () => {
    const handler = createToolHandler(mockClient());
    const result = await handler("create_custom_field", {
      name: "invoice_number",
      dataType: "string",
    });
    const parsed = JSON.parse(result);
    assert.ok(parsed.message.includes("created"));
    assert.equal(parsed.field.name, "invoice_number");
  });

  it("list_workflows returns results", async () => {
    const handler = createToolHandler(mockClient());
    const result = await handler("list_workflows", {});
    const parsed = JSON.parse(result);
    assert.ok(parsed.count !== undefined);
    assert.ok(Array.isArray(parsed.results));
  });

  it("get_workflow requires numeric id", async () => {
    const handler = createToolHandler(mockClient());
    const result = await handler("get_workflow", {});
    assert.ok(result.startsWith("error:"));
    assert.ok(result.includes("numeric id"));
  });

  it("get_workflow returns workflow details", async () => {
    const handler = createToolHandler(mockClient());
    const result = await handler("get_workflow", { id: 1 });
    const parsed = JSON.parse(result);
    assert.equal(parsed.id, 1);
    assert.equal(parsed.name, "Test Workflow");
  });

  it("update_workflow requires numeric id", async () => {
    const handler = createToolHandler(mockClient());
    const result = await handler("update_workflow", { name: "test" });
    assert.ok(result.startsWith("error:"));
    assert.ok(result.includes("numeric id"));
  });

  it("update_workflow returns updated workflow", async () => {
    const handler = createToolHandler(mockClient());
    const result = await handler("update_workflow", {
      id: 1,
      enabled: false,
    });
    const parsed = JSON.parse(result);
    assert.ok(parsed.message.includes("updated"));
  });

  it("list_tasks returns results", async () => {
    const handler = createToolHandler(mockClient());
    const result = await handler("list_tasks", {});
    const parsed = JSON.parse(result);
    assert.ok(parsed.count !== undefined);
    assert.ok(Array.isArray(parsed.results));
  });
});
