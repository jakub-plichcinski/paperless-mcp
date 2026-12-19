#!/usr/bin/env node
/**
 * Smoke test for paperless-mcp server.
 * 
 * Tests the critical path:
 * 1. Health endpoint responds
 * 2. MCP protocol works (tools/list)
 * 3. One actual tool call succeeds (list_documents)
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
  if (toolCount === 0) {
    fail('tools/list returned 0 tools');
  }
  
  log(`✓ tools/list passed: ${toolCount} tools available`);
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

async function main() {
  const baseUrl = process.argv[2] || DEFAULT_URL;
  log(`Starting smoke test against ${baseUrl}`);
  
  try {
    await testHealth(baseUrl);
    await testToolsList(baseUrl);
    await testListDocuments(baseUrl);
    
    log('');
    log('✓ All smoke tests passed');
    process.exit(0);
  } catch (err) {
    fail(err.message);
  }
}

main();
