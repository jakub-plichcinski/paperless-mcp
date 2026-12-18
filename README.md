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

Build a ChatGPT Agent Plugin ZIP:

```bash
cp plugins/paperless/plugin.conf.example plugins/paperless/plugin.conf
# Edit plugin.conf with your domains
python3 plugins/paperless/scripts/build.py
```

Upload the resulting ZIP from `plugins/paperless/dist/` to ChatGPT.

See [plugins/paperless/README.md](plugins/paperless/README.md) for details.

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
