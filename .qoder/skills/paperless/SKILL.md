---
name: paperless
description: Manage documents in a self-hosted Paperless-ngx instance via MCP. Search, upload, update metadata, and organize with tags, correspondents, and document types. Use when the user needs to find documents, upload new files, update document metadata, or manage filing categories. No delete operations are available.
license: MIT
metadata:
  author: jakub-plichcinski
  version: "0.1.0"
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
- **update_document** — Update metadata. Use addTags/removeTags for incremental tag changes, or tags to replace.

### Organization

- **list_tags** — All tags with name, colour, inbox flag, document count.
- **create_tag** — New tag with optional auto-match rules.
- **list_correspondents** — All correspondents (senders/sources).
- **create_correspondent** — New correspondent.
- **list_document_types** — All document types.
- **create_document_type** — New document type.

### Filing

- **get_filing_options** — All tags, correspondents, document types, storage paths, custom fields in one call. Use before filing.

## Workflow

1. Call `get_filing_options` to see available metadata values
2. Call `search_documents` or `list_documents` to find existing documents
3. Call `upload_document` to add new documents
4. Call `update_document` to assign tags, correspondent, document type

## No Delete Operations

This server intentionally provides no delete operations. Documents and metadata cannot be removed through this interface.
