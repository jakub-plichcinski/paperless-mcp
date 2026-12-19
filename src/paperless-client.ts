// src/paperless-client.ts — Paperless-ngx REST API client.
// Wraps the core read/write endpoints used by the MCP tools. No delete operations.
// Authentication: token-based (PAPERLESS_API_TOKEN env). The server sits behind
// Cloudflare Access which handles OAuth; this client talks to Paperless directly.

const DEFAULT_TIMEOUT_MS = 30_000;

export interface PaperlessConfig {
  url: string;          // PAPERLESS_URL — e.g. "http://paperless:8000"
  token: string;        // PAPERLESS_API_TOKEN
  timeoutMs?: number;
}

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export interface Document {
  id: number;
  title: string;
  content?: string;
  archive_serial_number?: number | null;
  created: string;
  modified: string;
  added: string;
  correspondent?: number | null;
  document_type?: number | null;
  tags: number[];
  storage_path?: number | null;
  notes?: string[];
  custom_fields?: Array<{ field: number; value: unknown }>;
  original_file_name?: string;
  archived_file_name?: string;
}

export interface Tag {
  id: number;
  name: string;
  slug: string;
  colour?: string | null;
  match: string;
  matching_algorithm: number;
  is_inbox_tag: boolean;
  document_count?: number;
}

export interface Correspondent {
  id: number;
  name: string;
  slug: string;
  match: string;
  matching_algorithm: number;
  document_count?: number;
}

export interface DocumentType {
  id: number;
  name: string;
  slug: string;
  match: string;
  matching_algorithm: number;
  document_count?: number;
}

export interface FilingOptions {
  tags: Array<{ id: number; name: string }>;
  correspondents: Array<{ id: number; name: string }>;
  document_types: Array<{ id: number; name: string }>;
  storage_paths: Array<{ id: number; name: string }>;
  custom_fields: Array<{ id: number; name: string }>;
}

export interface TaskInfo {
  task_id: string;
  status: string;
}

export class PaperlessClient {
  private baseUrl: string;
  private token: string;
  private timeoutMs: number;

  constructor(config: PaperlessConfig) {
    this.baseUrl = config.url.replace(/\/+$/, "");
    this.token = config.token;
    this.timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  private headers(extra?: Record<string, string>): Record<string, string> {
    return {
      Authorization: `Token ${this.token}`,
      Accept: "application/json",
      ...extra,
    };
  }

  private async request<T>(
    method: string,
    path: string,
    options?: {
      body?: unknown;
      query?: Record<string, string>;
      rawResponse?: boolean;
      contentType?: string;
      formData?: FormData;
    }
  ): Promise<T> {
    const url = new URL(`${this.baseUrl}/api${path}`);
    if (options?.query) {
      for (const [k, v] of Object.entries(options.query)) {
        if (v !== undefined && v !== "") url.searchParams.set(k, v);
      }
    }

    const init: RequestInit = { method, signal: AbortSignal.timeout(this.timeoutMs) };
    const hdrs = new Headers(this.headers());

    if (options?.formData) {
      // Let the runtime set content-type with boundary for multipart
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      init.body = options.formData as any;
    } else if (options?.body !== undefined) {
      hdrs.set("Content-Type", options.contentType ?? "application/json");
      init.body = typeof options.body === "string" ? options.body : JSON.stringify(options.body);
    }

    init.headers = hdrs;

    const resp = await fetch(url.toString(), init);
    if (!resp.ok) {
      const text = await resp.text().catch(() => "");
      throw new Error(`Paperless API ${method} ${path} failed (${resp.status}): ${text}`);
    }

    if (options?.rawResponse) return resp as unknown as T;
    const ct = resp.headers.get("content-type") ?? "";
    if (ct.includes("application/json")) return (await resp.json()) as T;
    return (await resp.text()) as unknown as T;
  }

  // ── Documents ──────────────────────────────────────────────────────────────

  async searchDocuments(params: {
    query?: string;
    title?: string;
    tags?: number[];
    correspondent?: number;
    documentType?: number;
    ordering?: string;
    page?: number;
    pageSize?: number;
  }): Promise<PaginatedResponse<Document>> {
    const query: Record<string, string> = {};
    if (params.query) query.query = params.query;
    if (params.title) query.title__icontains = params.title;
    if (params.tags?.length) query.tags__id__all = params.tags.join(",");
    if (params.correspondent) query.correspondent__id = String(params.correspondent);
    if (params.documentType) query.document_type__id = String(params.documentType);
    if (params.ordering) query.ordering = params.ordering;
    if (params.page) query.page = String(params.page);
    if (params.pageSize) query.page_size = String(params.pageSize);
    return this.request<PaginatedResponse<Document>>("GET", "/documents/", { query });
  }

  async listDocuments(params?: {
    page?: number;
    pageSize?: number;
    ordering?: string;
  }): Promise<PaginatedResponse<Document>> {
    const query: Record<string, string> = {};
    if (params?.page) query.page = String(params.page);
    if (params?.pageSize) query.page_size = String(params.pageSize);
    if (params?.ordering) query.ordering = params.ordering;
    return this.request<PaginatedResponse<Document>>("GET", "/documents/", { query });
  }

  async getDocument(id: number): Promise<Document> {
    return this.request<Document>("GET", `/documents/${id}/`);
  }

  async getDocumentContent(id: number, maxChars?: number, offset?: number): Promise<{
    content: string;
    totalChars: number;
    truncated: boolean;
  }> {
    const doc = await this.request<Document>("GET", `/documents/${id}/`);
    const content = doc.content ?? "";
    const totalChars = content.length;
    const start = offset ?? 0;
    const slice = maxChars ? content.slice(start, start + maxChars) : content.slice(start);
    return { content: slice, totalChars, truncated: start + slice.length < totalChars };
  }

  async uploadDocument(params: {
    file: Buffer | string;      // Buffer of file contents, or base64 string
    filename: string;
    title?: string;
    created?: string;
    correspondent?: number;
    documentType?: number;
    tags?: number[];
    archiveSerialNumber?: number;
  }): Promise<TaskInfo> {
    const form = new FormData();

    if (Buffer.isBuffer(params.file)) {
      const blob = new Blob([params.file]);
      form.append("document", blob, params.filename);
    } else {
      // base64 string — decode to buffer
      const buf = Buffer.from(params.file, "base64");
      const blob = new Blob([buf]);
      form.append("document", blob, params.filename);
    }

    if (params.title) form.append("title", params.title);
    if (params.created) form.append("created", params.created);
    if (params.correspondent) form.append("correspondent", String(params.correspondent));
    if (params.documentType) form.append("document_type", String(params.documentType));
    if (params.tags?.length) {
      for (const t of params.tags) form.append("tags", String(t));
    }
    if (params.archiveSerialNumber) form.append("archive_serial_number", String(params.archiveSerialNumber));

    return this.request<TaskInfo>("POST", "/documents/post_document/", { formData: form });
  }

  async updateDocument(id: number, data: {
    title?: string;
    correspondent?: number | null;
    documentType?: number | null;
    tags?: number[];
    addTags?: number[];
    removeTags?: number[];
    storagePath?: number | null;
    created?: string;
    archiveSerialNumber?: number | null;
    content?: string;
  }): Promise<Document> {
    // Build PATCH body — Paperless accepts partial updates
    const body: Record<string, unknown> = {};
    if (data.title !== undefined) body.title = data.title;
    if (data.correspondent !== undefined) body.correspondent = data.correspondent;
    if (data.documentType !== undefined) body.document_type = data.documentType;
    if (data.tags !== undefined) body.tags = data.tags;
    if (data.addTags !== undefined) body.add_tags = data.addTags;
    if (data.removeTags !== undefined) body.remove_tags = data.removeTags;
    if (data.storagePath !== undefined) body.storage_path = data.storagePath;
    if (data.created !== undefined) body.created = data.created;
    if (data.archiveSerialNumber !== undefined) body.archive_serial_number = data.archiveSerialNumber;
    if (data.content !== undefined) body.content = data.content;

    return this.request<Document>("PATCH", `/documents/${id}/`, { body });
  }

  async getDocumentFile(id: number, options?: {
    original?: boolean;
    thumbnail?: boolean;
  }): Promise<{ data: string; mimeType: string; filename: string }> {
    const query: Record<string, string> = {};
    if (options?.original) query.original = "true";

    const path = options?.thumbnail ? `/documents/${id}/thumb/` : `/documents/${id}/download/`;
    const resp = await this.request<Response>("GET", path, { query, rawResponse: true });

    const buffer = Buffer.from(await resp.arrayBuffer());
    const mimeType = resp.headers.get("content-type") || "application/octet-stream";
    const disposition = resp.headers.get("content-disposition") || "";
    const filenameMatch = disposition.match(/filename="?([^";\s]+)"?/);
    const filename = filenameMatch?.[1] || `document-${id}${options?.thumbnail ? ".webp" : ".pdf"}`;

    return {
      data: buffer.toString("base64"),
      mimeType,
      filename,
    };
  }

  // ── Tags ───────────────────────────────────────────────────────────────────

  async listTags(params?: { page?: number; pageSize?: number }): Promise<PaginatedResponse<Tag>> {
    const query: Record<string, string> = {};
    if (params?.page) query.page = String(params.page);
    if (params?.pageSize) query.page_size = String(params.pageSize);
    return this.request<PaginatedResponse<Tag>>("GET", "/tags/", { query });
  }

  async createTag(data: {
    name: string;
    match?: string;
    matchingAlgorithm?: number;
    isInboxTag?: boolean;
    colour?: string;
  }): Promise<Tag> {
    const body: Record<string, unknown> = { name: data.name };
    if (data.match !== undefined) body.match = data.match;
    if (data.matchingAlgorithm !== undefined) body.matching_algorithm = data.matchingAlgorithm;
    if (data.isInboxTag !== undefined) body.is_inbox_tag = data.isInboxTag;
    if (data.colour !== undefined) body.colour = data.colour;
    return this.request<Tag>("POST", "/tags/", { body });
  }

  // ── Correspondents ─────────────────────────────────────────────────────────

  async listCorrespondents(params?: {
    page?: number;
    pageSize?: number;
  }): Promise<PaginatedResponse<Correspondent>> {
    const query: Record<string, string> = {};
    if (params?.page) query.page = String(params.page);
    if (params?.pageSize) query.page_size = String(params.pageSize);
    return this.request<PaginatedResponse<Correspondent>>("GET", "/correspondents/", { query });
  }

  async createCorrespondent(data: {
    name: string;
    match?: string;
    matchingAlgorithm?: number;
  }): Promise<Correspondent> {
    const body: Record<string, unknown> = { name: data.name };
    if (data.match !== undefined) body.match = data.match;
    if (data.matchingAlgorithm !== undefined) body.matching_algorithm = data.matchingAlgorithm;
    return this.request<Correspondent>("POST", "/correspondents/", { body });
  }

  // ── Document Types ─────────────────────────────────────────────────────────

  async listDocumentTypes(params?: {
    page?: number;
    pageSize?: number;
  }): Promise<PaginatedResponse<DocumentType>> {
    const query: Record<string, string> = {};
    if (params?.page) query.page = String(params.page);
    if (params?.pageSize) query.page_size = String(params.pageSize);
    return this.request<PaginatedResponse<DocumentType>>("GET", "/document_types/", { query });
  }

  async createDocumentType(data: {
    name: string;
    match?: string;
    matchingAlgorithm?: number;
  }): Promise<DocumentType> {
    const body: Record<string, unknown> = { name: data.name };
    if (data.match !== undefined) body.match = data.match;
    if (data.matchingAlgorithm !== undefined) body.matching_algorithm = data.matchingAlgorithm;
    return this.request<DocumentType>("POST", "/document_types/", { body });
  }

  // ── Bulk Operations ──────────────────────────────────────────────────────────

  async bulkEditDocuments(
    documents: number[],
    method: string,
    parameters: Record<string, unknown> = {}
  ): Promise<{ result: string }> {
    return this.request<{ result: string }>("POST", "/documents/bulk_edit/", {
      body: { documents, method, parameters },
    });
  }

  async reprocessDocuments(documents: number[], remoteOcr?: boolean): Promise<{ result: string }> {
    return this.request<{ result: string }>("POST", "/documents/reprocess/", {
      body: { documents, ...(remoteOcr !== undefined ? { use_original: remoteOcr } : {}) },
    });
  }

  // ── Classification (unified for tags, correspondents, document_types, storage_paths) ──

  async listClassification(
    type: "tags" | "correspondents" | "document_types" | "storage_paths",
    params?: { page?: number; pageSize?: number }
  ): Promise<PaginatedResponse<Record<string, unknown>>> {
    const pathMap: Record<string, string> = {
      tags: "/tags/",
      correspondents: "/correspondents/",
      document_types: "/document_types/",
      storage_paths: "/storage_paths/",
    };
    const query: Record<string, string> = {};
    if (params?.page) query.page = String(params.page);
    if (params?.pageSize) query.page_size = String(params.pageSize);
    return this.request<PaginatedResponse<Record<string, unknown>>>("GET", pathMap[type], { query });
  }

  async createClassification(
    type: string,
    data: Record<string, unknown>
  ): Promise<Record<string, unknown>> {
    const pathMap: Record<string, string> = {
      tags: "/tags/",
      correspondents: "/correspondents/",
      document_types: "/document_types/",
      storage_paths: "/storage_paths/",
    };
    return this.request<Record<string, unknown>>("POST", pathMap[type], { body: data });
  }

  async updateClassification(
    type: string,
    id: number,
    data: Record<string, unknown>
  ): Promise<Record<string, unknown>> {
    const pathMap: Record<string, string> = {
      tags: "/tags/",
      correspondents: "/correspondents/",
      document_types: "/document_types/",
      storage_paths: "/storage_paths/",
    };
    return this.request<Record<string, unknown>>("PATCH", `${pathMap[type]}${id}/`, { body: data });
  }

  // ── Custom Fields ──────────────────────────────────────────────────────────────

  async listCustomFields(params?: {
    page?: number;
    pageSize?: number;
  }): Promise<PaginatedResponse<Record<string, unknown>>> {
    const query: Record<string, string> = {};
    if (params?.page) query.page = String(params.page);
    if (params?.pageSize) query.page_size = String(params.pageSize);
    return this.request<PaginatedResponse<Record<string, unknown>>>("GET", "/custom_fields/", { query });
  }

  async createCustomField(data: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.request<Record<string, unknown>>("POST", "/custom_fields/", { body: data });
  }

  // ── Workflows ──────────────────────────────────────────────────────────────────

  async listWorkflows(params?: {
    page?: number;
    pageSize?: number;
  }): Promise<PaginatedResponse<Record<string, unknown>>> {
    const query: Record<string, string> = {};
    if (params?.page) query.page = String(params.page);
    if (params?.pageSize) query.page_size = String(params.pageSize);
    return this.request<PaginatedResponse<Record<string, unknown>>>("GET", "/workflows/", { query });
  }

  async getWorkflow(id: number): Promise<Record<string, unknown>> {
    return this.request<Record<string, unknown>>("GET", `/workflows/${id}/`);
  }

  async updateWorkflow(id: number, data: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.request<Record<string, unknown>>("PATCH", `/workflows/${id}/`, { body: data });
  }

  // ── Tasks ──────────────────────────────────────────────────────────────────────

  async listTasks(params?: {
    page?: number;
    pageSize?: number;
  }): Promise<PaginatedResponse<Record<string, unknown>>> {
    const query: Record<string, string> = {};
    if (params?.page) query.page = String(params.page);
    if (params?.pageSize) query.page_size = String(params.pageSize);
    return this.request<PaginatedResponse<Record<string, unknown>>>("GET", "/tasks/", { query });
  }

  // ── Filing Options ─────────────────────────────────────────────────────────

  async getFilingOptions(): Promise<FilingOptions> {
    return this.request<FilingOptions>("GET", "/documents/filing_options/");
  }
}
