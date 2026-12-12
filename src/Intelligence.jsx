import { useRef, useState } from 'react';
import {
  Button, Checkbox, DescriptionList, Dialog, EmptyState, Fieldset, FormFoot, Note,
  PageHeader, Panel, Pill, Progress, Select, Skeleton, TextArea, TextField,
} from './kinetic-enterprise';
import { focusMobileRecord, publicLink, requestJson, sameEvidence, sourceTitle, stamp } from './workspace.js';

const discoverySources = ['producthunt', 'hackernews', 'github-trending'];
const defaultSources = ['patents', 'github', 'producthunt', 'hackernews', 'github-trending'];
const outcomes = {
  completed: ['Complete', 'ok'], limited: ['Limited', 'warn'], manual: ['Manual review', 'neutral'],
  unconfigured: ['Needs setup', 'warn'], error: ['Source failed', 'bad'],
};
const modes = {
  live: ['Available', 'ok'], optional: ['Optional setup', 'neutral'], unconfigured: ['Needs setup', 'warn'],
};

export function ScanDialog({ seed, sources, onClose, onComplete }) {
  const [query, setQuery] = useState(seed.query || '');
  const [ids, setIds] = useState(() => {
    const preset = seed.sources?.length ? seed.sources : seed.discovery ? discoverySources : defaultSources;
    return preset.filter((id) => sources.some((source) => source.id === id));
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function select(id) {
    setIds((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);
  }

  async function submit(event) {
    event.preventDefault();
    if (busy || query.trim().length < 2 || !ids.length) return;
    setBusy(true);
    setError('');
    try {
      const scan = await requestJson('/api/scan', 'POST', { query: query.trim(), sources: ids });
      onComplete({ ...scan, context: { patentNumber: seed.patentNumber, productName: seed.productName } });
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  return <Dialog open title={seed.discovery ? 'Scan launches' : 'New scan'} onClose={() => { if (!busy) onClose(); }}>
    <form onSubmit={submit} className="stack">
      <TextField label="Search terms" placeholder="e.g. inference request routing" required value={query} minLength={2} maxLength={220} onChange={(event) => setQuery(event.target.value)} disabled={busy}
        help="Selected public sources receive these terms." />
      <Fieldset legend="Sources">
        <div className="source-checks">
          {sources.map((source) => <Checkbox key={source.id} label={source.name} checked={ids.includes(source.id)} onChange={() => select(source.id)} disabled={busy} />)}
        </div>
        {!sources.length && <p>Source catalog is loading. Close and reopen this scan after it loads.</p>}
      </Fieldset>
      {busy && <Progress caption="Querying selected sources" />}
      {error && <Note intent="bad" title="Scan failed">{error}</Note>}
      <div className="action-row end"><Button onClick={onClose} disabled={busy}>Cancel</Button><Button variant="primary" type="submit" loading={busy} disabled={query.trim().length < 2 || !ids.length}>Run scan</Button></div>
    </form>
  </Dialog>;
}

function StatusRows({ scan, sources }) {
  if (!scan.statuses?.length) return null;
  return <Panel title="Scan coverage">
    <div className="source-list">
      {scan.statuses.map((status) => {
        const [label, intent] = outcomes[status.status] || ['Unknown outcome', 'neutral'];
        const href = publicLink(status.url);
        return <div className="source-row" key={status.id}>
          <div><strong>{sourceTitle(sources, status.id)}</strong><p>{status.message || ''}</p></div>
          <span className="record-id">{status.count || 0} records</span>
          <Pill intent={intent}>{label}</Pill>
          {href && <a className="record-link" href={href} target="_blank" rel="noreferrer">Search source</a>}
        </div>;
      })}
    </div>
  </Panel>;
}

function Traction({ item }) {
  const metric = item.traction;
  if (metric && Number.isFinite(metric.count)) {
    if (metric.method === 'reported-window') return <span className="record-id">{metric.count.toLocaleString()} {metric.metric} · {metric.windowDays}d</span>;
    const rate = Number.isFinite(metric.averagePerDay) ? ' · ' + Number(metric.averagePerDay.toFixed(1)) + '/day avg' : '';
    return <span className="record-id">{metric.count} {metric.metric}{rate}</span>;
  }
  if (item.source === 'producthunt' && item.date) return <span className="record-id">Launch · {item.date.slice(0, 10)}</span>;
  return null;
}

function Results({ scan, sources, evidence, onAdd, onInvestigate }) {
  const [filter, setFilter] = useState('all');
  const [selected, setSelected] = useState('');
  const detail = useRef(null);
  const activeRow = useRef(null);
  const items = scan.results || [];
  const visible = items.filter((item) => filter === 'all' || item.source === filter);
  const shown = visible.find((item) => item.id === selected) || visible[0];
  const saved = shown && evidence.some((item) => sameEvidence(item, shown));
  const url = publicLink(shown?.url);
  const productUrl = publicLink(shown?.productUrl);
  const official = publicLink(shown?.officialUrl);
  const sourceOptions = [...new Set(items.map((item) => item.source))]
    .map((id) => ({ value: id, label: sourceTitle(sources, id) }));

  return <>
    <div className="operations-grid results-grid">
      <Panel title="Results">
        <div className="between">
          <p className="record-id">{items.length} records · {stamp(scan.date)}</p>
          {sourceOptions.length > 1 && (
            <Select label="Filter by source" options={[{ value: 'all', label: 'All sources' }, ...sourceOptions]} value={filter} onChange={(event) => { setFilter(event.target.value); activeRow.current = null; }} />
          )}
        </div>
        <div className="results-list">
          {visible.map((item) => <button key={item.id} className="result-row" type="button" aria-pressed={item.id === shown?.id} onClick={(event) => {
            setSelected(item.id);
            activeRow.current = event.currentTarget;
            focusMobileRecord(detail.current);
          }}>
            <span><strong>{item.title}</strong><small>{item.sourceName || sourceTitle(sources, item.source)}</small></span>
            <Traction item={item} />
          </button>)}
        </div>
        {!items.length && <EmptyState title="No records returned">Check scan coverage for provider errors or adjust your search terms.</EmptyState>}
      </Panel>
      <Panel title="Source record">
        {shown ? <div className="inspector stack" ref={detail} tabIndex={-1} role="region" aria-label="Selected source record">
          <Button variant="ghost" className="mobile-record-back" onClick={() => focusMobileRecord(activeRow.current)} hidden={!activeRow.current?.isConnected}>Back to results</Button>
          <div className="action-row"><Pill intent="neutral">{sourceTitle(sources, shown.source)}</Pill><Traction item={shown} /></div>
          <h2>{shown.title}</h2>
          {shown.date && <div className="record-id">{stamp(shown.date)}</div>}
          {shown.description && <p>{shown.description}</p>}
          {shown.text && shown.text !== shown.description && <details><summary>Inspect captured text</summary><blockquote>{shown.text}</blockquote></details>}
          {shown.traction?.method === 'lifetime-average' && <p className="fine-print">Daily average uses the current count and record age. Source activity differs across platforms.</p>}
          {shown.traction?.method === 'reported-window' && <p className="fine-print">GitHub reports this star count for the last {shown.traction.windowDays} days.</p>}
          {shown.tractionChange && <p>Watch change · {shown.tractionChange.previousCount} to {shown.tractionChange.count} {shown.tractionChange.metric}</p>}
          <div className="action-row">
            {url && <a className="record-link" href={url} target="_blank" rel="noreferrer">Open source</a>}
            {productUrl && productUrl !== url && <a className="record-link" href={productUrl} target="_blank" rel="noreferrer">Open product</a>}
            {official && <a className="record-link" href={official} target="_blank" rel="noreferrer">Official record</a>}
            {publicLink(shown.traction?.sourceUrl) && shown.traction.sourceUrl !== url && <a className="record-link" href={shown.traction.sourceUrl} target="_blank" rel="noreferrer">Traction source</a>}
          </div>
          <div className="action-row">
            <Button onClick={() => onAdd({ ...shown, capturedAt: scan.date })} disabled={saved}>{saved ? 'Evidence saved' : 'Save evidence'}</Button>
            <Button onClick={() => onInvestigate(shown, scan.context)}>Investigate</Button>
          </div>
        </div> : <EmptyState title="No record selected">Select a search result to inspect its source and traction.</EmptyState>}
      </Panel>
    </div>
    {scan.overlap && <Panel title="Watch claim review"><p>{scan.overlap.summary}</p></Panel>}
    <StatusRows scan={scan} sources={sources} />
  </>;
}

export function Discovery({ current, history, sources, evidence, onScan, onOpen, onAdd, onInvestigate }) {
  const [showHistory, setShowHistory] = useState(false);
  return <>
    <div className="page-actions">
      <PageHeader title="Discovery" lead="Find new launches, startup discussions, repositories, and patent publications." />
      <div className="action-row"><Button onClick={() => setShowHistory(!showHistory)}>{showHistory ? 'Hide history' : 'Scan history'}</Button>
        <Button variant="primary" onClick={() => onScan({ discovery: true, query: 'software' })}>Scan launches</Button>
      </div>
    </div>
    {showHistory && <Panel title="Recent scans">
      {history.length ? <div className="source-list">{history.map((scan) => <div className="source-row" key={scan.id}>
        <div><strong>{scan.query}</strong><p>{stamp(scan.date)} · {scan.results.length} records</p></div><Button size="sm" onClick={() => onOpen(scan)}>View results</Button>
      </div>)}</div> : <EmptyState title="No scans recorded">Completed on-demand scans appear here.</EmptyState>}
    </Panel>}
    {current ? <>
      <Panel title="Current search"><p className="query-value">{current.query}</p></Panel>
      <Results key={current.id} scan={current} sources={sources} evidence={evidence} onAdd={onAdd} onInvestigate={onInvestigate} />
    </> : <Panel title="Source selection"><p>Start with recent launches from Product Hunt, Show HN, and GitHub. Run a targeted scan for more sources or enter a specific technology.</p>
      <Button onClick={() => onScan()}>Set search terms</Button>
    </Panel>}
  </>;
}

export function Sources({ sources, history, watches, error, onScan }) {
  const statuses = [...history, ...watches.filter((watch) => watch.lastRun).map((watch) => ({
    date: watch.lastRun.finishedAt, statuses: watch.lastRun.sources,
  }))].sort((first, second) => String(second.date || '').localeCompare(String(first.date || '')));
  return <>
    <PageHeader title="Sources" lead="See where IPStephGPT searches and how each provider responded." />
    {error && <Note intent="bad" title="Catalog unavailable">{error}</Note>}
    <Panel title="Source catalog">
      {!sources.length && !error ? <Skeleton label="Loading sources" /> : <div className="source-list">
        {sources.map((source) => {
          const recent = statuses.find((scan) => scan.statuses?.some((item) => item.id === source.id));
          const outcome = recent?.statuses.find((item) => item.id === source.id);
          const [label, intent] = outcome ? outcomes[outcome.status] || ['Unknown outcome', 'neutral'] : modes[source.mode] || ['Available', 'neutral'];
          const url = publicLink(source.url);
          return <div className="source-row" key={source.id}>
            <div><strong>{source.name}</strong><p>{source.description}</p>{outcome && <small>{stamp(recent.date)} · {outcome.message}</small>}</div>
            <Pill intent={intent}>{label}</Pill>
            {url && <a className="record-link" href={url} target="_blank" rel="noreferrer">Open source</a>}
            <Button size="sm" onClick={() => onScan({ sources: [source.id] })}>Scan</Button>
          </div>;
        })}
      </div>}
      <p className="fine-print">Coverage is query-based and bounded by provider access, indexing, and result limits. Check the underlying official register for a patent’s current legal status in the selected jurisdiction.</p>
    </Panel>
  </>;
}

export function Evidence({ evidence, onAdd, onRemove, onInvestigate }) {
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const [remove, setRemove] = useState(null);
  const [error, setError] = useState('');
  const visible = evidence.filter((item) => [item.title, item.source, item.description, item.sourceName].some((value) => String(value || '').toLowerCase().includes(query.trim().toLowerCase())));

  function add(event) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const title = String(data.get('title') || '').trim();
    const description = String(data.get('excerpt') || '').trim();
    const urlInput = String(data.get('url') || '').trim();
    const url = publicLink(urlInput);
    if (!title || !description || (urlInput && !url)) {
      setError('Enter a title and an excerpt, with a valid source URL when available.');
      return;
    }
    onAdd({ id: crypto.randomUUID(), title, description, source: 'manual', sourceName: 'Manual evidence', url, capturedAt: new Date().toISOString() });
    setAdding(false);
    setError('');
  }

  return <>
    <div className="page-actions"><PageHeader title="Evidence" lead="Preserve the source record, excerpt, and date behind each finding." />
      <Button variant="primary" onClick={() => { setError(''); setAdding(true); }}>Add evidence</Button>
    </div>
    <Panel title="Vault">
      <TextField label="Filter evidence" value={query} onChange={(event) => setQuery(event.target.value)} />
      <div className="source-list">
        {visible.map((item) => {
          const url = publicLink(item.url);
          return <div className="source-row" key={item.id}>
            <div><strong>{item.title}</strong><p>{item.description}</p><small>{item.sourceName || item.source} · {stamp(item.capturedAt || item.date)}</small></div>
            <div className="action-row">{url && <a className="record-link" href={url} target="_blank" rel="noreferrer">Open source</a>}<Button size="sm" onClick={() => onInvestigate(item)}>Investigate</Button><Button size="sm" variant="ghost" onClick={() => setRemove(item)}>Remove</Button></div>
          </div>;
        })}
      </div>
      {!visible.length && <EmptyState title={query ? 'No matching evidence' : 'No evidence saved'}>{query ? 'Try a shorter search term.' : 'Save a scan result or add an excerpt from a known source.'}</EmptyState>}
    </Panel>
    {adding && <Dialog open title="Add evidence" onClose={() => setAdding(false)}>
      <form className="stack" onSubmit={add}>
        <TextField label="Title" name="title" required maxLength={160} />
        <TextField label="Source URL" name="url" type="url" />
        <TextArea label="Excerpt" name="excerpt" required maxLength={4000} />
        {error && <Note intent="bad" title="Review the evidence fields">{error}</Note>}
        <FormFoot note="Stored in this browser."><Button type="submit" variant="primary">Save evidence</Button></FormFoot>
      </form>
    </Dialog>}
    {remove && <Dialog destructive open title="Remove evidence from the vault" onClose={() => setRemove(null)}
      footer={<><Button onClick={() => setRemove(null)}>Cancel</Button><Button variant="danger-solid" onClick={() => { onRemove(remove.id); setRemove(null); }}>Remove</Button></>}>
      <p>{remove.title} will be removed from the vault. Copies already attached to a case stay there.</p>
    </Dialog>}
  </>;
}
