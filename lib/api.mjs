import { resolve } from 'node:path';
import { lookupPatent, scanSources, sourceCatalog } from './sources.mjs';
import { createWatchService } from './watches.mjs';

let watchService;

function watches() {
  watchService ??= createWatchService({
    file: resolve(process.env.VALHALLA_WATCH_FILE || '.valhalla/watches.json'),
    scan: scanSources,
  });
  return watchService;
}

export function startApi() {
  Promise.resolve(watches().start()).catch((error) => console.error('Watch scheduling unavailable:', error.message));
}

export function stopApi() {
  watchService?.stop();
}

function send(response, status, body) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(JSON.stringify(body));
}

function failure(status, message) {
  return Object.assign(new Error(message), { status });
}

async function readBody(request) {
  if (!/^application\/json(?:;|$)/i.test(request.headers['content-type'] || '')) {
    throw failure(415, 'Send a JSON request.');
  }
  const chunks = [];
  let bytes = 0;
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes > 96 * 1024) throw failure(413, 'The request exceeds the size limit.');
    chunks.push(chunk);
  }
  const body = (() => {
    try {
      return JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
      throw failure(400, 'Invalid JSON request.');
    }
  })();
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw failure(400, 'Send a JSON object.');
  return body;
}

function sanitizeSources(sources) {
  return Array.isArray(sources)
    ? [...new Set(sources)].filter((id) => sourceCatalog.some((source) => source.id === id))
    : [];
}

async function watchRequest(request, response, pathname) {
  const service = watches();
  if (pathname === '/api/watches' && request.method === 'GET') {
    send(response, 200, { watches: await service.list() });
    return true;
  }
  if (pathname === '/api/watches' && request.method === 'POST') {
    const body = await readBody(request);
    const sources = sanitizeSources(body.sources);
    if (!sources.length) throw failure(400, 'Choose at least one known source.');
    send(response, 201, { watch: await service.create({ ...body, sources }) });
    return true;
  }
  const match = pathname.match(/^\/api\/watches\/([\w-]{8,80})(\/run)?$/);
  if (!match) return false;
  const [, id, run] = match;
  if (run && request.method === 'POST') {
    await service.run(id);
    send(response, 200, { watch: (await service.list()).find((watch) => watch.id === id) });
    return true;
  }
  if (!run && request.method === 'PATCH') {
    const body = await readBody(request);
    if ('sources' in body) {
      body.sources = sanitizeSources(body.sources);
      if (!body.sources.length) throw failure(400, 'Choose at least one known source.');
    }
    send(response, 200, { watch: await service.update(id, body) });
    return true;
  }
  if (!run && request.method === 'DELETE') {
    await service.remove(id);
    send(response, 200, { removed: true });
    return true;
  }
  return false;
}

export async function handleApi(request, response) {
  const path = request.url?.split('?')[0];
  try {
    if (request.method === 'GET' && path === '/api/sources') {
      send(response, 200, { sources: sourceCatalog });
      return;
    }
    if (request.method === 'POST' && path === '/api/scan') {
      const body = await readBody(request);
      const query = typeof body.query === 'string' ? body.query.trim() : '';
      const sources = sanitizeSources(body.sources);
      if (query.length < 2 || query.length > 220 || !sources.length) {
        throw failure(400, 'Enter 2–220 characters and choose at least one source.');
      }
      const payload = await scanSources({ query, sources });
      send(response, 200, { ...payload, id: crypto.randomUUID(), date: new Date().toISOString() });
      return;
    }
    if (request.method === 'POST' && path === '/api/patent') {
      const body = await readBody(request);
      if (typeof body.publicationNumber !== 'string' || body.publicationNumber.length > 60) {
        throw failure(400, 'Enter a patent publication number.');
      }
      send(response, 200, await lookupPatent(body.publicationNumber));
      return;
    }
    if (path?.startsWith('/api/watches') && await watchRequest(request, response, path)) return;
    send(response, 404, { error: 'API endpoint unavailable.' });
  } catch (error) {
    const status = Number.isInteger(error.status) && error.status >= 400 && error.status <= 599
      ? error.status
      : error instanceof RangeError || error instanceof TypeError ? 400 : 500;
    if (status === 500) console.error(error);
    send(response, status, { error: status === 500 ? 'The request could not be completed. Try again.' : error.message });
  }
}
