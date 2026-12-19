const MAX_SCRAPE_CHARS = 12000;

export class ScrapeError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const decodeEntities = (value: string) =>
  value
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');

export const extractWebsiteText = (html: string) => {
  const withoutNoise = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ');

  const text = decodeEntities(withoutNoise.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();

  return text.slice(0, MAX_SCRAPE_CHARS);
};

export const assertPublicHttpUrl = (value: string) => {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new ScrapeError(400, 'invalid_url', 'Enter a valid website URL.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new ScrapeError(400, 'invalid_url', 'Website URL must start with http:// or https://.');
  }

  return parsed.toString();
};

export const scrapeWebsite = async (url: string) => {
  const target = assertPublicHttpUrl(url);
  const response = await fetch(target, {
    headers: {
      Accept: 'text/html,application/xhtml+xml',
      'User-Agent': 'zukii-ai/0.1 (+https://zukii.ai)',
    },
    redirect: 'follow',
  });

  if (!response.ok) {
    throw new ScrapeError(502, 'scrape_failed', `Could not scrape the website (status ${response.status}).`);
  }

  const html = await response.text();
  const text = extractWebsiteText(html);
  if (!text) {
    throw new ScrapeError(502, 'scrape_failed', 'The website did not return readable text.');
  }

  return {
    url: target,
    text,
  };
};
