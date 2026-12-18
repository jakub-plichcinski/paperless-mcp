// src/tools/definitions.test.ts — Tests for tool definitions.
// Run with: node --test dist/tools/definitions.test.js

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { TOOLS, listTools } from "./definitions.js";

describe("Tool definitions", () => {
  it("exports 13 tools", () => {
    assert.equal(TOOLS.length, 13);
    assert.equal(listTools().length, 13);
  });

  it("all tools have name, description, and inputSchema", () => {
    for (const tool of TOOLS) {
      assert.ok(tool.name, `tool missing name`);
      assert.ok(tool.description, `tool ${tool.name} missing description`);
      assert.ok(tool.inputSchema, `tool ${tool.name} missing inputSchema`);
      assert.equal(tool.inputSchema.type, "object", `tool ${tool.name} inputSchema.type must be object`);
    }
  });

  it("all tools have annotations", () => {
    for (const tool of TOOLS) {
      assert.ok(tool.annotations, `tool ${tool.name} missing annotations`);
      assert.equal(typeof tool.annotations.readOnlyHint, "boolean");
      assert.equal(typeof tool.annotations.destructiveHint, "boolean");
      assert.equal(typeof tool.annotations.openWorldHint, "boolean");
    }
  });

  it("no tool has destructiveHint=true (no delete operations)", () => {
    for (const tool of TOOLS) {
      assert.equal(
        tool.annotations?.destructiveHint,
        false,
        `tool ${tool.name} must not be destructive`
      );
    }
  });

  it("uses verb-first naming convention", () => {
    const prefixes = new Set(TOOLS.map((t) => t.name.split("_")[0]));
    const expected = new Set(["search", "list", "get", "upload", "update", "create"]);
    for (const p of prefixes) {
      assert.ok(expected.has(p), `unexpected tool name prefix: ${p}`);
    }
  });

  it("required tools have required fields in schema", () => {
    const getDoc = TOOLS.find((t) => t.name === "get_document");
    assert.ok(getDoc);
    assert.deepEqual(getDoc.inputSchema.required, ["id"]);

    const upload = TOOLS.find((t) => t.name === "upload_document");
    assert.ok(upload);
    assert.deepEqual(upload.inputSchema.required, ["file", "filename"]);

    const update = TOOLS.find((t) => t.name === "update_document");
    assert.ok(update);
    assert.deepEqual(update.inputSchema.required, ["id"]);

    const createTag = TOOLS.find((t) => t.name === "create_tag");
    assert.ok(createTag);
    assert.deepEqual(createTag.inputSchema.required, ["name"]);
  });

  it("read-only tools have readOnlyHint=true", () => {
    const readOnlyTools = TOOLS.filter((t) =>
      t.name.startsWith("list_") ||
      t.name.startsWith("get_") ||
      t.name.startsWith("search_")
    );
    for (const tool of readOnlyTools) {
      assert.equal(
        tool.annotations?.readOnlyHint,
        true,
        `tool ${tool.name} should be readOnly`
      );
    }
  });

  it("write tools have readOnlyHint=false", () => {
    const writeTools = TOOLS.filter((t) =>
      t.name.startsWith("create_") ||
      t.name.startsWith("update_") ||
      t.name.startsWith("upload_")
    );
    for (const tool of writeTools) {
      assert.equal(
        tool.annotations?.readOnlyHint,
        false,
        `tool ${tool.name} should not be readOnly`
      );
    }
  });
});
