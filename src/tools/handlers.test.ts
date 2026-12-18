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
});
