import { createHash, randomUUID } from 'node:crypto';
import { mkdir, open, readFile, rename, rm } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { analyzeOverlap } from './analysis.mjs';
import { scanSources, sourceCatalog } from './sources.mjs';

const intervals = { '15m': 900_000, '1h': 3_600_000, '6h': 21_600_000, '24h': 86_400_000 };
const sourceIds = sourceCatalog.map(({ id }) => id);
const sourceStates = new Set(['completed', 'limited', 'manual', 'error', 'unconfigured']);
const productSources = new Set(['github', 'github-trending', 'hackernews', 'producthunt', 'g2', 'rea']);
const tractionMethods = new Set(['lifetime-average', 'reported-window']);
const historyLimit = 8;
const watchLimit = 24;
const resultLimit = 48;
const fingerprintLimit = 300;
const concurrency = 2;

function watchError(message, status = 400) {
  return Object.assign(new Error(message), { status });
}

function watchText(value, field, limit) {
  if (typeof value !== 'string' || value.trim().length > limit) {
    throw watchError(`${field} must be text of ${limit.toLocaleString('en-US')} characters or fewer.`);
  }
  return value.trim();
}

function validateWatch(input, previous = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw watchError('Provide watch settings.');

  const {
    name = previous.name ?? '', query = previous.query ?? '', sources = previous.sources ?? [],
    interval = previous.interval ?? '1h', enabled = previous.enabled ?? true,
    claimText = previous.claimText ?? '', patentNumber = previous.patentNumber ?? '', productName = previous.productName ?? '',
  } = input;
  const cleanName = watchText(name, 'Watch name', 120);
  const cleanQuery = watchText(query, 'Research query', 220).replace(/\s+/g, ' ');
  if (!cleanName) throw watchError('Enter a watch name.');
  if (cleanQuery.length < 2) throw watchError('Enter a search query of at least two characters.');
  if (!Array.isArray(sources) || !sources.length || sources.some((source) => !sourceIds.includes(source))) {
    throw watchError('Choose at least one source from the source catalog.');
  }
  if (typeof interval !== 'string' || !Object.hasOwn(intervals, interval)) throw watchError('Choose a 15m, 1h, 6h, or 24h interval.');
  if (typeof enabled !== 'boolean') throw watchError('Watch enabled status must be true or false.');

  return {
    name: cleanName, query: cleanQuery, sources: sourceIds.filter((source) => sources.includes(source)), interval, enabled,
    claimText: watchText(claimText, 'Claim text', 16_000),
    patentNumber: watchText(patentNumber, 'Patent reference', 160),
    productName: watchText(productName, 'Product name', 160),
  };
}

function clipped(value, length) {
  return typeof value === 'string' ? value.trim().slice(0, length) : '';
}

function publicUrl(value) {
  try {
    const url = new URL(value);
    if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) return url.href.slice(0, 2048);
  } catch {
    return '';
  }
  return '';
}

function stableUrl(value) {
  const url = new URL(value);
  url.hash = '';
  for (const name of [...url.searchParams.keys()]) {
    if (/^(?:utm_|ref$|fbclid$|gclid$)/i.test(name)) url.searchParams.delete(name);
  }
  url.searchParams.sort();
  return url.href;
}

function countValue(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

function normalizeTraction(value) {
  const count = countValue(value?.count);
  const metric = clipped(value?.metric, 40);
  const method = value?.method;
  const windowDays = countValue(value?.windowDays) || undefined;
  if (count === undefined || !metric || !tractionMethods.has(method) || (method === 'reported-window' && !windowDays)) return undefined;

  const observedAt = Date.parse(clipped(value.observedAt, 40));
  return {
    metric, count, method, windowDays,
    averagePerDay: Number.isFinite(value.averagePerDay) && value.averagePerDay >= 0 ? value.averagePerDay : undefined,
    ageDays: countValue(value.ageDays),
    observedAt: Number.isFinite(observedAt) ? new Date(observedAt).toISOString() : undefined,
    sourceUrl: publicUrl(value.sourceUrl) || undefined,
    comments: countValue(value.comments), forks: countValue(value.forks),
  };
}

function normalizeResult(entry) {
  if (!entry || !sourceIds.includes(entry.source)) return null;
  const title = clipped(entry.title, 360);
  const url = publicUrl(entry.url);
  const id = clipped(entry.id, 600) || (url && `${entry.source}:${stableUrl(url)}`);
  if (!title || !id) return null;
  return {
    id, source: entry.source, sourceName: clipped(entry.sourceName, 100), kind: clipped(entry.kind, 40),
    title, url, description: clipped(entry.description, 800), text: clipped(entry.text, 6_000),
    date: clipped(entry.date, 40), evidenceUrl: publicUrl(entry.evidenceUrl), officialUrl: publicUrl(entry.officialUrl),
    productUrl: publicUrl(entry.productUrl) || undefined, traction: normalizeTraction(entry.traction),
    weeklyStars: countValue(entry.weeklyStars), points: countValue(entry.points), stars: countValue(entry.stars),
    publicationNumber: clipped(entry.publicationNumber, 100), owner: clipped(entry.owner, 120),
    assignee: clipped(entry.assignee, 240), contentSha: clipped(entry.contentSha, 100),
    ...(Array.isArray(entry.claims) && entry.claims.length ? { claimCount: entry.claims.length } : {}),
  };
}

function canonicalId(entry) {
  if (entry.source === 'arxiv') return entry.id.replace(/v\d+$/i, '');
  if (entry.url && entry.id.startsWith(`${entry.source}:http`)) return `${entry.source}:${stableUrl(entry.url)}`;
  return entry.id;
}

function fingerprint(value) {
  return createHash('sha256').update(value).digest('hex');
}

function fingerprintText(value) {
  return value.replace(/\s+/g, ' ');
}

function compareTraction(current, previous) {
  if (!current) return { baseline: previous };
  const { metric, method, windowDays, count } = current;
  const baseline = { metric, method, windowDays, count };
  const comparable = previous?.metric === metric && previous.method === method && previous.windowDays === windowDays;
  if (!comparable) return { baseline };

  const delta = count - previous.count;
  const threshold = Math.max(metric === 'points' ? 10 : 15, Math.ceil(previous.count * 0.2));
  const observedChange = method === 'reported-window' ? Math.abs(delta) : delta;
  return observedChange >= threshold
    ? { baseline, change: { metric, method, windowDays, previousCount: previous.count, count, delta, threshold } }
    : { baseline, unchanged: previous };
}

function noticeChanges(results, seen) {
  const fingerprints = new Map(seen.map(({ id, ...details }) => [id, details]));
  const reviewed = new Set();
  const changes = [];
  for (const entry of results) {
    const id = canonicalId(entry);
    if (reviewed.has(id)) continue;
    reviewed.add(id);

    const prior = fingerprints.get(id);
    const summaryFields = [entry.title, entry.description, entry.owner, entry.assignee].map(fingerprintText);
    const summary = fingerprint(JSON.stringify([...summaryFields, entry.claimCount]));
    const text = fingerprintText(entry.text);
    const excerpt = text && text !== summaryFields[1] ? fingerprint(text) : '';
    const detail = entry.contentSha || excerpt;
    const traction = compareTraction(entry.traction, prior?.traction);
    const contentChanged = summary !== prior?.summary || Boolean(detail && detail !== prior?.detail);
    const reported = contentChanged || Boolean(traction.change);
    if (!prior) changes.push({ ...entry, change: 'new' });
    else if (reported) changes.push({ ...entry, change: 'changed', tractionChange: traction.change });
    fingerprints.delete(id);
    fingerprints.set(id, {
      summary, detail: detail || prior?.detail || '',
      traction: reported ? traction.baseline : traction.unchanged ?? traction.baseline,
    });
  }
  return {
    changes, resultCount: reviewed.size,
    fingerprints: [...fingerprints].slice(-fingerprintLimit).map(([id, details]) => ({ id, ...details })),
  };
}

function scanCoverage(selected, reported, results) {
  return selected.map((id) => {
    const provider = reported.find((entry) => entry?.id === id);
    const count = results.filter((entry) => entry.source === id).length;
    return {
      id, status: sourceStates.has(provider?.status) ? provider.status : count ? 'limited' : 'error',
      count, message: clipped(provider?.message, 300) || 'The source did not report its scan status.',
      url: publicUrl(provider?.url),
    };
  });
}

function claimCandidates(settings, records) {
  if (!settings.claimText) return { overlap: null, overlapCandidates: [] };
  const target = settings.productName.toLowerCase();
  const candidates = records.filter(({ source, title, owner, url, productUrl }) => productSources.has(source)
    && (!target || [title, owner, url, productUrl].some((value) => value?.toLowerCase().includes(target))));
  const reports = candidates.map((record) => ({
    report: analyzeOverlap({
      claimText: settings.claimText, evidence: [{ ...record, url: record.evidenceUrl || record.url }],
      patentNumber: settings.patentNumber, productName: record.title,
    }),
    title: record.title, url: record.url, source: record.source,
  })).sort((a, b) => b.report.matchedCount - a.report.matchedCount || b.report.score - a.report.score);

  return {
    overlap: reports[0]?.report ?? null,
    overlapCandidates: reports.slice(0, 5).map(({ report, title, url, source }) => ({
      title, url, source, score: report.score, matchedCount: report.matchedCount,
      partialCount: report.partialCount, gapCount: report.gapCount,
    })),
  };
}

function watchView(watch) {
  const { seen, activeRun, ...view } = watch;
  return structuredClone({ ...view, lastRun: watch.runs[0] ?? null, activeRun });
}

function findWatch(state, id) {
  const watch = state.watches.find((entry) => entry.id === id);
  if (!watch) throw watchError('Watch not found.', 404);
  return watch;
}

function sameScope(first, second) {
  return first.query === second.query && first.sources.join() === second.sources.join();
}

function addRun(watch, run) {
  watch.activeRun = null;
  watch.lastRunAt = run.finishedAt;
  watch.status = run.status;
  watch.runs = [run, ...watch.runs].slice(0, historyLimit);
}

function failedRun(previous, finishedAt, error) {
  return {
    ...previous, finishedAt, status: 'failed', sources: [], newCount: 0, changedCount: 0,
    resultCount: 0, results: [], overlap: null, overlapCandidates: [], error,
  };
}

async function writeStore(file, state) {
  await mkdir(dirname(file), { recursive: true, mode: 0o700 });
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    const handle = await open(temporary, 'wx', 0o600);
    try {
      await handle.writeFile(`${JSON.stringify(state)}\n`, 'utf8');
      await handle.sync();
    } finally {
      await handle.close();
    }
    await rename(temporary, file);
  } catch (error) {
    await rm(temporary, { force: true }).catch(() => {});
    throw error;
  }
}

export function createWatchService({ file, scan = scanSources, now = Date.now } = {}) {
  if (!file) throw new TypeError('A watch storage file is required.');
  const path = resolve(file);
  const pending = new Map();
  const automaticRetries = new Map();
  const queuedSlots = [];
  let activeSlots = 0;
  let timer;
  let started = false;
  let state;
  let serialized = Promise.resolve();

  const clock = () => Number(now());
  const stamp = () => new Date(clock()).toISOString();
  const nextStamp = (interval) => new Date(clock() + intervals[interval]).toISOString();

  async function load() {
    if (state) return;
    let saved;
    try {
      saved = JSON.parse(await readFile(path, 'utf8'));
    } catch (error) {
      if (error.code !== 'ENOENT') throw watchError('Watch storage could not be read.', 500);
      saved = { version: 1, watches: [] };
    }
    if (saved?.version !== 1 || !Array.isArray(saved.watches)) throw watchError('Watch storage format is invalid.', 500);
    const interrupted = saved.watches.filter((watch) => watch.activeRun);
    if (interrupted.length) {
      const recoveredAt = stamp();
      for (const watch of interrupted) {
        addRun(watch, failedRun(watch.activeRun, recoveredAt, 'This scan was interrupted before its results were saved.'));
        watch.nextRunAt = watch.enabled ? recoveredAt : null;
      }
      await writeStore(path, saved);
    }
    state = saved;
  }

  function lock(action) {
    const operation = serialized.then(async () => {
      await load();
      return action();
    });
    serialized = operation.catch(() => {});
    return operation;
  }

  function change(action) {
    return lock(async () => {
      const next = structuredClone(state);
      const result = action(next);
      try {
        await writeStore(path, next);
      } catch {
        throw watchError('Watch changes could not be saved.', 500);
      }
      state = next;
      schedule();
      return result;
    });
  }

  async function useScanSlot(action) {
    if (activeSlots >= concurrency) await new Promise((release) => queuedSlots.push(release));
    else activeSlots += 1;

    try {
      return await action();
    } finally {
      const queued = queuedSlots.shift();
      if (queued) queued();
      else activeSlots -= 1;
    }
  }

  function eligible() {
    return state.watches.flatMap((watch) => {
      if (!watch.enabled || !watch.nextRunAt || pending.has(watch.id)) return [];
      const scheduled = Date.parse(watch.nextRunAt);
      if (!Number.isFinite(scheduled)) return [];
      return [{ id: watch.id, dueAt: Math.max(scheduled, automaticRetries.get(watch.id) ?? 0) }];
    }).sort((a, b) => a.dueAt - b.dueAt);
  }

  function schedule() {
    clearTimeout(timer);
    timer = undefined;
    if (!started || !state || pending.size >= concurrency) return;
    const upcoming = eligible()[0];
    if (!upcoming) return;
    timer = setTimeout(() => {
      if (!started) return;
      const due = eligible().filter(({ dueAt }) => dueAt <= clock()).slice(0, concurrency - pending.size);
      for (const { id } of due) {
        enqueueRun(id, false).catch(() => {
          automaticRetries.set(id, clock() + 60_000);
          schedule();
        });
      }
      schedule();
    }, Math.max(1, upcoming.dueAt - clock()));
    timer.unref?.();
  }

  async function executeRun(id, job) {
    const plan = await change((next) => {
      const watch = job.manual ? findWatch(next, id) : next.watches.find((entry) => entry.id === id);
      if (!job.manual && (!watch?.enabled || !watch.nextRunAt || Date.parse(watch.nextRunAt) > clock())) return null;
      const startedAt = stamp();
      if (watch.activeRun) addRun(watch, failedRun(watch.activeRun, startedAt, 'This scan was interrupted before its results were saved.'));
      watch.activeRun = { id: randomUUID(), scanId: randomUUID(), startedAt, query: watch.query };
      watch.status = 'running';
      return structuredClone(watch);
    });
    if (!plan) return job.manual ? executeRun(id, job) : null;

    let payload;
    try {
      payload = await scan({ query: plan.query, sources: plan.sources });
      if (!Array.isArray(payload?.results) || !Array.isArray(payload?.statuses)) throw new Error('Invalid scan response');
    } catch {
      payload = null;
    }

    const finishedAt = stamp();
    const records = payload ? payload.results.map(normalizeResult).filter((entry) => entry && plan.sources.includes(entry.source)) : [];
    const detected = noticeChanges(records, plan.seen);
    const sources = scanCoverage(plan.sources, payload?.statuses ?? [], records);
    const automated = sources.some(({ status }) => status === 'completed' || status === 'limited');
    const status = sources.every((source) => source.status === 'completed') ? 'completed' : automated ? 'partial' : 'failed';
    const error = status === 'failed'
      ? payload ? 'The selected sources could not complete an automated scan.' : 'The scan could not retrieve source results.'
      : null;
    const match = claimCandidates(plan, records);
    const runRecord = {
      ...plan.activeRun, finishedAt, status, sources, resultCount: detected.resultCount,
      newCount: detected.changes.filter(({ change }) => change === 'new').length,
      changedCount: detected.changes.filter(({ change }) => change === 'changed').length,
      results: detected.changes.slice(0, resultLimit).map((entry) => ({ ...entry, text: entry.text.slice(0, 2_000) })), ...match, error,
    };

    return change((next) => {
      const watch = next.watches.find((entry) => entry.id === id);
      if (!watch) return null;
      if (automated && sameScope(watch, plan)) watch.seen = detected.fingerprints;
      addRun(watch, runRecord);
      watch.nextRunAt = watch.enabled ? nextStamp(watch.interval) : null;
      return watchView(watch);
    });
  }

  function enqueueRun(id, manual) {
    const existing = pending.get(id);
    if (existing) {
      if (manual) existing.manual = true;
      return existing.promise;
    }
    const job = { manual };
    job.promise = useScanSlot(() => executeRun(id, job)).finally(() => {
      pending.delete(id);
      schedule();
    });
    pending.set(id, job);
    return job.promise;
  }

  return {
    list: () => lock(() => state.watches.map(watchView)),
    create: (input) => change((next) => {
      if (next.watches.length >= watchLimit) throw watchError(`This workspace can store up to ${watchLimit} watches.`, 409);
      const settings = validateWatch(input);
      const createdAt = stamp();
      const watch = {
        ...settings, id: randomUUID(), createdAt, updatedAt: createdAt,
        nextRunAt: settings.enabled ? nextStamp(settings.interval) : null, lastRunAt: null,
        status: 'idle', activeRun: null, runs: [], seen: [],
      };
      next.watches.unshift(watch);
      return watchView(watch);
    }),
    update: (id, input) => change((next) => {
      const watch = findWatch(next, id);
      const settings = validateWatch(input, watch);
      const scopeChanged = !sameScope(watch, settings);
      const replan = scopeChanged || watch.interval !== settings.interval || !watch.enabled;
      Object.assign(watch, settings, { updatedAt: stamp() });
      if (scopeChanged) watch.seen = [];
      if (!settings.enabled) watch.nextRunAt = null;
      else if (replan) watch.nextRunAt = nextStamp(settings.interval);
      automaticRetries.delete(id);
      return watchView(watch);
    }),
    remove: (id) => change((next) => {
      findWatch(next, id);
      next.watches = next.watches.filter((watch) => watch.id !== id);
      automaticRetries.delete(id);
    }),
    run: (id) => enqueueRun(id, true),
    start: () => {
      started = true;
      return lock(schedule);
    },
    stop: () => {
      started = false;
      clearTimeout(timer);
      timer = undefined;
    },
  };
}
