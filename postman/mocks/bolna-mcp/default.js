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

  if (payload.method === 'tools/call' && payload.params?.name === 'list_agents') {
    if (token === 'bn-invalid') {
      sendSse(res, {
        jsonrpc: '2.0',
        id: payload.id,
        result: {
          content: [{ type: 'text', text: 'Bolna API key invalid or expired. Provide a valid Bolna API key.' }],
          isError: true,
        },
      });
      return;
    }

    sendSse(res, {
      jsonrpc: '2.0',
      id: payload.id,
      result: {
        content: [{ type: 'text', text: JSON.stringify(agents) }],
      },
    });
    return;
  }

  sendSse(res, {
    jsonrpc: '2.0',
    id: payload.id,
    error: { code: -32601, message: 'Method not found' },
  });
});

server.listen(process.env.PORT);
