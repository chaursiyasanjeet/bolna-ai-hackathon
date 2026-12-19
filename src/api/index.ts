import { Hono } from 'hono';
import { cors } from "hono/cors"
import {
  BolnaMcpError,
  createBolnaKnowledgebase,
  createBolnaWebsiteAgent,
  listBolnaAgents,
  startBolnaCall,
} from './bolna-mcp';
import { ScrapeError, scrapeWebsite } from './scrape';
import {
  deleteWebsite,
  getWebsite,
  insertWebsite,
  listWebsites,
  toPublicWebsite,
  updateWebsite,
  type WebsiteRecord,
} from './websites';

type AppBindings = Env & {
  BOLNA_API_KEY?: string;
  BOLNA_MCP_URL?: string;
};

const app = new Hono<{ Bindings: AppBindings }>()
  .basePath('api');

app.use(cors({
  origin: "*"
}))

const jsonError = (error: unknown) => {
  if (error instanceof BolnaMcpError || error instanceof ScrapeError) {
    return {
      body: { error: error.code, message: error.message },
      status: error.status,
    };
  }

  return {
    body: { error: 'server_error', message: 'The request could not be completed.' },
    status: 500,
  };
};

const requireBolnaKey = (apiKey?: string) => {
  const trimmed = apiKey?.trim();
  if (!trimmed) {
    throw new BolnaMcpError(503, 'not_configured', 'Set BOLNA_API_KEY to use Bolna.');
  }
  return trimmed;
};

app.get('/ping', (c) => c.json({ message: `Pong! ${Date.now()}` }));

app.get('/bolna/agents', async (c) => {
  try {
    const apiKey = requireBolnaKey(c.env.BOLNA_API_KEY);
    const agents = await listBolnaAgents(apiKey, c.env.BOLNA_MCP_URL);
    return c.json({
      source: 'bolna-mcp',
      tool: 'list_agents',
      agents,
    });
  } catch (error) {
    const mapped = jsonError(error);
    return c.json(mapped.body, mapped.status as 401 | 502 | 503);
  }
});

app.get('/websites', async (c) => {
  const websites = await listWebsites(c.env.DB);
  return c.json(websites.map(toPublicWebsite));
});

app.post('/websites', async (c) => {
  const body = await c.req.json().catch(() => null) as { url?: string; name?: string } | null;
  const url = body?.url?.trim();
  const name = body?.name?.trim();

  if (!url || !name) {
    return c.json({ error: 'invalid_request', message: 'Provide a website name and URL.' }, 400);
  }

  const website: WebsiteRecord = {
    id: crypto.randomUUID(),
    url,
    name,
    status: 'pending',
    scraped_text: null,
    bolna_agent_id: null,
    knowledgebase_id: null,
    inbound_number: null,
    provider: 'bolna',
    created_at: new Date().toISOString(),
  };

  await insertWebsite(c.env.DB, website);

  try {
    const scraped = await scrapeWebsite(url);
    website.url = scraped.url;
    website.scraped_text = scraped.text;

    const apiKey = c.env.BOLNA_API_KEY?.trim();
    if (apiKey) {
      try {
        const knowledgebase = await createBolnaKnowledgebase(apiKey, scraped.url, c.env.BOLNA_MCP_URL);
        website.knowledgebase_id = knowledgebase.ragId;
        const created = await createBolnaWebsiteAgent(apiKey, {
          name,
          url: scraped.url,
          scrapedText: scraped.text,
          vectorId: knowledgebase.vectorId || undefined,
        }, c.env.BOLNA_MCP_URL);
        website.bolna_agent_id = created.agentId;
      } catch (error) {
        if (!(error instanceof BolnaMcpError) || error.status !== 503) {
          throw error;
        }
      }
    }

    website.status = 'completed';
    await updateWebsite(c.env.DB, website);
    return c.json(toPublicWebsite(website), 201);
  } catch (error) {
    website.status = 'failed';
    await updateWebsite(c.env.DB, website);
    const mapped = jsonError(error);
    return c.json({
      ...toPublicWebsite(website),
      error: mapped.body.error,
      message: mapped.body.message,
    }, mapped.status as 400 | 401 | 502);
  }
});

app.get('/websites/:id', async (c) => {
  const website = await getWebsite(c.env.DB, c.req.param('id'));
  if (!website) {
    return c.json({ error: 'not_found', message: 'Website not found.' }, 404);
  }
  return c.json(toPublicWebsite(website));
});

app.delete('/websites/:id', async (c) => {
  const website = await getWebsite(c.env.DB, c.req.param('id'));
  if (!website) {
    return c.json({ error: 'not_found', message: 'Website not found.' }, 404);
  }
  await deleteWebsite(c.env.DB, website.id);
  return c.body(null, 204);
});

app.post('/agents/:id/call', async (c) => {
  const website = await getWebsite(c.env.DB, c.req.param('id'));
  if (!website) {
    return c.json({ error: 'not_found', message: 'Website not found.' }, 404);
  }

  if (website.status !== 'completed' || !website.bolna_agent_id) {
    return c.json({
      error: 'agent_not_ready',
      message: 'This website does not have a Bolna agent yet. Add BOLNA_API_KEY and scrape the site again.',
    }, 409);
  }

  const body = await c.req.json().catch(() => null) as { number?: string; recipient_phone_number?: string } | null;
  const number = (body?.recipient_phone_number || body?.number || '').trim();
  if (!/^\+[1-9]\d{1,14}$/.test(number)) {
    return c.json({
      error: 'invalid_phone',
      message: 'Enter the phone number in E.164 format, for example +919876543210.',
    }, 400);
  }

  try {
    const apiKey = requireBolnaKey(c.env.BOLNA_API_KEY);
    const call = await startBolnaCall(apiKey, website.bolna_agent_id, number, c.env.BOLNA_MCP_URL);
    return c.json({
      number,
      status: call.status,
      execution_id: call.executionId,
      message: call.message,
      provider: 'bolna',
    });
  } catch (error) {
    const mapped = jsonError(error);
    return c.json(mapped.body, mapped.status as 401 | 502 | 503);
  }
});

export default app;
