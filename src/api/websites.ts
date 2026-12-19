export interface WebsiteRecord {
  id: string;
  url: string;
  name: string;
  status: 'pending' | 'completed' | 'failed';
  scraped_text: string | null;
  bolna_agent_id: string | null;
  knowledgebase_id: string | null;
  inbound_number: string | null;
  provider: string | null;
  created_at: string;
}

const CREATE_TABLE_SQL = `
  CREATE TABLE IF NOT EXISTS websites (
    id TEXT PRIMARY KEY,
    url TEXT NOT NULL,
    name TEXT NOT NULL,
    status TEXT NOT NULL,
    scraped_text TEXT,
    bolna_agent_id TEXT,
    knowledgebase_id TEXT,
    inbound_number TEXT,
    provider TEXT,
    created_at TEXT NOT NULL
  )
`;

const ensureTable = async (db: D1Database) => {
  await db.prepare(CREATE_TABLE_SQL).run();
};

export const listWebsites = async (db: D1Database) => {
  await ensureTable(db);
  const result = await db.prepare('SELECT * FROM websites ORDER BY created_at DESC').all<WebsiteRecord>();
  return result.results ?? [];
};

export const getWebsite = async (db: D1Database, id: string) => {
  await ensureTable(db);
  return db.prepare('SELECT * FROM websites WHERE id = ?').bind(id).first<WebsiteRecord>();
};

export const insertWebsite = async (db: D1Database, website: WebsiteRecord) => {
  await ensureTable(db);
  await db.prepare(`
    INSERT INTO websites (
      id, url, name, status, scraped_text, bolna_agent_id, knowledgebase_id, inbound_number, provider, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(
    website.id,
    website.url,
    website.name,
    website.status,
    website.scraped_text,
    website.bolna_agent_id,
    website.knowledgebase_id,
    website.inbound_number,
    website.provider,
    website.created_at,
  ).run();
};

export const updateWebsite = async (db: D1Database, website: WebsiteRecord) => {
  await ensureTable(db);
  await db.prepare(`
    UPDATE websites
    SET url = ?, name = ?, status = ?, scraped_text = ?, bolna_agent_id = ?, knowledgebase_id = ?, inbound_number = ?, provider = ?
    WHERE id = ?
  `).bind(
    website.url,
    website.name,
    website.status,
    website.scraped_text,
    website.bolna_agent_id,
    website.knowledgebase_id,
    website.inbound_number,
    website.provider,
    website.id,
  ).run();
};

export const deleteWebsite = async (db: D1Database, id: string) => {
  await ensureTable(db);
  await db.prepare('DELETE FROM websites WHERE id = ?').bind(id).run();
};

export const toPublicWebsite = (website: WebsiteRecord) => ({
  id: website.id,
  url: website.url,
  name: website.name,
  status: website.status,
  vapi_agent_id: website.bolna_agent_id,
  bolna_agent_id: website.bolna_agent_id,
  knowledgebase_id: website.knowledgebase_id,
  inbound_number: website.inbound_number,
  provider: website.provider,
  scraped_preview: website.scraped_text ? website.scraped_text.slice(0, 280) : null,
  created_at: website.created_at,
});
