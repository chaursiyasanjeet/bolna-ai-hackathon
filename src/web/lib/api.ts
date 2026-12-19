export interface APIWebsite {
  id: string;
  url: string;
  name?: string;
  status: 'pending' | 'completed' | 'failed';
  vapi_agent_id?: string;
  embed_code?: string;
  bolna_agent_id?: string | null;
  knowledgebase_id?: string | null;
  inbound_number?: string | null;
  provider?: string | null;
  scraped_preview?: string | null;
  created_at: string;
}

interface APIError {
  message: string;
  status: number;
}

const readErrorMessage = async (response: Response, fallback: string) => {
  try {
    const body = await response.json() as { detail?: unknown; message?: string };
    if (typeof body.detail === 'string') return body.detail;
    if (typeof body.message === 'string') return body.message;
  } catch {
    // Keep the fallback when the error body is not JSON.
  }
  return fallback;
};

const handleResponse = async <T>(response: Response): Promise<T> => {
  if (!response.ok) {
    const error: APIError = {
      message: await readErrorMessage(response, `Request failed with status ${response.status}`),
      status: response.status,
    };
    throw new Error(error.message);
  }
  return response.json();
};

export const fetchWebsites = async (): Promise<APIWebsite[]> => {
  const response = await fetch('/api/websites');
  return handleResponse<APIWebsite[]>(response);
};

export const createWebsite = async (url: string, name: string): Promise<APIWebsite> => {
  const response = await fetch('/api/websites', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ url, name }),
  });
  return handleResponse<APIWebsite>(response);
};

export const fetchWebsite = async (id: string): Promise<APIWebsite> => {
  const response = await fetch(`/api/websites/${id}`);
  return handleResponse<APIWebsite>(response);
};

export const deleteWebsite = async (id: string): Promise<void> => {
  const response = await fetch(`/api/websites/${id}`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    throw new Error(await readErrorMessage(response, `Failed to delete website with status ${response.status}`));
  }
};

export interface BolnaAgentSummary {
  id: string;
  name: string;
  status: string;
  createdAt: string;
}

interface BolnaAgentsResponse {
  source: 'bolna-mcp';
  tool: 'list_agents';
  agents: BolnaAgentSummary[];
}

export const fetchBolnaAgents = async (): Promise<BolnaAgentSummary[]> => {
  const response = await fetch('/api/bolna/agents');
  if (!response.ok) {
    throw new Error(await readErrorMessage(response, `Failed to list Bolna agents with status ${response.status}`));
  }
  const body = await response.json() as BolnaAgentsResponse;
  return body.agents;
};

export const callAgent = async (websiteId: string, number: string): Promise<{ number?: string; execution_id?: string }> => {
  const response = await fetch(`/api/agents/${websiteId}/call`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ number }),
  });
  if (!response.ok) {
    throw new Error(await readErrorMessage(response, `Failed to start call with status ${response.status}`));
  }
  return response.json().catch(() => ({}));
};
