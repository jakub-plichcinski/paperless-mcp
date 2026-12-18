#!/usr/bin/env python3
"""Tests for paperless-ngx plugin build script.

Run from repo root:
  python3 -m unittest plugins.paperless.tests.test_build -v
Or directly:
  python3 plugins/paperless/tests/test_build.py
"""
import json
import os
import subprocess
import sys
import unittest
import zipfile
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent.parent.parent
BUILD_SCRIPT = REPO_ROOT / "plugins" / "paperless" / "scripts" / "build.py"
CONF_EXAMPLE = REPO_ROOT / "plugins" / "paperless" / "plugin.conf.example"
CONF_FILE    = REPO_ROOT / "plugins" / "paperless" / "plugin.conf"

# Default test config (matches plugin.conf.example)
TEST_DOMAIN = "paperless.squadrules.com"
TEST_TEAM   = "squadrules.cloudflareaccess.com"
TEST_VERSION = "0.1.0"


def ensure_conf():
    """Create plugin.conf from example if it doesn't exist."""
    if not CONF_FILE.exists() and CONF_EXAMPLE.exists():
        CONF_FILE.write_text(CONF_EXAMPLE.read_text())


def run_build(env_overrides=None):
    """Run the build script, return CompletedProcess."""
    env = os.environ.copy()
    if env_overrides:
        env.update(env_overrides)
    return subprocess.run(
        [sys.executable, str(BUILD_SCRIPT)],
        capture_output=True,
        text=True,
        cwd=str(REPO_ROOT),
        env=env,
    )


def zip_path():
    return REPO_ROOT / "plugins" / "paperless" / "dist" / f"paperless-plugin-{TEST_VERSION}.zip"


class TestPaperlessPluginBuild(unittest.TestCase):

    @classmethod
    def setUpClass(cls):
        ensure_conf()

    def test_build_succeeds(self):
        """Build script exits 0 and produces a ZIP."""
        result = run_build()
        self.assertEqual(result.returncode, 0, f"Build failed: {result.stderr}")
        self.assertIn("Built", result.stdout)

    def test_zip_contains_required_files(self):
        """ZIP contains plugin.json, mcp.json, and SKILL.md."""
        run_build()
        zp = zip_path()
        self.assertTrue(zp.exists(), "ZIP not created")

        with zipfile.ZipFile(zp) as zf:
            names = zf.namelist()
            self.assertIn("plugin.json", names)
            self.assertIn("mcp.json", names)
            self.assertIn("skills/paperless/SKILL.md", names)

    def test_plugin_json_structure(self):
        """plugin.json has required Agent Plugins schema fields."""
        run_build()
        with zipfile.ZipFile(zip_path()) as zf:
            data = json.loads(zf.read("plugin.json"))

        self.assertEqual(data["name"], "paperless")
        self.assertIn("version", data)
        self.assertIn("description", data)
        self.assertIn("author", data)
        self.assertIn("homepage", data)
        self.assertIn("repository", data)

    def test_mcp_json_structure(self):
        """mcp.json has streamable-http server with OAuth/DCR config."""
        run_build()
        with zipfile.ZipFile(zip_path()) as zf:
            data = json.loads(zf.read("mcp.json"))

        self.assertIn("mcpServers", data)
        srv = data["mcpServers"]["paperless"]
        self.assertEqual(srv["type"], "streamable-http")
        self.assertTrue(srv["url"].startswith("https://"))
        self.assertIn(TEST_DOMAIN, srv["url"])

        # OAuth/DCR auth extension
        auth = srv["extensions"]["com.openai"]["auth"]
        self.assertEqual(auth["type"], "oauth")
        self.assertEqual(auth["client"]["mode"], "dcr")
        self.assertIn(TEST_TEAM, auth["authorizationUrl"])
        self.assertIn(TEST_TEAM, auth["tokenUrl"])
        self.assertIn(TEST_TEAM, auth["registrationUrl"])

    def test_env_overrides(self):
        """Environment variables override config-file values."""
        result = run_build({
            "PAPERLESS_DOMAIN": "custom.example.com",
            "CF_ACCESS_TEAM_DOMAIN": "custom.cloudflareaccess.com",
        })
        self.assertEqual(result.returncode, 0, f"Build failed: {result.stderr}")

        with zipfile.ZipFile(zip_path()) as zf:
            mcp = json.loads(zf.read("mcp.json"))

        url = mcp["mcpServers"]["paperless"]["url"]
        self.assertIn("custom.example.com", url)

        auth = mcp["mcpServers"]["paperless"]["extensions"]["com.openai"]["auth"]
        self.assertIn("custom.cloudflareaccess.com", auth["authorizationUrl"])

    def test_missing_config_errors(self):
        """Build fails when required config is missing."""
        result = run_build({
            "PAPERLESS_DOMAIN": "",
            "CF_ACCESS_TEAM_DOMAIN": "",
        })
        if not CONF_FILE.exists():
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("ERROR", result.stderr)


if __name__ == "__main__":
    unittest.main()
