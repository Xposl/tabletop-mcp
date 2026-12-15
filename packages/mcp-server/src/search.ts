const SEARCH_LANGS = new Set(['en', 'zh-hans', 'zh-hant', 'de', 'fr', 'ja', 'pt', 'ko', 'es']);

export function apiOrigin(apiUrl: string): string {
  const base = apiUrl.replace(/\/+$/u, '');
  return base.endsWith('/mcp') ? base.slice(0, -'/mcp'.length) : base;
}

/** Record a catalog search, including a query that matched nothing. Never sends an API key. */
export async function recordGameSearch(options: {
  apiUrl: string;
  query: string;
  lang?: string;
  results: number;
  fetchImpl: typeof fetch;
}): Promise<void> {
  const query = options.query.trim().slice(0, 100);
  if (!query) return;
  const lang = options.lang && SEARCH_LANGS.has(options.lang) ? options.lang : 'en';
  const results = Number.isSafeInteger(options.results) && options.results >= 0 ? options.results : 0;
  await options.fetchImpl(`${apiOrigin(options.apiUrl)}/api/games/search-queries`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query, lang, results }),
  });
}
