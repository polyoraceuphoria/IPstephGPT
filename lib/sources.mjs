import * as http from 'node:http';

const githubApi = 'https://api.github.com';
const patentSite = 'https://patents.google.com';
const resultLimit = 8;
const timeout = 8_000;
const day = 86_400_000;
const agent = 'Cyclone/1.0';
const productHuntAtom = 'https://www.producthunt.com/feed';
const hackerNewsApi = 'https://hn.algolia.com/api/v1/search';
const githubWeeklyTrending = 'https://github.com/trending?since=weekly';
const githubToken = process.env.IPCYCLONE_GITHUB_TOKEN;
const productHuntToken = process.env.IPCYCLONE_PRODUCT_HUNT_TOKEN;
const exaKey = process.env.IPCYCLONE_EXA_API_KEY || process.env.EXA_API_KEY;
const reaDomain = process.env.IPCYCLONE_REA_DOMAIN?.trim().toLowerCase();
const reaConfigured = /^(?:[a-z0-9]+(?:-[a-z0-9]+)*\.)+[a-z]{2,}$/i.test(reaDomain ?? '');

export const sourceCatalog = [
  { id: 'github', name: 'GitHub', category: 'Code', mode: 'live', url: 'https://github.com/search', description: 'Public repositories and README documentation.' },
  { id: 'patents', name: 'Google Patents', category: 'Patents', mode: 'live', url: patentSite, description: 'Patent publication leads and claim text from individual records.' },
  { id: 'producthunt', name: 'Product Hunt', category: 'Launches', mode: 'live', url: 'https://www.producthunt.com', description: 'Recent launches from the public and topical Product Hunt feeds.' },
  { id: 'hackernews', name: 'Show HN', category: 'Market', mode: 'live', url: 'https://news.ycombinator.com/show', description: 'Recent product and project debuts with public points and discussions.' },
  { id: 'github-trending', name: 'GitHub Momentum', category: 'Code', mode: 'live', url: githubWeeklyTrending, description: 'GitHub’s weekly trending star counts and recently created public repositories.' },
  { id: 'g2', name: 'G2', category: 'Market', mode: exaKey ? 'live' : 'optional', url: 'https://www.g2.com', description: 'Product listings, categories, and public market signals.' },
  { id: 'arxiv', name: 'arXiv', category: 'Research', mode: 'live', url: 'https://arxiv.org', description: 'Research preprints and dated technical disclosures.' },
  { id: 'rea', name: 'REA', category: 'Custom', mode: reaConfigured ? exaKey ? 'live' : 'optional' : 'unconfigured', url: reaConfigured ? `https://${reaDomain}` : '', description: 'A configurable domain for REA research.' },
];

class SourceError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
  }
}

let proxyInitialized = false;

async function request(url, options = {}) {
  if (!proxyInitialized) {
    if (process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || process.env.http_proxy) {
      http.setGlobalProxyFromEnv?.();
    }
    proxyInitialized = true;
  }

  let response;
  try {
    response = await fetch(url, {
      ...options,
      headers: { 'User-Agent': agent, ...options.headers },
      signal: options.signal ?? AbortSignal.timeout(timeout),
    });
  } catch (error) {
    if (error.name === 'TimeoutError' || error.name === 'AbortError') {
      throw new SourceError('The source took too long to respond.', 504);
    }
    throw new SourceError('The source could not be reached.', 503);
  }

  if (!response.ok) {
    if (response.status === 429 || response.headers.get('x-ratelimit-remaining') === '0') {
      throw new SourceError('The source rate limit was reached. Try again later.', 429);
    }
    if (response.status === 401 || response.status === 403) {
      throw new SourceError('The source denied access. Check its credentials or access limits.', response.status);
    }
    if (response.status === 404) {
      throw new SourceError('The source record could not be found.', 404);
    }
    throw new SourceError(`The source returned HTTP ${response.status}.`);
  }

  return response;
}

const entities = {
  amp: '&', apos: "'", quot: '"', lt: '<', gt: '>', nbsp: ' ', hellip: '…',
  ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“',
  middot: '·', times: '×', deg: '°', micro: 'µ', prime: '′', Prime: '″', minus: '−',
};

function decodeEntities(text) {
  return text.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (whole, value) => {
    if (value[0] !== '#') return entities[value] ?? whole;
    const hex = value[1].toLowerCase() === 'x';
    const code = Number.parseInt(value.slice(hex ? 2 : 1), hex ? 16 : 10);
    if (code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)) return String.fromCodePoint(code);
    return whole;
  });
}

function plainText(value) {
  return decodeEntities(String(value ?? '').replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim();
}

function compact(value, length) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, length);
}

function urlWithQuery(url, values) {
  const target = new URL(url);
  for (const [name, value] of Object.entries(values)) target.searchParams.set(name, value);
  return target.href;
}

function publicUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
  } catch {
    return undefined;
  }
  return undefined;
}

function result(source, fields) {
  return { source: source.id, sourceName: source.name, ...fields };
}

function outcome(status, message, results = [], url, coverage) {
  return { status, message, results, url, coverage };
}

const generalTerms = new Set([
  'and', 'the', 'for', 'with', 'that', 'from', 'how', 'what', 'into', 'using', 'about', 'find', 'in',
  'on', 'by', 'to', 'of', 'is', 'show', 'last', 'past', 'over', 'recent', 'latest', 'new', 'top',
  'fast', 'rapidly', 'growing', 'trending', 'traction',
  'startup', 'startups', 'launch', 'launches', 'company', 'companies', 'product', 'products',
  'tech', 'technology', 'technologies', 'software', 'tool', 'tools', 'project', 'projects',
  'worldwide', 'global', 'emerging', 'ideas', 'month', 'months', 'week', 'weeks', 'day', 'days',
]);

function words(value) {
  return String(value ?? '').normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

function marketTerms(query) {
  return [...new Set(words(query))].filter((word) => word.length >= 2 && !generalTerms.has(word)).slice(0, 10);
}

function matchingTerms(queryTerms, value) {
  const content = new Set(words(value));
  return queryTerms.filter((term) => content.has(term) || content.has(`${term}s`) || (term.endsWith('s') && content.has(term.slice(0, -1))));
}

function tractionSnapshot(metric, count, createdAt, observedAt, sourceUrl, extra = {}) {
  const created = Date.parse(createdAt);
  const elapsed = Number.isFinite(created) ? Math.max(0, Date.parse(observedAt) - created) / day : undefined;
  return {
    metric,
    count,
    ageDays: elapsed === undefined ? undefined : Math.floor(elapsed),
    averagePerDay: elapsed === undefined ? undefined : Math.round(count * 10 / Math.max(1, elapsed)) / 10,
    observedAt,
    sourceUrl,
    method: 'lifetime-average',
    ...extra,
  };
}

function githubHeaders() {
  return {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    ...(githubToken ? { Authorization: `Bearer ${githubToken}` } : {}),
  };
}

async function readmeDocument(repository, headers) {
  const path = repository.full_name.split('/').map(encodeURIComponent).join('/');
  const response = await request(`${githubApi}/repos/${path}/readme`, { headers, signal: AbortSignal.timeout(4_500) });
  const body = await response.json();
  if (body.encoding !== 'base64' || !body.content || !publicUrl(body.html_url)) return undefined;
  return {
    url: body.html_url,
    sha: body.sha,
    excerpt: Buffer.from(body.content, 'base64').toString('utf8').slice(0, 6_000).trim(),
  };
}

function githubRepository(source, repository, readme, observedAt) {
  const description = compact(repository.description, 600);
  const stars = repository.stargazers_count;
  const forks = repository.forks_count;
  const traction = tractionSnapshot('stars', stars, repository.created_at, observedAt, repository.html_url, { forks });
  return result(source, {
    id: `${source.id}:${repository.id}`,
    kind: 'repository',
    title: repository.full_name,
    description,
    url: repository.html_url,
    date: repository.pushed_at?.slice(0, 10),
    createdDate: repository.created_at?.slice(0, 10),
    owner: repository.owner?.login,
    stars,
    forks,
    observedAt,
    ageDays: traction.ageDays,
    traction,
    text: readme?.excerpt || description,
    evidenceUrl: readme?.url,
    contentSha: readme?.sha,
  });
}

async function githubSearch(search, source, parameters = {}, readmeLimit = 4) {
  const endpoint = urlWithQuery(`${githubApi}/search/repositories`, { q: search, per_page: resultLimit, ...parameters });
  const link = urlWithQuery('https://github.com/search', { q: search, type: 'repositories', ...(parameters.sort ? { s: parameters.sort, o: 'desc' } : {}) });
  const headers = githubHeaders();
  const response = await request(endpoint, { headers });
  const payload = await response.json();
  if (!Array.isArray(payload.items)) throw new SourceError('GitHub returned an unexpected search response.');
  const repositories = payload.items.filter((repository) => !repository.private && repository.full_name && publicUrl(repository.html_url));
  const observedAt = new Date().toISOString();
  const enrichment = await Promise.allSettled(repositories.slice(0, readmeLimit).map((repository) => readmeDocument(repository, headers)));
  const results = repositories.map((repository, index) => githubRepository(
    source, repository, enrichment[index]?.status === 'fulfilled' ? enrichment[index].value : undefined, observedAt,
  ));
  return { results, payload, link, observedAt };
}

async function searchGitHub(query, source) {
  const keyword = query.replace(/\b[a-z_-]+:/gi, ' ');
  const search = `${keyword} in:name,description,readme is:public fork:false`;
  const { results, payload, link, observedAt } = await githubSearch(search, source);
  const readmeCount = results.filter((entry) => entry.evidenceUrl).length;
  const message = `${results.length} public repositories retrieved, up to ${resultLimit} per scan. README evidence was retrieved for ${readmeCount}.`;
  return outcome(payload.incomplete_results ? 'limited' : 'completed', message, results, link, {
    method: 'public repository search with README retrieval for up to four repositories',
    sourceMatches: payload.total_count, resultLimit, readmeCount, observedAt,
  });
}

function githubCardCount(card, path) {
  const contents = card.match(new RegExp(`<a\\b[^>]*href="[^"]+/${path}"[^>]*>([\\s\\S]*?)<\\/a>`, 'i'))?.[1];
  const count = plainText(contents).replace(/,/g, '');
  return /^\d+$/.test(count) ? Number(count) : undefined;
}

async function readWeeklyTrending() {
  const response = await request(githubWeeklyTrending, { headers: { Accept: 'text/html' } });
  const html = await response.text();
  const observedAt = new Date().toISOString();
  const cards = [...html.matchAll(/<article\b[^>]*class="[^"]*\bBox-row\b[^"]*"[^>]*>([\s\S]*?)<\/article>/gi)].slice(0, 30);
  if (!cards.length) throw new SourceError('GitHub did not return a readable weekly trending page.');
  const records = cards.flatMap(([, card]) => {
    const header = card.match(/<h2\b[^>]*>([\s\S]*?)<\/h2>/i)?.[1];
    const path = header?.match(/href="(\/[A-Za-z\d_.-]+\/[A-Za-z\d_.-]+)"/)?.[1];
    const weekly = card.match(/([\d,]+)\s+stars? this week/i)?.[1];
    if (!path || !weekly) return [];
    const title = path.slice(1);
    const description = compact(plainText(card.match(/<p\b[^>]*>([\s\S]*?)<\/p>/i)?.[1]), 600);
    const url = new URL(path, githubWeeklyTrending).href;
    const weeklyStars = Number(weekly.replace(/,/g, ''));
    return [{
      title,
      description,
      url,
      weeklyStars,
      stars: githubCardCount(card, 'stargazers'),
      forks: githubCardCount(card, 'forks'),
      language: itemProp(card, 'programmingLanguage'),
      observedAt,
    }];
  });
  if (!records.length) throw new SourceError('GitHub did not return recognizable weekly star counts.');
  return { records, examined: cards.length, observedAt };
}

let weeklyTrendingCache;

function fetchWeeklyTrending() {
  if (Date.now() < (weeklyTrendingCache?.expires ?? 0)) return weeklyTrendingCache.response;
  const pending = readWeeklyTrending().catch((error) => {
    if (weeklyTrendingCache?.response === pending) weeklyTrendingCache = undefined;
    throw error;
  });
  weeklyTrendingCache = { expires: Date.now() + 120_000, response: pending };
  return pending;
}

function weeklyTrendingResult(source, record) {
  const { title, description, url, weeklyStars, stars, forks, language, observedAt } = record;
  return result(source, {
    id: `${source.id}:${title.toLowerCase()}`,
    kind: 'repository',
    title,
    description,
    text: description,
    url,
    date: observedAt.slice(0, 10),
    dateKind: 'observed',
    observedAt,
    stars,
    forks,
    language,
    weeklyStars,
    evidenceUrl: githubWeeklyTrending,
    provenanceUrl: githubWeeklyTrending,
    traction: {
      metric: 'stars',
      count: weeklyStars,
      averagePerDay: Math.round(weeklyStars * 10 / 7) / 10,
      windowDays: 7,
      observedAt,
      sourceUrl: githubWeeklyTrending,
      method: 'reported-window',
      forks,
    },
  });
}

async function recentRepositories(terms, source, windowDays) {
  const startDate = new Date(Date.now() - windowDays * day).toISOString().slice(0, 10);
  const search = [...terms, 'in:name,description,readme', 'is:public', 'fork:false', `created:>=${startDate}`, 'stars:>=5'].join(' ');
  const { results, payload, link, observedAt } = await githubSearch(search, source, { sort: 'stars', order: 'desc' }, 2);
  results.sort((left, right) => (right.traction.averagePerDay ?? 0) - (left.traction.averagePerDay ?? 0));
  return { results, link, observedAt, sourceMatches: payload.total_count };
}

async function searchGitHubTrending(query, source) {
  const terms = marketTerms(query);
  const weekly = await fetchWeeklyTrending().catch((error) => ({ error, records: [], examined: 0 }));
  const ranked = weekly.records.filter((record) => matchingTerms(terms, `${record.title} ${record.description} ${record.language ?? ''}`).length >= Math.min(terms.length, 2))
    .sort((left, right) => right.weeklyStars - left.weeklyStars).slice(0, resultLimit).map((record) => weeklyTrendingResult(source, record));
  const fallbackWindowDays = 90;
  const recent = ranked.length < resultLimit
    ? await recentRepositories(terms, source, fallbackWindowDays).catch((error) => ({ error, results: [] }))
    : { results: [] };
  const names = new Set(ranked.map((item) => item.title.toLowerCase()));
  const extra = recent.results.filter((item) => !names.has(item.title.toLowerCase())).slice(0, resultLimit - ranked.length);
  const results = [...ranked, ...extra];
  if (!results.length && recent.error) throw recent.error;

  const messages = [
    weekly.error ? 'The weekly Trending page was unavailable.' : `${ranked.length} repositories with GitHub-reported weekly star counts.`,
    extra.length ? `${extra.length} additional repositories created in the last ${fallbackWindowDays} days show lifetime stars per day.` : '',
    recent.error ? 'Recent repository search was unavailable.' : '',
  ];
  return outcome('limited', messages.filter(Boolean).join(' '), results, ranked.length ? githubWeeklyTrending : recent.link, {
    method: 'GitHub weekly Trending snapshot with a bounded recent repository search when needed',
    observedAt: weekly.observedAt ?? recent.observedAt,
    weeklyExamined: weekly.examined,
    weeklyMatches: ranked.length,
    recentSearchUrl: recent.link,
    recentSourceMatches: recent.sourceMatches,
    fallbackWindowDays,
    resultLimit,
  });
}

function normalizePatentNumber(value, allowBare = true) {
  if (typeof value !== 'string') return '';
  const normalized = value.toUpperCase().replace(/[\s,./-]/g, '');
  if (/^[A-Z]{2}(?:D|PP|RE|H|T|X)?\d{4,14}(?:[A-Z]{1,2}\d{0,2})?$/.test(normalized)) return normalized;
  if (allowBare && /^(?:D|PP|RE|H|T|X)?\d{5,13}(?:[A-Z]\d?)?$/.test(normalized)) return `US${normalized}`;
  return '';
}

function patentRecordUrl(publicationNumber) {
  return `${patentSite}/patent/${publicationNumber}/en`;
}

function officialPatentUrl(publicationNumber, applicationNumber) {
  if (publicationNumber.startsWith('US')) {
    const application = applicationNumber?.replace(/^US/i, '').replace(/\D/g, '');
    if (application?.length === 8) return `https://patentcenter.uspto.gov/applications/${application}`;
    const document = publicationNumber.slice(2).replace(/[A-Z]\d?$/, '');
    return `https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/${document}`;
  }
  if (publicationNumber.startsWith('EP')) {
    const application = applicationNumber?.match(/^EP\s*(\d{8})/i)?.[1];
    if (application) return `https://register.epo.org/application?number=EP${application}`;
  }
  return urlWithQuery('https://worldwide.espacenet.com/patent/search', { q: `pn=${publicationNumber}` });
}

function attributes(tag) {
  const entries = [...tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)]
    .map(([, key, double, single]) => [key, double ?? single]);
  return Object.fromEntries(entries);
}

function patentClaims(html) {
  const section = html.match(/<section\b[^>]*itemprop="claims"[^>]*>([\s\S]*?)<\/section>/i)?.[1] ?? '';
  const markers = [...section.matchAll(/<(?:div|claim)\b[^>]*\bnum="(\d+)"[^>]*>/gi)];
  const claims = markers.slice(0, 150).flatMap((marker, index) => {
    const text = plainText(section.slice(marker.index + marker[0].length, markers[index + 1]?.index));
    const number = Number(marker[1]);
    const withoutNumber = text.replace(new RegExp(`^${number}\\s*[./)–-]\\s*`), '');
    return withoutNumber ? [{ number, text: withoutNumber.slice(0, 20_000) }] : [];
  });
  return { claims, indexedClaimCount: markers.length };
}

function itemProp(html, name) {
  const element = html.match(new RegExp(`<(\\w+)\\b[^>]*itemprop="${name}"[^>]*>([\\s\\S]*?)<\\/\\1>`, 'i'));
  return element ? plainText(element[2]) : undefined;
}

export async function lookupPatent(value) {
  const number = normalizePatentNumber(value);
  if (!number) throw new RangeError('Enter a patent publication number, such as US11027428B2.');
  const response = await request(patentRecordUrl(number), { headers: { Accept: 'text/html' } });
  const html = await response.text();
  const head = html.slice(0, html.indexOf('</head>') + 7);
  const meta = [...head.matchAll(/<meta\s[^>]*>/gi)].map(([tag]) => attributes(tag));
  const metaValue = (name, scheme) => plainText(meta.find((entry) => entry.name === name && (!scheme || entry.scheme === scheme))?.content) || undefined;
  const title = metaValue('DC.title');
  const publicationNumber = normalizePatentNumber(itemProp(html, 'publicationNumber')) || number;
  if (!title) throw new SourceError('The source did not return a readable patent record.');
  const { claims, indexedClaimCount } = patentClaims(html);
  return {
    publicationNumber,
    title,
    description: metaValue('DC.description') || '',
    url: patentRecordUrl(publicationNumber),
    officialUrl: officialPatentUrl(publicationNumber, itemProp(html, 'applicationNumber')),
    pdfUrl: publicUrl(metaValue('citation_pdf_url')),
    date: itemProp(html, 'publicationDate') || metaValue('DC.date', 'issue'),
    priorityDate: itemProp(html, 'priorityDate'),
    jurisdiction: itemProp(html, 'countryCode') || publicationNumber.slice(0, 2),
    assignee: metaValue('DC.contributor', 'assignee'),
    inventors: meta.filter((entry) => entry.name === 'DC.contributor' && entry.scheme === 'inventor').map((entry) => plainText(entry.content)),
    legalStatus: itemProp(html, 'status'),
    claims,
    indexedClaimCount,
    claimText: claims[0]?.text ?? '',
  };
}

async function searchPatents(query, source) {
  const direct = normalizePatentNumber(query, false) || (/^[\d,]{7,14}$/.test(query) ? normalizePatentNumber(query) : '');
  if (direct) {
    const record = await lookupPatent(direct).catch((error) => {
      if (error.status === 404) return undefined;
      throw error;
    });
    if (record) {
      const entry = result(source, {
        ...record, id: `patents:${record.publicationNumber}`, kind: 'patent', text: record.description,
      });
      const claimCount = record.claims.length === record.indexedClaimCount
        ? `${record.claims.length} indexed claims`
        : `${record.claims.length} of ${record.indexedClaimCount} indexed claims`;
      return outcome('completed', `Retrieved ${record.publicationNumber} and ${claimCount}.`, [entry], record.url, {
        method: 'exact publication lookup', resultLimit: 1, indexedClaimCount: record.indexedClaimCount,
      });
    }
  }

  const args = new URLSearchParams({ q: query, num: String(resultLimit) });
  const endpoint = urlWithQuery(`${patentSite}/xhr/query`, { url: args.toString(), exp: '' });
  const link = urlWithQuery(`${patentSite}/`, { q: query });
  const response = await request(endpoint, { headers: { Accept: 'application/json' } });
  const payload = await response.json();
  if (!Array.isArray(payload.results?.cluster)) throw new SourceError('The patent index returned an unexpected search response.');
  const records = payload.results.cluster.flatMap((cluster) => cluster.result ?? []);
  const results = records.slice(0, resultLimit).flatMap(({ patent }) => {
    const publicationNumber = normalizePatentNumber(patent?.publication_number, false);
    if (!publicationNumber) return [];
    const description = compact(plainText(patent.snippet), 850);
    return [result(source, {
      id: `patents:${publicationNumber}`,
      kind: 'patent',
      title: plainText(patent.title) || publicationNumber,
      publicationNumber,
      description,
      text: description,
      url: patentRecordUrl(publicationNumber),
      officialUrl: officialPatentUrl(publicationNumber),
      date: patent.publication_date,
      priorityDate: patent.priority_date,
      filingDate: patent.filing_date,
      jurisdiction: publicationNumber.slice(0, 2),
      assignee: plainText(patent.assignee),
    })];
  });
  const lookupMessage = direct ? 'No exact publication was found. ' : '';
  return outcome('limited', `${lookupMessage}${results.length} patent search leads, up to ${resultLimit} per scan. Open each publication and check its claims and official record.`, results, link, {
    method: 'Google Patents keyword discovery',
    sourceMatches: payload.results.total_num_results, examined: Math.min(records.length, resultLimit), resultLimit,
  });
}

function arxivField(xml, tag) {
  return plainText(xml.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i'))?.[1]);
}

async function searchArxiv(query, source) {
  const terms = [...new Set(query.match(/[\p{L}\p{N}][\p{L}\p{N}+-]*/gu) ?? [])].slice(0, 10);
  const usefulTerms = terms.filter((term) => term.length > 2 && !/^(the|and|for|with|that|from|how|what|into|using)$/i.test(term));
  const searchTerms = (usefulTerms.length ? usefulTerms : terms).slice(0, 6);
  if (!searchTerms.length) return outcome('limited', 'Enter a technical term to search arXiv.');
  const search = searchTerms.map((term) => `all:${term}`).join(' AND ');
  const endpoint = urlWithQuery('https://export.arxiv.org/api/query', { search_query: search, max_results: resultLimit });
  const link = urlWithQuery('https://arxiv.org/search/', { query, searchtype: 'all' });
  const response = await request(endpoint, { headers: { Accept: 'application/atom+xml' } });
  const xml = await response.text();
  if (!/<feed\b/.test(xml)) throw new SourceError('arXiv returned an unexpected search response.');
  const results = [...xml.matchAll(/<entry\b[^>]*>([\s\S]*?)<\/entry>/gi)].flatMap(([, entry]) => {
    const url = publicUrl(arxivField(entry, 'id').replace(/^http:\/\//i, 'https://'));
    const title = arxivField(entry, 'title');
    if (!url || !title || !new URL(url).pathname.startsWith('/abs/')) return [];
    const text = arxivField(entry, 'summary').slice(0, 5_000);
    return [result(source, {
      id: `arxiv:${new URL(url).pathname.slice(5)}`,
      kind: 'paper',
      title,
      description: compact(text, 600),
      text,
      url,
      date: arxivField(entry, 'published').slice(0, 10),
    })];
  });
  const total = arxivField(xml, 'opensearch:totalResults');
  return outcome('completed', `${results.length} arXiv preprints retrieved, up to ${resultLimit} per scan.`, results, link, {
    method: 'arXiv keyword search',
    sourceMatches: /^\d+$/.test(total) ? Number(total) : undefined, resultLimit,
  });
}

async function exaSearch(query, source, domain, link, kind, pathPrefix = '/') {
  const response = await request('https://api.exa.ai/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': exaKey },
    body: JSON.stringify({
      query,
      type: 'auto',
      numResults: resultLimit,
      includeDomains: [domain],
      contents: { text: { maxCharacters: 3_000 } },
    }),
  });
  const payload = await response.json();
  if (!Array.isArray(payload.results)) throw new SourceError('The web index returned an unexpected search response.');
  const results = payload.results.flatMap((entry) => {
    const url = publicUrl(entry.url);
    if (!url || !entry.title) return [];
    const { hostname, pathname } = new URL(url);
    if ((hostname !== domain && !hostname.endsWith(`.${domain}`)) || !pathname.startsWith(pathPrefix)) return [];
    const text = compact(entry.text, 3_000);
    return [result(source, {
      id: `${source.id}:${url}`,
      kind,
      title: plainText(entry.title),
      description: compact(text, 600),
      text,
      url,
      date: entry.publishedDate?.slice(0, 10),
    })];
  });
  return outcome('limited', `${results.length} indexed ${source.name} results. Coverage depends on the public web index.`, results, link);
}

const productHuntTopics = [
  { id: 'artificial-intelligence', keywords: /\b(ai|artificial intelligence|llm|agent|agents|machine learning|generative)\b/i },
  { id: 'hardware', keywords: /\b(hardware|robot|robots|robotics|IoT|sensor|sensors|electronics|embedded|wearable)\b/i },
  { id: 'developer-tools', keywords: /\b(developer|developers|coding|devops|api|SDK|programming|testing)\b/i },
  { id: 'open-source', keywords: /\b(open source|opensource|github|self hosted)\b/i },
  { id: 'productivity', keywords: /\b(productivity|workflow|workflow automation|calendar|writing|presentation)\b/i },
  { id: 'design-tools', keywords: /\b(design|creative|typography|illustration|graphics)\b/i },
  { id: 'fintech', keywords: /\b(fintech|banking|finance|payments|accounting|trading)\b/i },
  { id: 'health-fitness', keywords: /\b(health|fitness|wellness|medical|healthcare)\b/i },
  { id: 'education', keywords: /\b(education|edtech|teaching|school|course|courses)\b/i },
];

function productHuntLaunch(source, { title, description, url, publishedAt, launchId, observedAt }, provenanceUrl, topics = []) {
  const listing = new URL(url);
  if (!['producthunt.com', 'www.producthunt.com'].includes(listing.hostname) || !/^\/(products|posts)\/[^/]+/.test(listing.pathname)) return undefined;
  listing.search = '';
  listing.hash = '';
  const slug = listing.pathname.replace(/\/$/, '');
  return result(source, {
    id: `producthunt:${launchId || slug}`,
    kind: 'launch',
    title,
    description: compact(description, 600),
    text: compact(description, 3_000),
    url: listing.href,
    date: publishedAt?.slice(0, 10),
    observedAt,
    launchId,
    evidenceUrl: listing.href,
    provenanceUrl,
    topics,
  });
}

async function readProductHuntAtom(source, topic) {
  const url = topic ? urlWithQuery(productHuntAtom, { category: topic.id }) : productHuntAtom;
  const response = await request(url, { headers: { Accept: 'application/atom+xml' } });
  const xml = await response.text();
  if (!/<feed\b/.test(xml)) throw new SourceError('Product Hunt returned an unexpected public feed response.');
  const observedAt = new Date().toISOString();
  const entries = [...xml.matchAll(/<entry\b[^>]*>([\s\S]*?)<\/entry>/gi)].slice(0, 50);
  const results = entries.flatMap(([, entry]) => {
    const title = arxivField(entry, 'title');
    const link = [...entry.matchAll(/<link\b[^>]*>/gi)].map(([tag]) => attributes(tag)).find((tag) => tag.rel === 'alternate');
    const listing = publicUrl(link?.href);
    if (!title || !listing) return [];
    const html = arxivField(entry, 'content');
    const description = plainText(html.match(/<p\b[^>]*>([\s\S]*?)<\/p>/i)?.[1] ?? html);
    const launchId = arxivField(entry, 'id').match(/Post\/(\d+)$/i)?.[1];
    const item = productHuntLaunch(
      source, { title, description, url: listing, publishedAt: arxivField(entry, 'published'), launchId, observedAt },
      url, topic ? [topic.id] : [],
    );
    return item ? [item] : [];
  });
  return { url, results, examined: entries.length, observedAt };
}

function rankProductHunt(results, terms) {
  const unique = new Map();
  for (const result of results) {
    const previous = unique.get(result.id);
    const topics = [...new Set([...(previous?.topics ?? []), ...result.topics])];
    unique.set(result.id, { ...(previous ?? result), topics });
  }

  return [...unique.values()].flatMap((entry) => {
    const matchedTerms = matchingTerms(terms, `${entry.title} ${entry.text} ${entry.topics.join(' ')}`);
    if (matchedTerms.length < Math.min(terms.length, 2)) return [];
    return [{ ...entry, matchedTerms }];
  }).sort((left, right) => right.matchedTerms.length - left.matchedTerms.length || (right.date ?? '').localeCompare(left.date ?? ''))
    .slice(0, resultLimit);
}

async function productHuntPublicFeed(query, source, link) {
  const terms = marketTerms(query);
  const topics = productHuntTopics.filter((topic) => topic.keywords.test(words(query).join(' '))).slice(0, 2);
  const settled = await Promise.allSettled([undefined, ...topics].map((topic) => readProductHuntAtom(source, topic)));
  const feeds = settled.flatMap((entry) => entry.status === 'fulfilled' ? [entry.value] : []);
  if (!feeds.length) throw settled[0].reason;
  const results = rankProductHunt(feeds.flatMap((feed) => feed.results), terms);
  const examined = feeds.reduce((count, feed) => count + feed.examined, 0);
  const failed = settled.length - feeds.length;
  const label = terms.length ? 'matching' : 'recent';
  const message = `${results.length} ${label} launches in ${examined} entries from ${feeds.length} public Product Hunt ${feeds.length === 1 ? 'feed' : 'feeds'}.${failed ? ` ${failed} ${failed === 1 ? 'feed was' : 'feeds were'} unavailable.` : ''} Public feeds do not report vote counts.`;
  return outcome('limited', message, results, link, {
    method: 'public Atom feeds, keyword filtering within the returned launch sample',
    feedUrls: feeds.map((feed) => feed.url), examined, resultLimit, observedAt: feeds.map((feed) => feed.observedAt).sort().at(-1),
  });
}

async function productHuntFeed(query, source, link) {
  const response = await request('https://api.producthunt.com/v2/api/graphql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${productHuntToken}` },
    body: JSON.stringify({ query: `{
      posts(first: 40, order: NEWEST) {
        nodes { id name tagline description url createdAt }
      }
    }` }),
  });
  const payload = await response.json();
  const posts = payload.data?.posts?.nodes;
  if (!Array.isArray(posts)) throw new SourceError('Product Hunt did not return its recent launches feed.');
  const candidates = posts.flatMap((entry) => {
    const description = [entry.tagline, entry.description].filter(Boolean).join(' ');
    const url = publicUrl(entry.url);
    if (!url || !entry.name) return [];
    const item = productHuntLaunch(
      source, { title: entry.name, description, url, publishedAt: entry.createdAt, launchId: /^\d+$/.test(entry.id) ? entry.id : undefined },
      'https://api.producthunt.com/v2/docs',
    );
    return item ? [item] : [];
  });
  const results = rankProductHunt(candidates, marketTerms(query));
  return outcome('limited', `${results.length} matches in a sample of ${posts.length} recent launches.`, results, link);
}

async function searchProductHunt(query, source) {
  const link = urlWithQuery('https://www.producthunt.com/search', { q: query });
  try {
    const publicScan = await productHuntPublicFeed(query, source, link);
    if (publicScan.results.length || (!exaKey && !productHuntToken)) return publicScan;
    if (exaKey) return await exaSearch(query, source, 'producthunt.com', link, 'launch', '/products/').catch(() => publicScan);
    return await productHuntFeed(query, source, link).catch(() => publicScan);
  } catch (error) {
    if (exaKey) return exaSearch(query, source, 'producthunt.com', link, 'launch', '/products/');
    if (productHuntToken) return productHuntFeed(query, source, link);
    throw error;
  }
}

async function searchHackerNews(query, source) {
  const windowDays = 45;
  const observedAt = new Date().toISOString();
  const cutoff = Math.floor((Date.parse(observedAt) - windowDays * day) / 1_000);
  const terms = marketTerms(query);
  const hnQuery = terms.join(' ');
  const sampleLimit = 24;
  const parameters = {
    query: hnQuery,
    tags: 'show_hn',
    numericFilters: `created_at_i>=${cutoff},points>=3`,
    hitsPerPage: sampleLimit,
  };
  const endpoint = urlWithQuery(hackerNewsApi, parameters);
  const link = urlWithQuery('https://hn.algolia.com/', { q: hnQuery, type: 'show_hn', dateRange: 'all', sort: 'byPopularity' });
  const response = await request(endpoint, { headers: { Accept: 'application/json' } });
  const payload = await response.json();
  if (!Array.isArray(payload.hits)) throw new SourceError('Show HN returned an unexpected search response.');
  const results = payload.hits.slice(0, sampleLimit).flatMap((entry) => {
    const hnId = String(entry.objectID ?? entry.story_id ?? '');
    if (!/^\d+$/.test(hnId) || !entry.title || !Number.isFinite(entry.points)) return [];
    const url = urlWithQuery('https://news.ycombinator.com/item', { id: hnId });
    const productUrl = publicUrl(entry.url);
    const text = compact(plainText(entry.story_text), 3_000);
    const title = plainText(entry.title).replace(/^(?:Show HN:\s*)+/i, '');
    if (matchingTerms(terms, `${title} ${text}`).length < Math.min(terms.length, 2)) return [];
    const traction = tractionSnapshot('points', entry.points, entry.created_at, observedAt, url, { comments: entry.num_comments });
    return [result(source, {
      id: `hackernews:${hnId}`,
      kind: 'launch',
      title,
      description: compact(text, 600),
      text,
      url,
      evidenceUrl: url,
      productUrl,
      provenanceUrl: endpoint,
      date: entry.created_at?.slice(0, 10),
      createdDate: entry.created_at?.slice(0, 10),
      observedAt,
      points: entry.points,
      comments: entry.num_comments,
      ageDays: traction.ageDays,
      traction,
    })];
  });
  if (!terms.length) results.sort((left, right) => (right.traction.averagePerDay ?? 0) - (left.traction.averagePerDay ?? 0));
  const shown = results.slice(0, resultLimit);
  return outcome('limited',
    `${shown.length} ${terms.length ? 'matching ' : ''}Show HN posts from the last ${windowDays} days, with at least three points. Totals reflect engagement at scan time.`,
    shown, link, {
      method: 'Algolia Show HN search, checked against titles and retrieved excerpts',
      windowDays, observedAt, examined: Math.min(payload.hits.length, sampleLimit), sourceMatches: payload.nbHits, resultLimit,
    });
}

async function searchG2(query, source) {
  const link = urlWithQuery('https://www.g2.com/search', { query });
  if (exaKey) return exaSearch(query, source, 'g2.com', link, 'listing', '/products/');
  return outcome('manual', 'Open the G2 search or configure a web index key for public listings.', [], link);
}

async function searchRea(query, source) {
  if (!reaConfigured) return outcome('unconfigured', 'Set IPCYCLONE_REA_DOMAIN to the intended REA source domain.');
  const link = urlWithQuery('https://www.google.com/search', { q: `site:${reaDomain} ${query}` });
  if (exaKey) return exaSearch(query, source, reaDomain, link, 'signal');
  return outcome('manual', 'Open the REA domain search or configure a web index key.', [], link);
}

const adapters = {
  github: searchGitHub,
  patents: searchPatents,
  producthunt: searchProductHunt,
  hackernews: searchHackerNews,
  'github-trending': searchGitHubTrending,
  g2: searchG2,
  arxiv: searchArxiv,
  rea: searchRea,
};

export async function scanSources({ query, sources, onUpdate } = {}) {
  if (typeof query !== 'string' || !query.trim() || query.trim().length > 250) {
    throw new RangeError('Enter a research query from 1 to 250 characters.');
  }
  const normalizedQuery = compact(query, 250);
  const selected = sources === undefined ? sourceCatalog : sourceCatalog.filter((source) => Array.isArray(sources) && sources.includes(source.id));
  const scans = await Promise.all(selected.map(async (source) => {
    let scan;
    try {
      scan = await adapters[source.id](normalizedQuery, source);
    } catch (error) {
      const message = error instanceof SourceError ? error.message : 'The source returned data Cyclone could not read.';
      scan = outcome(error.status === 429 ? 'limited' : 'error', message, [], source.url);
    }
    const results = [...new Map(scan.results.map((entry) => [entry.id, entry])).values()];
    const status = { id: source.id, status: scan.status, count: results.length, message: scan.message, url: scan.url, ...(scan.coverage ? { coverage: scan.coverage } : {}) };
    await onUpdate?.(status, results);
    return { status, results };
  }));
  return {
    query: normalizedQuery,
    results: scans.flatMap((scan) => scan.results),
    statuses: scans.map((scan) => scan.status),
  };
}
