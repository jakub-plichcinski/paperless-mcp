// src/tools/definitions.test.ts — Tests for tool definitions.
// Run with: node --test dist/tools/definitions.test.js

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { TOOL_META, listToolMeta } from "./definitions.js";

describe("Tool definitions", () => {
  it("exports 24 tools", () => {
    assert.equal(TOOL_META.length, 24);
    assert.equal(listToolMeta().length, 24);
  });

  it("all tools have name, description, and annotations", () => {
    for (const tool of TOOL_META) {
      assert.ok(tool.name, `tool missing name`);
      assert.ok(tool.description, `tool ${tool.name} missing description`);
      assert.ok(tool.annotations, `tool ${tool.name} missing annotations`);
    }
  });

  it("all tools have boolean annotation hints", () => {
    for (const tool of TOOL_META) {
      assert.equal(typeof tool.annotations.readOnlyHint, "boolean", `${tool.name} readOnlyHint`);
      assert.equal(typeof tool.annotations.destructiveHint, "boolean", `${tool.name} destructiveHint`);
      assert.equal(typeof tool.annotations.openWorldHint, "boolean", `${tool.name} openWorldHint`);
    }
  });

  it("no tool has destructiveHint=true (no delete operations)", () => {
    for (const tool of TOOL_META) {
      assert.equal(
        tool.annotations.destructiveHint,
        false,
        `tool ${tool.name} must not be destructive`
      );
    }
  });

  it("uses verb-first naming convention", () => {
    const prefixes = new Set(TOOL_META.map((t) => t.name.split("_")[0]));
    const expected = new Set(["search", "list", "get", "upload", "update", "create", "bulk", "reprocess"]);
    for (const p of prefixes) {
      assert.ok(expected.has(p), `unexpected word name prefix: ${p}`);
    }
  });

  it("required tools have required fields", () => {
    const getDoc = TOOL_META.find((t) => t.name === "get_document");
    assert.ok(getDoc);
    assert.deepEqual(getDoc.requiredFields, ["id"]);

    const upload = TOOL_META.find((t) => t.name === "upload_document");
    assert.ok(upload);
    assert.deepEqual(upload.requiredFields, ["file", "filename"]);

    const update = TOOL_META.find((t) => t.name === "update_document");
    assert.ok(update);
    assert.deepEqual(update.requiredFields, ["id"]);

    const createTag = TOOL_META.find((t) => t.name === "create_tag");
    assert.ok(createTag);
    assert.deepEqual(createTag.requiredFields, ["name"]);

    const bulkEdit = TOOL_META.find((t) => t.name === "bulk_edit_documents");
    assert.ok(bulkEdit);
    assert.deepEqual(bulkEdit.requiredFields, ["documents", "method"]);

    const listClassification = TOOL_META.find((t) => t.name === "list_classification");
    assert.ok(listClassification);
    assert.deepEqual(listClassification.requiredFields, ["type"]);

    const createClassification = TOOL_META.find((t) => t.name === "create_classification");
    assert.ok(createClassification);
    assert.deepEqual(createClassification.requiredFields, ["type", "name"]);

    const getWorkflow = TOOL_META.find((t) => t.name === "get_workflow");
    assert.ok(getWorkflow);
    assert.deepEqual(getWorkflow.requiredFields, ["id"]);

    const createCustomField = TOOL_META.find((t) => t.name === "create_custom_field");
    assert.ok(createCustomField);
    assert.deepEqual(createCustomField.requiredFields, ["name", "dataType"]);
  });

  it("read-only tools have readOnlyHint=true", () => {
    const readOnlyTools = TOOL_META.filter((t) =>
      t.name.startsWith("list_") ||
      t.name.startsWith("get_") ||
      t.name.startsWith("search_")
    );
    for (const tool of readOnlyTools) {
      assert.equal(
        tool.annotations.readOnlyHint,
        true,
        `tool ${tool.name} should be readOnly`
      );
    }
  });

  it("write tools have readOnlyHint=false", () => {
    const writeTools = TOOL_META.filter((t) =>
      t.name.startsWith("create_") ||
      t.name.startsWith("update_") ||
      t.name.startsWith("upload_")
    );
    for (const tool of writeTools) {
      assert.equal(
        tool.annotations.readOnlyHint,
        false,
        `tool ${tool.name} should not be readOnly`
      );
    }
  });
});
