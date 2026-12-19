const DEFAULT_BOLNA_MCP_URL = 'https://mcp.bolna.ai/api/mcp';

interface JsonRpcResponse {
  jsonrpc?: string;
  id?: number | string;
  result?: {
    content?: Array<{ type?: string; text?: string }>;
    isError?: boolean;
  };
  error?: {
    code?: number;
    message?: string;
  };
}

export interface BolnaAgentSummary {
  id: string;
  name: string;
  status: string;
  createdAt: string;
}

export class BolnaMcpError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const parseMcpPayload = (body: string): JsonRpcResponse => {
  const dataLines = body
    .split('\n')
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice(5).trim())
    .filter(Boolean);

  const jsonText = dataLines.length > 0 ? dataLines.join('') : body.trim();
  if (!jsonText) {
    throw new BolnaMcpError(502, 'mcp_error', 'Bolna MCP returned an empty response.');
  }

  try {
    return JSON.parse(jsonText) as JsonRpcResponse;
  } catch {
    throw new BolnaMcpError(502, 'mcp_error', 'Bolna MCP returned a response that was not JSON.');
  }
};

const mcpRequest = async (
  mcpUrl: string,
  apiKey: string,
  payload: Record<string, unknown>,
  sessionId?: string,
) => {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
    Authorization: `Bearer ${apiKey}`,
  };

  if (sessionId) {
    headers['Mcp-Session-Id'] = sessionId;
  }

  const response = await fetch(mcpUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  const nextSessionId = response.headers.get('mcp-session-id') || sessionId;
  const text = await response.text();

  if (response.status === 401 || response.status === 403) {
    throw new BolnaMcpError(401, 'unauthorized', 'Bolna MCP rejected the API key.');
  }

  if (!response.ok) {
    throw new BolnaMcpError(502, 'mcp_error', `Bolna MCP request failed with status ${response.status}.`);
  }

  return {
    sessionId: nextSessionId || undefined,
    payload: text ? parseMcpPayload(text) : undefined,
  };
};

const asRecord = (value: unknown): Record<string, unknown> | null => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
};

const readString = (record: Record<string, unknown>, keys: string[]) => {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) {
      return value;
    }
  }
  return '';
};

const normalizeAgent = (value: unknown, index: number): BolnaAgentSummary => {
  const record = asRecord(value) || {};
  return {
    id: readString(record, ['id', 'agent_id']) || `agent-${index + 1}`,
    name: readString(record, ['agent_name', 'name']) || 'Untitled agent',
    status: readString(record, ['agent_status', 'status']) || 'unknown',
    createdAt: readString(record, ['created_at', 'createdAt']),
  };
};

const parseAgentsFromToolText = (text: string): BolnaAgentSummary[] => {
  try {
    const parsed = JSON.parse(text) as unknown;
    if (Array.isArray(parsed)) {
      return parsed.map(normalizeAgent);
    }

    const record = asRecord(parsed);
    const nested = record?.agents ?? record?.data ?? record?.items;
    if (Array.isArray(nested)) {
      return nested.map(normalizeAgent);
    }
  } catch {
    // Fall through and treat the tool text as a single unstructured result.
  }

  return [];
};

export const listBolnaAgents = async (apiKey: string, mcpUrl = DEFAULT_BOLNA_MCP_URL) => {
  const initialized = await mcpRequest(mcpUrl, apiKey, {
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: {
      protocolVersion: '2025-03-26',
      capabilities: {},
      clientInfo: { name: 'zukii', version: '0.1.0' },
    },
  });

  await mcpRequest(
    mcpUrl,
    apiKey,
    {
      jsonrpc: '2.0',
      method: 'notifications/initialized',
    },
    initialized.sessionId,
  );

  const listed = await mcpRequest(
    mcpUrl,
    apiKey,
    {
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: {
        name: 'list_agents',
        arguments: {},
      },
    },
    initialized.sessionId,
  );

  if (listed.payload?.error?.message) {
    throw new BolnaMcpError(502, 'mcp_error', listed.payload.error.message);
  }

  const toolText = listed.payload?.result?.content?.find((item) => item.type === 'text')?.text || '';

  if (listed.payload?.result?.isError) {
    const unauthorized = /invalid|expired|unauthorized|api key/i.test(toolText);
    throw new BolnaMcpError(
      unauthorized ? 401 : 502,
      unauthorized ? 'unauthorized' : 'mcp_error',
      toolText || 'Bolna MCP could not list agents.',
    );
  }

  return parseAgentsFromToolText(toolText);
};
