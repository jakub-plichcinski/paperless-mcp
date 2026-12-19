# paperless-mcp

MCP server for [Paperless-ngx](https://docs.paperless-ngx.com/) with OAuth authentication via Cloudflare Access. Exposes core document management operations to AI assistants through the Model Context Protocol.

Designed for ChatGPT plugin compatibility with Dynamic Client Registration (DCR) through Cloudflare Access.

## Tools

| Tool | Description |
|------|-------------|
| `search_documents` | Full-text search with query/text/title modes |
| `list_documents` | Paginated document listing |
| `get_document` | Full metadata for one document |
| `get_document_content` | Extracted text with character pagination |
| `upload_document` | Upload new document (base64 + filename) |
| `update_document` | Update metadata (tags, correspondent, type, title) |
| `list_tags` | List all tags |
| `create_tag` | Create a new tag |
| `list_correspondents` | List all correspondents |
| `create_correspondent` | Create a new correspondent |
| `list_document_types` | List all document types |
| `create_document_type` | Create a new document type |
| `get_filing_options` | All tags, correspondents, types, paths, fields in one call |

No delete operations are provided.

## Quick Start

### Environment

```bash
cp .env.example .env
# Edit .env with your Paperless-ngx URL and API token
```

### Run locally

```bash
npm install
npm run build
PAPERLESS_URL=http://localhost:8000 PAPERLESS_API_TOKEN=your-token npm start
```

### Run with Docker

```bash
docker build -t paperless-mcp .
docker run -p 3002:3002 \
  -e PAPERLESS_URL=http://host.docker.internal:8000 \
  -e PAPERLESS_API_TOKEN=your-token \
  paperless-mcp
```

### MCP client configuration

```json
{
  "mcpServers": {
    "paperless": {
      "url": "http://127.0.0.1:3002/mcp"
    }
  }
}
```

## Architecture

```
ChatGPT → Cloudflare Access (OAuth/DCR) → Cloudflare Tunnel → paperless-mcp (127.0.0.1:3002)
                                                                    ↓
                                                              Paperless-ngx API
```

- **Transport**: Streamable HTTP at `/mcp` endpoint
- **Auth**: Cloudflare Access handles OAuth/DCR; the server trusts that requests reaching it are authenticated
- **Paperless auth**: Token-based (`PAPERLESS_API_TOKEN` env var)

## ChatGPT Plugin

### Build

```bash
python3 plugins/paperless/scripts/build.py
```

This creates `plugins/paperless/dist/paperless-plugin-1.0.0.zip` with:
- `.app.json` - App ID reference
- `.codex-plugin/plugin.json` - Plugin metadata
- `skills/paperless/SKILL.md` - Tool documentation for ChatGPT

### Register in ChatGPT

**Verified path** (tested 2026-12-18):

1. Go to [chatgpt.com](https://chatgpt.com) → Settings → Plugins → "Add custom MCP server"
2. Register your MCP server URL (`https://paperless.squadrules.com/mcp`)
3. ChatGPT creates an app-backed private plugin with OAuth/DCR
4. Upload the plugin ZIP to associate the SKILL.md with your registered app

**Why this works**: Native ChatGPT MCP registration creates a real Connect dialog and exposes cloud tools. Standalone ZIP uploads without prior registration do not expose tools.

### Upload Plugin

After registering the MCP server in ChatGPT:

1. Go to [chatgpt.com/plugins](https://chatgpt.com/plugins)
2. Upload `plugins/paperless/dist/paperless-plugin-1.0.0.zip`
3. ChatGPT associates the SKILL.md with your registered app
4. Tools become available in ChatGPT

See [plugins/paperless/README.md](plugins/paperless/README.md) for build details.

## Configuration

| Variable | Required | Description |
|----------|----------|-------------|
| `PAPERLESS_URL` | Yes | Paperless-ngx base URL (e.g. `http://paperless:8000`) |
| `PAPERLESS_API_TOKEN` | Yes | Paperless API token |
| `PORT` | No | Server port (default: `3002`) |

## Cloudflare Access Setup

1. Create a Cloudflare Tunnel pointing to `http://127.0.0.1:3002`
2. Create a Cloudflare Access application for the tunnel hostname
3. Enable OAuth/DCR on the Access application
4. Add the ChatGPT OAuth callback URL to the DCR `allowed_uris`
5. Configure the plugin's `mcp.json` with your Access team domain

## Development

```bash
npm install
npm run build
npm test
```

## License

MIT
