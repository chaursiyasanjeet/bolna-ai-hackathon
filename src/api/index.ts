import { Hono } from 'hono';
import { cors } from "hono/cors"
import { BolnaMcpError, listBolnaAgents } from './bolna-mcp';

type AppBindings = Env & {
  BOLNA_API_KEY?: string;
  BOLNA_MCP_URL?: string;
};

const app = new Hono<{ Bindings: AppBindings }>()
  .basePath('api');

app.use(cors({
  origin: "*"
}))

app.get('/ping', (c) => c.json({ message: `Pong! ${Date.now()}` }));

app.get('/bolna/agents', async (c) => {
  const apiKey = c.env.BOLNA_API_KEY?.trim();
  if (!apiKey) {
    return c.json({
      error: 'not_configured',
      message: 'Set BOLNA_API_KEY to list agents through Bolna MCP.',
    }, 503);
  }

  try {
    const agents = await listBolnaAgents(apiKey, c.env.BOLNA_MCP_URL);
    return c.json({
      source: 'bolna-mcp',
      tool: 'list_agents',
      agents,
    });
  } catch (error) {
    if (error instanceof BolnaMcpError) {
      return c.json({
        error: error.code,
        message: error.message,
      }, error.status as 401 | 502);
    }

    return c.json({
      error: 'mcp_error',
      message: 'Bolna MCP could not be reached.',
    }, 502);
  }
});

export default app;
