# Paperless ChatGPT Plugin

Builds a ChatGPT Agent Plugin ZIP for [Paperless-ngx](https://docs.paperless-ngx.com/) document management via MCP with OAuth/DCR authentication through Cloudflare Access.

## Configure

```bash
cp plugins/paperless/plugin.conf.example plugins/paperless/plugin.conf
# edit plugin.conf with your values
```

Or use environment variables (they override the config file):

| Variable | Purpose |
|----------|---------|
| `PAPERLESS_DOMAIN` | Paperless MCP server hostname |
| `CF_ACCESS_TEAM_DOMAIN` | Cloudflare Access team domain |
| `PLUGIN_VERSION` | Plugin version (default: `0.1.0`) |

## Build

```bash
python3 plugins/paperless/scripts/build.py
```

This renders `plugin.json` and `mcp.json` from templates, validates structure, and creates `plugins/paperless/dist/paperless-plugin-<version>.zip` including the SKILL.md.

## Upload to ChatGPT

1. Go to [chatgpt.com/plugins](https://chatgpt.com/plugins)
2. Click "Upload plugin" or "Install a plugin"
3. Select `plugins/paperless/dist/paperless-plugin-0.1.0.zip`
4. ChatGPT prompts you to authenticate via OAuth (browser login to your Cloudflare Access app)
5. Once authenticated, ChatGPT can manage your Paperless-ngx documents

## How it works

The plugin manifest (`mcp.json`) declares a remote MCP server:

- **URL**: `https://<paperless_domain>/mcp` (streamable HTTP)
- **Auth**: OAuth with Dynamic Client Registration (DCR)
- **Endpoints**: Authorization, token, and registration URLs derived from your Cloudflare Access team domain

## Test

```bash
python3 -m unittest plugins.paperless.tests.test_build -v
```

## Structure

```
plugins/paperless/
├── templates/
│   ├── plugin.json.j2       # Agent Plugins manifest
│   └── mcp.json.j2          # MCP server config with OAuth
├── scripts/
│   └── build.py             # Renders, validates, zips
├── tests/
│   └── test_build.py        # Build tests
├── dist/                    # Build output (gitignored)
├── plugin.conf.example      # Configuration template
└── README.md
```
