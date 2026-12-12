import { useRef, useState } from 'react';
import {
  Button, ButtonGroup, DescriptionList, EmptyState, PageHeader, Panel, Pill,
  Skeleton, StatBand,
} from './kinetic-enterprise';
import { focusMobileRecord, stamp } from './workspace.js';

const examples = [
  {
    id: 'DEMO-001', title: 'Adaptive inference routing', kind: 'Repository change',
    reason: 'An illustrative release note mentions queue depth and per-request latency budgets.',
    excerpt: 'Dispatcher reads accelerator queue depth and selects a target against the request latency budget.',
    gap: 'The public note leaves the conditions for re-routing unresolved.',
    demo: true,
  },
  {
    id: 'DEMO-002', title: 'Edge battery diagnostics', kind: 'Launch comparison',
    reason: 'An illustrative launch describes on-device estimation during intermittent connectivity.',
    excerpt: 'The controller collects voltage and current during normal charge events and updates its local health estimate.',
    gap: 'Investigate whether the deployed estimator combines temperature and load-step evidence.',
    demo: true,
  },
  {
    id: 'DEMO-003', title: 'Warehouse robot localization', kind: 'Product update',
    reason: 'An illustrative product update describes localization with visual markers and inertial readings.',
    excerpt: 'Inertial motion estimates are maintained between visual marker detections.',
    gap: 'The description leaves the fallback trigger and correction sequence open.',
    demo: true,
  },
];

const filters = [
  { value: 'all', label: 'All activity' },
  { value: 'changes', label: 'Watch changes' },
  { value: 'cases', label: 'Cases' },
];

function RecentChanges({ records, selected, choose }) {
  return <div className="record-queue">
    <div className="queue-head"><span>Record</span><span>Signal</span><span>Activity</span></div>
    {records.map((row) => <button key={row.id} type="button" className="queue-row" aria-pressed={selected === row.id} onClick={(event) => choose(row.id, event.currentTarget)}>
      <span className="record-id">{row.shortId || row.id}</span>
      <span><strong>{row.title}</strong><small>{row.sourceName || row.kind}</small></span>
      <span className="queue-event"><Pill intent={row.case ? 'neutral' : row.demo ? 'neutral' : 'ok'}>{row.status || (row.demo ? 'Example' : row.change === 'changed' ? 'Updated' : 'New evidence')}</Pill></span>
    </button>)}
  </div>;
}

export default function Operations({ cases, watches, watchesLoaded, agentError, history, onScan, onWatch, onDiscover, onCase, onEvidence }) {
  const [filter, setFilter] = useState('all');
  const [selection, setSelection] = useState('');
  const detail = useRef(null);
  const activeRow = useRef(null);
  const readyCases = cases.filter((item) => item.status !== 'closed');
  const changes = watches.flatMap((watch) => (watch.lastRun?.results || []).map((item) => ({
    ...item, id: watch.id + '-' + item.id, shortId: 'WATCH', item, kind: 'Watch change',
    reason: item.tractionChange
      ? watch.name + ' · ' + item.tractionChange.previousCount + ' to ' + item.tractionChange.count + ' ' + item.tractionChange.metric
      : watch.name + ' · ' + watch.query,
    date: watch.lastRun?.finishedAt,
  })));
  const scanItems = history.slice(0, 3).flatMap((scan) => scan.results.slice(0, 4).map((item) => ({
    ...item, id: scan.id + '-' + item.id, shortId: 'SCAN', item, kind: 'Source scan',
    reason: 'Search terms · ' + scan.query, date: scan.date,
  })));
  const caseRows = readyCases.map((item) => ({
    id: item.id, shortId: 'CASE', title: item.title, case: item,
    kind: 'Investigation', reason: item.summary || 'Saved investigation',
    date: item.updatedAt || item.createdAt, status: 'In review',
  }));
  const liveRows = [...changes, ...scanItems, ...caseRows].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  const records = (filter === 'cases' ? caseRows : filter === 'changes' ? changes : liveRows.length ? liveRows : examples).slice(0, 12);
  const selected = records.find((row) => row.id === selection) || records[0];
  const running = watches.filter((item) => item.status === 'running').length;
  const degraded = new Set([
    ...(history[0]?.statuses || []),
    ...watches.flatMap((watch) => watch.lastRun?.sources || []),
  ].filter((status) => status.status === 'error').map((status) => status.id));
  return <>
    <div className="page-actions">
      <PageHeader title="Operations" lead="Watch software releases, track patent publications, and build evidence-led cases." />
      <div className="action-row">
        <Button onClick={onWatch}>Create watch</Button>
        <Button variant="primary" onClick={() => onScan()}>New scan</Button>
      </div>
    </div>
    <StatBand stats={[
      { label: 'Cases in review', value: readyCases.length },
      { label: 'Active watches', value: watchesLoaded ? watches.filter((item) => item.enabled).length : '—', muted: !watchesLoaded },
      { label: 'Latest watch changes', value: changes.length },
      { label: 'Source errors', value: degraded.size, muted: degraded.size === 0 },
    ]} />
    <div className="operations-grid">
      <Panel title="Review queue">
        <div className="between queue-tools"><ButtonGroup options={filters} value={filter} onChange={(value) => { setFilter(value); activeRow.current = null; }} label="Review queue filter" />
          {running > 0 && <Pill processing intent="ok">{running} running</Pill>}
        </div>
        {records.length ? <RecentChanges records={records} selected={selected?.id} choose={(id, control) => {
          setSelection(id);
          activeRow.current = control;
          focusMobileRecord(detail.current);
        }} />
          : <EmptyState title={filter === 'changes' ? 'No watch changes yet' : 'No cases in review'}>{filter === 'changes' ? 'Results appear here when a watch finds new or changed records.' : 'Save a claim chart in LOLgotchaLOL to start a case.'}</EmptyState>}
      </Panel>
      <Panel title="Evidence inspector">
        {selected ? <div className="inspector" ref={detail} tabIndex={-1} role="region" aria-label="Selected evidence">
          <Button variant="ghost" className="mobile-record-back" onClick={() => focusMobileRecord(activeRow.current)} hidden={!activeRow.current?.isConnected}>Back to queue</Button>
          <div className="action-row"><Pill intent={selected.demo ? 'neutral' : 'ok'}>{selected.demo ? 'Illustrative data' : selected.kind}</Pill></div>
          <h2>{selected.title}</h2>
          {selected.date && <div className="record-id">{stamp(selected.date)}</div>}
          <p>{selected.reason}</p>
          {(selected.excerpt || selected.description) && <blockquote>{selected.excerpt || selected.description}</blockquote>}
          {selected.gap && <DescriptionList items={[{ term: 'Open question', detail: selected.gap }]} />}
          <div className="action-row">
            {selected.case ? <Button onClick={() => onCase(selected.case)}>Open case</Button>
              : selected.item ? <Button onClick={() => onEvidence(selected.item)}>Investigate</Button>
              : <Button onClick={() => onScan({ query: selected.title })}>Search this topic</Button>}
          </div>
        </div> : <EmptyState title="Select a record">Its source and next actions appear here.</EmptyState>}
      </Panel>
    </div>
    <Panel title="Monitoring">
      {!watchesLoaded && !agentError ? <Skeleton label="Loading watch status" /> : <div className="between">
        <p>{agentError || (watches.length ? 'Watch schedules run on the IPStephGPT server. Recent changes appear in the review queue.' : 'Create a recurring watch for a product category, patent topic, or repository technology.')}</p>
        <div className="action-row"><Button onClick={onDiscover}>Find launches</Button><Button onClick={onWatch}>Manage watches</Button></div>
      </div>}
    </Panel>
  </>;
}
