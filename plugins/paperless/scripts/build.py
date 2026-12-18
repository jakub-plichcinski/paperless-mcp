#!/usr/bin/env python3
"""Build paperless-ngx ChatGPT Agent Plugin ZIP.

Reads plugins/paperless/plugin.conf (key=value) for configuration,
renders plugin.json and mcp.json from Jinja2 templates, validates
structure, and creates a distributable ZIP including the SKILL.md.

Environment variables override config-file values:
  PAPERLESS_DOMAIN, CF_ACCESS_TEAM_DOMAIN, PLUGIN_VERSION

Usage:
  python3 plugins/paperless/scripts/build.py
"""
import json
import os
import sys
import zipfile
from pathlib import Path

try:
    from jinja2 import Template
except ImportError:
    print("ERROR: jinja2 required — pip install jinja2", file=sys.stderr)
    sys.exit(1)

# ── paths ──────────────────────────────────────────────────────────────
PLUGIN_DIR = Path(__file__).resolve().parent.parent          # plugins/paperless/
REPO_ROOT  = PLUGIN_DIR.parent.parent                        # repo root
TEMPLATES  = PLUGIN_DIR / "templates"
CONF_FILE  = PLUGIN_DIR / "plugin.conf"
DIST_DIR   = PLUGIN_DIR / "dist"
SKILL_SRC  = REPO_ROOT / ".qoder" / "skills" / "paperless" / "SKILL.md"

# ── config ─────────────────────────────────────────────────────────────
def load_config() -> dict:
    """Merge plugin.conf + env overrides."""
    cfg: dict = {}

    # 1. config file (key=value, blank lines and # comments ignored)
    if CONF_FILE.exists():
        for line in CONF_FILE.read_text().splitlines():
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            key, _, value = line.partition("=")
            cfg[key.strip()] = value.strip()

    # 2. env overrides
    for env_key, cfg_key in [
        ("PAPERLESS_DOMAIN",        "paperless_domain"),
        ("CF_ACCESS_TEAM_DOMAIN",   "cf_access_team_domain"),
        ("PLUGIN_VERSION",          "plugin_version"),
    ]:
        val = os.environ.get(env_key)
        if val:
            cfg[cfg_key] = val

    # 3. defaults
    cfg.setdefault("plugin_version", "0.1.0")

    # 4. validate required
    missing = [k for k in ("paperless_domain", "cf_access_team_domain") if k not in cfg]
    if missing:
        print(
            f"ERROR: missing config: {', '.join(missing)}\n"
            f"  Create {CONF_FILE} (see plugin.conf.example) or set env vars.",
            file=sys.stderr,
        )
        sys.exit(1)

    return cfg

# ── render ─────────────────────────────────────────────────────────────
def render(name: str, ctx: dict) -> str:
    tpl = (TEMPLATES / name).read_text()
    return Template(tpl).render(**ctx)

# ── validate ───────────────────────────────────────────────────────────
def validate_plugin(data: dict):
    for key in ("name", "description", "author"):
        if key not in data:
            die(f"plugin.json missing required field: {key}")

def validate_mcp(data: dict, domain: str):
    if "mcpServers" not in data:
        die("mcp.json missing mcpServers")
    srv = data["mcpServers"].get("paperless")
    if not srv:
        die("mcp.json missing mcpServers.paperless")
    if srv.get("type") != "streamable-http":
        die("mcp.json paperless server type must be streamable-http")
    url = srv.get("url", "")
    if not url.startswith("https://"):
        die("mcp.json paperless URL must be https")
    if domain not in url:
        die(f"mcp.json URL does not contain expected domain '{domain}': {url}")

def die(msg: str):
    print(f"ERROR: {msg}", file=sys.stderr)
    sys.exit(1)

# ── main ───────────────────────────────────────────────────────────────
def main():
    cfg = load_config()
    domain = cfg["paperless_domain"]
    version = cfg["plugin_version"]

    plugin_json_str = render("plugin.json.j2", cfg)
    mcp_json_str    = render("mcp.json.j2",    cfg)

    plugin_data = json.loads(plugin_json_str)
    mcp_data    = json.loads(mcp_json_str)

    validate_plugin(plugin_data)
    validate_mcp(mcp_data, domain)

    DIST_DIR.mkdir(parents=True, exist_ok=True)
    zip_name = f"paperless-plugin-{version}.zip"
    zip_path = DIST_DIR / zip_name

    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("plugin.json", json.dumps(plugin_data, indent=2) + "\n")
        zf.writestr("mcp.json",    json.dumps(mcp_data, indent=2) + "\n")
        if SKILL_SRC.exists():
            zf.write(SKILL_SRC, "skills/paperless/SKILL.md")
        else:
            print(f"WARNING: SKILL.md not found at {SKILL_SRC}", file=sys.stderr)

    print(f"Built {zip_path}")
    print(f"  paperless_domain: {domain}")
    print(f"  version:          {version}")

if __name__ == "__main__":
    main()
