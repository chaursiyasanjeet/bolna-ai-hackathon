const http = require('http');

const agents = [
  {
    id: '3c90c3cc-0d44-4b50-8888-8dd25736052a',
    agent_name: 'Support agent',
    agent_status: 'processed',
    created_at: '2026-12-01T10:00:00Z',
  },
];

const sendJson = (res, status, body, headers = {}) => {
  res.writeHead(status, { 'Content-Type': 'application/json', ...headers });
  res.end(JSON.stringify(body));
};

const sendSse = (res, body, headers = {}) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    ...headers,
  });
  res.end(`event: message\ndata: ${JSON.stringify(body)}\n\n`);
};

const readBody = (req) =>
  new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });

const toolResult = (id, value) => ({
  jsonrpc: '2.0',
  id,
  result: {
    content: [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value) }],
  },
});

const toolError = (id, text) => ({
  jsonrpc: '2.0',
  id,
  result: {
    content: [{ type: 'text', text }],
    isError: true,
  },
});

const server = http.createServer(async (req, res) => {
  if (req.method !== 'POST' || req.url !== '/api/mcp') {
    sendJson(res, 501, { error: 'Endpoint not defined' });
    return;
  }

  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ') || auth.trim() === 'Bearer') {
    sendJson(res, 401, {
      error: 'invalid_token',
      error_description: 'No authorization provided',
    });
    return;
  }

  const token = auth.slice('Bearer '.length).trim();
  const raw = await readBody(req);
  const payload = raw ? JSON.parse(raw) : {};

  if (payload.method === 'initialize') {
    sendSse(
      res,
      {
        jsonrpc: '2.0',
        id: payload.id,
        result: {
          protocolVersion: '2025-03-26',
          capabilities: { tools: { listChanged: true } },
          serverInfo: { name: 'Bolna', version: '0.1.0' },
        },
      },
      { 'Mcp-Session-Id': 'mock-session' },
    );
    return;
  }

  if (payload.method === 'notifications/initialized') {
    res.writeHead(202);
    res.end();
    return;
  }

  if (payload.method !== 'tools/call') {
    sendSse(res, {
      jsonrpc: '2.0',
      id: payload.id,
      error: { code: -32601, message: 'Method not found' },
    });
    return;
  }

  if (token === 'bn-invalid') {
    sendSse(res, toolError(payload.id, 'Bolna API key invalid or expired. Provide a valid Bolna API key.'));
    return;
  }

  const tool = payload.params?.name;
  const args = payload.params?.arguments || {};

  if (tool === 'list_agents') {
    sendSse(res, toolResult(payload.id, agents));
    return;
  }

  if (tool === 'create_knowledgebase') {
    sendSse(res, toolResult(payload.id, {
      rag_id: '3c90c3xs0d444b5088228dd25736052a',
      file_name: args.url || 'https://example.com',
      status: 'processing',
      source_type: 'url',
    }));
    return;
  }

  if (tool === 'get_knowledgebase') {
    sendSse(res, toolResult(payload.id, {
      rag_id: args.rag_id || '3c90c3xs0d444b5088228dd25736052a',
      file_name: 'https://example.com',
      status: 'processed',
      vector_id: '77a3473c-c78f-4695-ba56-95b1f4f9e80b',
    }));
    return;
  }

  if (tool === 'create_agent') {
    sendSse(res, toolResult(payload.id, {
      agent_id: '123e4567-e89b-12d3-a456-426655440000',
      state: 'created',
    }));
    return;
  }

  if (tool === 'start_outbound_call') {
    sendSse(res, toolResult(payload.id, {
      message: 'done',
      status: 'queued',
      execution_id: 'e7c1a2b3-4d5e-4f60-8a1b-2c3d4e5f6a7b',
    }));
    return;
  }

  sendSse(res, {
    jsonrpc: '2.0',
    id: payload.id,
    error: { code: -32601, message: 'Method not found' },
  });
});

server.listen(process.env.PORT);
