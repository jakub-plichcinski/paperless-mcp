---
name: paperless
description: Manage documents in a self-hosted Paperless-ngx instance via MCP. Search, upload, update metadata, and organize with tags, correspondents, and document types. Use when the user needs to find documents, upload new files, update document metadata, or manage filing categories. No delete operations are available.
license: MIT
metadata:
  author: jakub-plichcinski
  version: "0.3.1"
  repo: https://github.com/jakub-plichcinski/paperless-mcp
---

# Paperless-ngx MCP Server

Manage documents in your self-hosted Paperless-ngx instance. Search, upload, update metadata, and organize with tags, correspondents, and document types.

## When to Use

- Searching for documents by content, title, or metadata
- Uploading new documents with metadata
- Updating document metadata (tags, correspondent, type, title)
- Listing or creating tags, correspondents, document types
- Getting all filing options before organizing a document

## Available Tools

### Document Operations

- **search_documents** — Full-text search with query/text/title modes. Filter by tags, correspondent, document type.
- **list_documents** — Paginated document listing with ordering.
- **get_document** — Full metadata for one document (id, title, correspondent, type, tags, dates, custom fields).
- **get_document_content** — Extracted text content with optional character pagination.
- **upload_document** — Upload a new document (base64 file + filename). Returns task_id for tracking.
- **update_document** — Update metadata. Use addTags/removeTags for incremental tag changes, or tags to replace. Use content to replace extracted OCR text.
- **get_document_file** — Download the document file as base64. Returns archived PDF by default; set original=true for the original upload, or thumbnail=true for a WebP image.
- **bulk_edit_documents** — Bulk operations on multiple documents. Methods: set_tags, add_tags, remove_tags, set_correspondent, set_document_type, set_storage_path, set_custom_fields, reprocess, delete, modify_tags, modify_custom_fields.
- **reprocess_documents** — Re-run OCR and text extraction on documents. Optional remote OCR.

### Classification Management

- **list_classification** — List tags, correspondents, document_types, or storage_paths. Unified interface replacing list_tags, list_correspondents, list_document_types.
- **create_classification** — Create a tag, correspondent, document_type, or storage_path.
- **update_classification** — Update an existing classification item (name, match, algorithm, colour, inbox flag).

### Custom Fields

- **list_custom_fields** — List all custom field definitions (name, data_type, extra_data).
- **create_custom_field** — Define a new custom field. Types: string, text, date, boolean, integer, float, url, json, select.

### Workflows

- **list_workflows** — List all workflows with triggers, actions, and enabled status.
- **get_workflow** — Detailed view of a specific workflow.
- **update_workflow** — Enable/disable workflows, modify name, triggers, or actions.

### System

- **list_tasks** — Monitor async operations (uploads, bulk edits, reprocessing). Returns status, progress, results.
- **get_filing_options** — All tags, correspondents, document types, storage paths, custom fields in one call.

### Deprecated Aliases

These tools still work but are deprecated. Use the consolidated replacements:

| Deprecated | Use instead |
|---|---|
| list_tags | list_classification(type="tags") |
| create_tag | create_classification(type="tags", ...) |
| list_correspondents | list_classification(type="correspondents") |
| create_correspondent | create_classification(type="correspondents", ...) |
| list_document_types | list_classification(type="document_types") |
| create_document_type | create_classification(type="document_types", ...) |

## Document Controller Workflow

1. Call `get_filing_options` or `list_classification` to see available metadata
2. Call `search_documents` or `list_documents` to find documents
3. Call `upload_document` to add new documents
4. Call `bulk_edit_documents` to assign metadata to multiple documents
5. Call `list_workflows` to check automation rules
6. Call `list_tasks` to monitor async operations

## No Delete Operations

This server intentionally provides no delete operations (except via bulk_edit_documents with method="delete" for administrative use). Documents and metadata cannot be removed through the standard interface.
