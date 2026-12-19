#!/usr/bin/env node
/**
 * Smoke test for paperless-mcp server.
 *
 * Tests the critical path:
 * 1. Health endpoint responds
 * 2. MCP protocol works (tools/list) — verifies 24 tools registered
 * 3. list_documents succeeds (core read path)
 * 4. list_classification succeeds (consolidated classification tool)
 *
 * Usage:
 *   node scripts/smoke-test.js [url]
 *
 * Defaults to http://localhost:3002 if no URL provided.
 * Exit code 0 = pass, non-zero = fail.
 *
 * Designed to be called from Ansible verify.yml or CI.
 */

import http from 'node:http';

const DEFAULT_URL = 'http://localhost:3002';
const TIMEOUT_MS = 10000;

function log(msg) {
  console.log(`[smoke-test] ${msg}`);
}

function fail(msg) {
  console.error(`[smoke-test] FAIL: ${msg}`);
  process.exit(1);
}

function httpRequest(url, options = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(url, {
      method: options.method || 'GET',
      headers: options.headers || {},
      timeout: TIMEOUT_MS,
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        resolve({ status: res.statusCode, data, headers: res.headers });
      });
    });
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Request timeout'));
    });
    if (options.body) {
      req.write(options.body);
    }
    req.end();
  });
}

async function testHealth(baseUrl) {
  log('Testing /health endpoint...');
  const res = await httpRequest(`${baseUrl}/health`);
  if (res.status !== 200) {
    fail(`Health check returned ${res.status}, expected 200`);
  }
  const body = JSON.parse(res.data);
  if (body.status !== 'ok') {
    fail(`Health check status is "${body.status}", expected "ok"`);
  }
  log(`✓ Health check passed: ${body.server} v${body.version}`);
  return body;
}

async function testToolsList(baseUrl) {
  log('Testing MCP tools/list...');
  const res = await httpRequest(`${baseUrl}/mcp`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json, text/event-stream',
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/list',
      params: {},
    }),
  });
  
  if (res.status !== 200) {
    fail(`tools/list returned HTTP ${res.status}`);
  }
  
  // Parse SSE response
  const lines = res.data.split('\n');
  const dataLine = lines.find(l => l.startsWith('data: '));
  if (!dataLine) {
    fail('tools/list response did not contain SSE data line');
  }
  
  const json = JSON.parse(dataLine.substring(6));
  if (json.error) {
    fail(`tools/list returned error: ${json.error.message}`);
  }
  if (!json.result || !json.result.tools) {
    fail('tools/list response missing result.tools');
  }
  
  const toolCount = json.result.tools.length;
  if (toolCount !== 25) {
    fail(`tools/list returned ${toolCount} tools, expected 25`);
  }

  const toolNames = json.result.tools.map(t => t.name).sort();
  const required = [
    'bulk_edit_documents', 'list_classification', 'create_classification',
    'update_classification', 'list_custom_fields', 'create_custom_field',
    'list_workflows', 'get_workflow', 'update_workflow', 'list_tasks',
    'reprocess_documents', 'search_documents', 'list_documents',
    'get_document', 'upload_document', 'update_document',
    'get_filing_options', 'get_document_content', 'get_document_file',
  ];
  for (const name of required) {
    if (!toolNames.includes(name)) {
      fail(`tools/list missing required tool: ${name}`);
    }
  }

  log(`✓ tools/list passed: ${toolCount} tools available (all required tools present)`);
  return json.result.tools;
}

async function testListDocuments(baseUrl) {
  log('Testing list_documents tool call...');
  const res = await httpRequest(`${baseUrl}/mcp`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json, text/event-stream',
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: {
        name: 'list_documents',
        arguments: { pageSize: 1 },
      },
    }),
  });
  
  if (res.status !== 200) {
    fail(`list_documents returned HTTP ${res.status}`);
  }
  
  // Parse SSE response
  const lines = res.data.split('\n');
  const dataLine = lines.find(l => l.startsWith('data: '));
  if (!dataLine) {
    fail('list_documents response did not contain SSE data line');
  }
  
  const json = JSON.parse(dataLine.substring(6));
  if (json.error) {
    fail(`list_documents returned error: ${json.error.message}`);
  }
  if (!json.result || !json.result.content) {
    fail('list_documents response missing result.content');
  }
  
  // The tool returns text content with JSON
  const content = json.result.content[0];
  if (content.type !== 'text') {
    fail(`list_documents returned content type "${content.type}", expected "text"`);
  }
  
  const toolResult = JSON.parse(content.text);
  if (toolResult.isError) {
    fail(`list_documents tool returned error: ${toolResult.text || 'unknown'}`);
  }
  
  log(`✓ list_documents passed: retrieved documents successfully`);
  return toolResult;
}

async function testListClassification(baseUrl) {
  log('Testing list_classification tool call...');
  const res = await httpRequest(`${baseUrl}/mcp`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json, text/event-stream',
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: {
        name: 'list_classification',
        arguments: { type: 'tags', pageSize: 1 },
      },
    }),
  });

  if (res.status !== 200) {
    fail(`list_classification returned HTTP ${res.status}`);
  }

  const lines = res.data.split('\n');
  const dataLine = lines.find(l => l.startsWith('data: '));
  if (!dataLine) {
    fail('list_classification response did not contain SSE data line');
  }

  const json = JSON.parse(dataLine.substring(6));
  if (json.error) {
    fail(`list_classification returned error: ${json.error.message}`);
  }
  if (!json.result || !json.result.content) {
    fail('list_classification response missing result.content');
  }

  const content = json.result.content[0];
  if (content.type !== 'text') {
    fail(`list_classification returned content type "${content.type}", expected "text"`);
  }

  const toolResult = JSON.parse(content.text);
  if (toolResult.isError) {
    fail(`list_classification tool returned error: ${toolResult.text || 'unknown'}`);
  }

  log(`✓ list_classification passed: retrieved tags successfully`);
  return toolResult;
}

async function main() {
  const baseUrl = process.argv[2] || DEFAULT_URL;
  log(`Starting smoke test against ${baseUrl}`);
  
  try {
    await testHealth(baseUrl);
    await testToolsList(baseUrl);
    await testListDocuments(baseUrl);
    await testListClassification(baseUrl);
    
    log('');
    log('✓ All smoke tests passed');
    process.exit(0);
  } catch (err) {
    fail(err.message);
  }
}

main();
