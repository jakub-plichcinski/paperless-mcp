# Smoke Test Integration

## Overview

The `scripts/smoke-test.js` script verifies the paperless-mcp server is operational. It tests:

1. **Health endpoint** — `/health` returns 200 with `{"status":"ok"}`
2. **MCP protocol** — `tools/list` returns the available tools
3. **Tool execution** — `list_documents` successfully retrieves documents from Paperless

## Usage

```bash
# Test local server
node scripts/smoke-test.js

# Test remote server
node scripts/smoke-test.js http://192.168.178.40:3002

# Test with custom timeout (env var)
TIMEOUT_MS=15000 node scripts/smoke-test.js http://example.com:3002
```

**Exit codes:**
- `0` — all tests passed
- `1` — one or more tests failed

## Integration with homelab verify.yml

The smoke test is designed to be called from the homelab repository's `verify.yml` playbook as a post-deployment verification step.

### Example Ansible task (for homelab repo)

```yaml
- name: Verify paperless-mcp is operational
  ansible.builtin.command:
    cmd: node /opt/homelab/paperless-mcp/scripts/smoke-test.js http://127.0.0.1:3002
  register: smoke_test_result
  changed_when: false
  failed_when: smoke_test_result.rc != 0
  when: manage_paperless_mcp | bool
```

### Alternative: Run from control node

If the script is not deployed to the host, run it from the control node:

```yaml
- name: Verify paperless-mcp from control node
  ansible.builtin.command:
    cmd: node scripts/smoke-test.js http://{{ ansible_host }}:3002
  delegate_to: localhost
  register: smoke_test_result
  changed_when: false
  failed_when: smoke_test_result.rc != 0
  when: manage_paperless_mcp | bool
```

## What the smoke test does NOT cover

- OAuth/DCR authentication (requires Cloudflare Access headers)
- ChatGPT plugin connectivity
- Actual document upload/consumption
- Error handling for invalid inputs
- Performance under load

These are out of scope for a smoke test. Use integration tests or manual testing for deeper verification.

## Script design decisions

- **Node.js** — matches the server runtime, no additional dependencies
- **No external libraries** — uses only Node.js built-in `http` module
- **SSE parsing** — handles the Server-Sent Events response format
- **Timeout handling** — fails fast if the server is unresponsive
- **Clear output** — each test logs pass/fail with context
- **Exit codes** — standard Unix convention for CI/CD integration

## Future enhancements

- Add option to test specific tools (e.g., `--test upload`)
- Add JSON output mode for machine parsing
- Add retry logic for transient failures
- Add option to skip certain tests
