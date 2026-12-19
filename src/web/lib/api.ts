// API client for Zukii backend
const API_BASE = 'https://zukii-backend.onrender.com/api';

export interface APIWebsite {
  id: string;
  url: string;
  name?: string;
  status: 'pending' | 'completed' | 'failed';
  vapi_agent_id?: string;
  embed_code?: string;
  bolna_agent_id?: string | null;
  inbound_number?: string | null;
  provider?: string | null;
  created_at: string;
}

interface APIError {
  message: string;
  status: number;
}

const handleResponse = async <T>(response: Response): Promise<T> => {
  if (!response.ok) {
    const error: APIError = {
      message: `Request failed with status ${response.status}`,
      status: response.status,
    };
    throw error;
  }
  return response.json();
};

// Get all websites
export const fetchWebsites = async (): Promise<APIWebsite[]> => {
  const response = await fetch(`${API_BASE}/websites`);
  return handleResponse<APIWebsite[]>(response);
};

// Add a new website
export const createWebsite = async (url: string, name: string): Promise<APIWebsite> => {
  const response = await fetch(`${API_BASE}/websites`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ url, name }),
  });
  return handleResponse<APIWebsite>(response);
};

// Get a single website by ID
export const fetchWebsite = async (id: string): Promise<APIWebsite> => {
  const response = await fetch(`${API_BASE}/websites/${id}`);
  return handleResponse<APIWebsite>(response);
};

// Delete a website
export const deleteWebsite = async (id: string): Promise<void> => {
  const response = await fetch(`${API_BASE}/websites/${id}`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    throw new Error(`Failed to delete website with status ${response.status}`);
  }
};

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

// List Bolna account agents through the local MCP integration
export const fetchBolnaAgents = async (): Promise<BolnaAgentSummary[]> => {
  const response = await fetch('/api/bolna/agents');
  if (!response.ok) {
    throw new Error(await readErrorMessage(response, `Failed to list Bolna agents with status ${response.status}`));
  }
  const body = await response.json() as BolnaAgentsResponse;
  return body.agents;
};

// Trigger an outbound call so the agent rings the given number
export const callAgent = async (websiteId: string, number: string): Promise<{ number?: string }> => {
  const response = await fetch(`${API_BASE}/agents/${websiteId}/call`, {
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
