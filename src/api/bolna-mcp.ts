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

export interface BolnaKnowledgebase {
  ragId: string;
  status: string;
  vectorId: string;
}

export interface BolnaCreatedAgent {
  agentId: string;
}

export interface BolnaCallResult {
  executionId: string;
  status: string;
  message: string;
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

const parseJsonValue = (text: string): unknown => {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
};

const parseAgentsFromToolText = (text: string): BolnaAgentSummary[] => {
  const parsed = parseJsonValue(text);
  if (Array.isArray(parsed)) {
    return parsed.map(normalizeAgent);
  }

  const record = asRecord(parsed);
  const nested = record?.agents ?? record?.data ?? record?.items;
  if (Array.isArray(nested)) {
    return nested.map(normalizeAgent);
  }

  return [];
};

const toolTextFromPayload = (payload?: JsonRpcResponse) =>
  payload?.result?.content?.find((item) => item.type === 'text')?.text || '';

const throwIfToolFailed = (payload: JsonRpcResponse | undefined, fallback: string) => {
  if (payload?.error?.message) {
    throw new BolnaMcpError(502, 'mcp_error', payload.error.message);
  }

  const toolText = toolTextFromPayload(payload);
  if (payload?.result?.isError) {
    const unauthorized = /invalid|expired|unauthorized|api key/i.test(toolText);
    throw new BolnaMcpError(
      unauthorized ? 401 : 502,
      unauthorized ? 'unauthorized' : 'mcp_error',
      toolText || fallback,
    );
  }

  return toolText;
};

const openBolnaSession = async (apiKey: string, mcpUrl: string) => {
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

  return initialized.sessionId;
};

const callBolnaTool = async (
  apiKey: string,
  mcpUrl: string,
  name: string,
  args: Record<string, unknown>,
  sessionId?: string,
) => {
  const activeSession = sessionId || await openBolnaSession(apiKey, mcpUrl);
  const listed = await mcpRequest(
    mcpUrl,
    apiKey,
    {
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: {
        name,
        arguments: args,
      },
    },
    activeSession,
  );

  return throwIfToolFailed(listed.payload, `Bolna MCP could not run ${name}.`);
};

export const listBolnaAgents = async (apiKey: string, mcpUrl = DEFAULT_BOLNA_MCP_URL) => {
  const toolText = await callBolnaTool(apiKey, mcpUrl, 'list_agents', {});
  return parseAgentsFromToolText(toolText);
};

export const createBolnaKnowledgebase = async (
  apiKey: string,
  url: string,
  mcpUrl = DEFAULT_BOLNA_MCP_URL,
): Promise<BolnaKnowledgebase> => {
  const sessionId = await openBolnaSession(apiKey, mcpUrl);
  const createdText = await callBolnaTool(apiKey, mcpUrl, 'create_knowledgebase', { url }, sessionId);
  const created = asRecord(parseJsonValue(createdText)) || {};
  const ragId = readString(created, ['rag_id', 'id']);
  if (!ragId) {
    throw new BolnaMcpError(502, 'mcp_error', 'Bolna MCP did not return a knowledge base id.');
  }

  const detailsText = await callBolnaTool(apiKey, mcpUrl, 'get_knowledgebase', { rag_id: ragId }, sessionId);
  const details = asRecord(parseJsonValue(detailsText)) || created;

  return {
    ragId,
    status: readString(details, ['status']) || readString(created, ['status']) || 'processing',
    vectorId: readString(details, ['vector_id', 'vectorId']),
  };
};

const buildAgentConfig = (name: string, welcome: string, vectorId?: string) => ({
  agent_name: name,
  agent_welcome_message: welcome,
  tasks: [{
    task_type: 'conversation',
    toolchain: {
      execution: 'sequential',
      pipelines: [['transcriber', 'llm', 'synthesizer']],
    },
    tools_config: {
      llm_agent: {
        agent_type: vectorId ? 'knowledgebase_agent' : 'simple_llm_agent',
        agent_flow_type: 'streaming',
        llm_config: {
          provider: 'openai',
          model: 'gpt-4.1-mini',
          max_tokens: 180,
          temperature: 0.2,
          ...(vectorId
            ? {
                rag_config: {
                  vector_store: {
                    provider_config: { vector_id: vectorId },
                  },
                  similarity_top_k: 10,
                },
              }
            : {}),
        },
      },
      synthesizer: {
        provider: 'elevenlabs',
        provider_config: {
          voice: 'Angelica',
          voice_id: 'IkSv4tkouLJ6kYsQA7XD',
          model: 'eleven_v4_turbo',
        },
        stream: true,
        buffer_size: 250,
        audio_format: 'wav',
      },
      transcriber: {
        provider: 'deepgram',
        model: 'nova-3',
        language: 'en',
        stream: true,
        encoding: 'linear16',
        sampling_rate: 16000,
        endpointing: 250,
      },
      input: { provider: 'plivo', format: 'wav' },
      output: { provider: 'plivo', format: 'wav' },
    },
    task_config: {
      call_terminate: 180,
      hangup_after_silence: 12,
    },
  }],
});

export const createBolnaWebsiteAgent = async (
  apiKey: string,
  input: {
    name: string;
    url: string;
    scrapedText: string;
    vectorId?: string;
  },
  mcpUrl = DEFAULT_BOLNA_MCP_URL,
): Promise<BolnaCreatedAgent> => {
  const prompt = [
    `You are a voice agent for ${input.name} (${input.url}).`,
    'Answer questions using only the website content below.',
    'If the answer is not in that content, say you do not know.',
    'Keep every reply short and spoken-friendly.',
    '',
    'Website content:',
    input.scrapedText,
  ].join('\n');

  const toolText = await callBolnaTool(apiKey, mcpUrl, 'create_agent', {
    agent_config: buildAgentConfig(
      `${input.name} agent`,
      `Hi! I can answer questions about ${input.name}. What would you like to know?`,
      input.vectorId,
    ),
    agent_prompts: {
      task_1: {
        system_prompt: prompt,
      },
    },
  });

  const created = asRecord(parseJsonValue(toolText)) || {};
  const agentId = readString(created, ['agent_id', 'id']);
  if (!agentId) {
    throw new BolnaMcpError(502, 'mcp_error', 'Bolna MCP did not return an agent id.');
  }

  return { agentId };
};

export const startBolnaCall = async (
  apiKey: string,
  agentId: string,
  recipientPhoneNumber: string,
  mcpUrl = DEFAULT_BOLNA_MCP_URL,
): Promise<BolnaCallResult> => {
  const toolText = await callBolnaTool(apiKey, mcpUrl, 'start_outbound_call', {
    agent_id: agentId,
    recipient_phone_number: recipientPhoneNumber,
  });

  const result = asRecord(parseJsonValue(toolText)) || {};
  return {
    executionId: readString(result, ['execution_id', 'id']),
    status: readString(result, ['status']) || 'queued',
    message: readString(result, ['message']) || 'done',
  };
};
