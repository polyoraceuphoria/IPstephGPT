import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Button, DataTable, DescriptionList, Dialog, EmptyState, FormFoot, Grid2,
  Note, PageHeader, Pagination, Panel, Pill, Select, StatBand, Steps, TabPanel,
  Tabs, TextArea, TextField,
} from './kinetic-enterprise';
import { analyzeOverlap } from '../lib/analysis.mjs';

const intakeTabs = [
  { value: 'patent', label: 'Start with a patent' },
  { value: 'product', label: 'Start with a product' },
];

const limitationLabels = {
  supported: ['Textual support', 'ok'],
  partial: ['Partial support', 'warn'],
  unmapped: ['Evidence gap', 'neutral'],
};

const searchSources = {
  product: ['github', 'producthunt', 'g2', 'hackernews', 'arxiv'],
  patents: ['patents', 'arxiv'],
};

const initialScope = { patentNumber: '', claimNumber: '', claimText: '', productName: '', version: '', jurisdiction: 'US' };
const manualInitial = { title: '', text: '', url: '', date: '', version: '' };
const pageSize = 6;
const chartEvidenceLimit = 60;

const demoScope = {
  patentNumber: 'DEMO-US-041',
  claimNumber: '1',
  claimText: [
    'A deployment controller that detects model latency drift;',
    'adjusts an inference routing table in response to the drift; and',
    'writes a signed configuration receipt to an append-only log.',
  ].join('\n'),
  productName: 'RelayKite Inference',
  version: '0.8.2',
  jurisdiction: 'US',
};

const demoDocument = {
  publicationNumber: demoScope.patentNumber,
  title: 'Illustrative adaptive inference routing claim',
  date: '2025-05-12',
  claims: [{ number: '1', text: demoScope.claimText }],
  demo: true,
};

const demoRecord = {
  id: 'cyclone-demo-relaykite-spec',
  title: 'RelayKite 0.8.2 · Deployment notes',
  source: 'Synthetic fixture',
  text: 'The deployment controller detects model latency drift. When latency drifts beyond the configured threshold, the controller adjusts an inference routing table. The current build writes unsigned receipts to a mutable state store.',
  date: '2026-11-19',
  version: '0.8.2',
  demo: true,
};

function publicLink(input) {
  if (!input) return '';
  try {
    const url = new URL(input);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
  } catch {
    return '';
  }
}

function SourceLink({ url, children }) {
  const href = publicLink(url);
  return href ? <a href={href} target="_blank" rel="noreferrer">{children} ↗</a> : children;
}

function isPatent(record) {
  return Boolean(record.publicationNumber || record.kind === 'patent' || ['patents', 'uspto'].includes(String(record.source).toLowerCase()));
}

function saveMarkdown(record) {
  const findings = record.report.findings.flatMap((finding, index) => [
    `### ${index + 1}. ${limitationLabels[finding.status][0]}`,
    finding.text,
    ...(finding.evidence.length ? finding.evidence.map((entry) => [
      `- ${entry.title}${entry.url ? ` (${entry.url})` : ''}`,
      `  > ${entry.excerpt}`,
      ...entry.flags.map((flag) => `  - ${flag}`),
    ].join('\n')) : ['Evidence gap.']),
    '',
  ]);
  const evidence = record.evidence.map((entry) => [
    `- ${entry.title}`,
    entry.sourceName || entry.source,
    entry.date && `Publication or release: ${entry.date}`,
    entry.retrievedAt && `Retrieved: ${entry.retrievedAt}`,
    entry.version && `Version: ${entry.version}`,
    entry.reviewStatus === 'checked' ? 'Citation checked' : 'Citation review pending',
    entry.url,
  ].filter(Boolean).join(' · '));
  const contents = [
    `# IPStephGPT · LOLgotchaLOL · ${record.title}`,
    record.demo ? 'Illustrative demo with fictional patent and product evidence.' : '',
    `Patent publication: ${record.patentNumber}`,
    `Claim: ${record.claimNumber || 'Unspecified'}`,
    `Jurisdiction: ${record.jurisdiction}`,
    record.productVersion && `Product version: ${record.productVersion}`,
    record.patentStatus && `Reported patent status: ${record.patentStatus}`,
    record.patentUrl && `Patent source: ${record.patentUrl}`,
    record.officialUrl && `Official record: ${record.officialUrl}`,
    `Chart built: ${record.createdAt}`,
    '', record.summary, '', '## Submitted claim', record.claimText, '', '## Limitations', ...findings,
    '## Evidence inventory', ...evidence, '', '## Review steps',
    ...record.report.nextSteps.map((step) => `- ${step}`), '',
    '## Methodology', record.report.methodology, '',
    record.notes && '## Case notes', record.notes,
  ].filter((line) => line !== false && line != null).join('\n');
  const url = URL.createObjectURL(new Blob([contents], { type: 'text/markdown;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `lolgotchalol-${record.patentNumber.toLowerCase().replace(/[^a-z0-9-]+/g, '-').slice(0, 60)}.md`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function PatentRecord({ record }) {
  if (!record) return null;
  const provenance = record.demo ? 'Fictional training record' : <SourceLink url={record.url}>Google Patents</SourceLink>;
  return (
    <DescriptionList items={[
      { term: 'Publication', detail: <strong>{record.title}</strong> },
      { term: 'Source', detail: provenance },
      ...(record.assignee ? [{ term: 'Assignee', detail: record.assignee }] : []),
      ...(record.date ? [{ term: 'Published', detail: record.date }] : []),
      ...(record.priorityDate ? [{ term: 'Priority date', detail: record.priorityDate }] : []),
      ...(record.legalStatus ? [{ term: 'Reported status', detail: <Pill intent="neutral">{record.legalStatus}</Pill> }] : []),
      ...(publicLink(record.officialUrl) ? [{ term: 'Status verification', detail: <SourceLink url={record.officialUrl}>Official record</SourceLink> }] : []),
    ]} />
  );
}

function ManualEvidenceDialog({ open, onClose, onAdd }) {
  const formId = useId();
  const [fields, setFields] = useState(manualInitial);
  const [error, setError] = useState('');
  const change = (key) => (event) => {
    setFields((current) => ({ ...current, [key]: event.target.value }));
    setError('');
  };

  function save(event) {
    event.preventDefault();
    const url = publicLink(fields.url.trim());
    if (!fields.title.trim() || !fields.text.trim()) {
      setError('Enter a title and the exact evidence excerpt.');
      return;
    }
    if (fields.url.trim() && !url) {
      setError('Enter a public HTTP or HTTPS source URL.');
      return;
    }
    const timestamp = new Date().toISOString();
    onAdd({
      id: crypto.randomUUID(),
      title: fields.title.trim(),
      text: fields.text.trim(),
      description: fields.text.trim(),
      source: 'manual',
      sourceName: 'Manual excerpt',
      url,
      date: fields.date || undefined,
      retrievedAt: timestamp,
      version: fields.version.trim() || undefined,
    });
    setFields(manualInitial);
    setError('');
    onClose();
  }

  return (
    <Dialog open={open} title="Add product evidence" onClose={onClose} footer={
      <><Button onClick={onClose}>Cancel</Button><Button variant="primary" type="submit" form={formId}>Attach excerpt</Button></>
    }>
      <form id={formId} onSubmit={save} className="cyclone-fields">
        <TextField label="Evidence title" required value={fields.title} onChange={change('title')} maxLength={160}
          placeholder="Repository README or release note" />
        <TextArea label="Exact excerpt" required value={fields.text} onChange={change('text')} rows={4} maxLength={16000} />
        <TextField label="Source URL" type="url" value={fields.url} onChange={change('url')} maxLength={1000} placeholder="https://…" />
        <Grid2>
          <TextField label="Publication or release date" type="date" value={fields.date} onChange={change('date')} />
          <TextField label="Product version" value={fields.version} onChange={change('version')} maxLength={80} />
        </Grid2>
        {error && <Note intent="bad">{error}</Note>}
      </form>
    </Dialog>
  );
}

function EvidencePicker({ items, selected, onSelect, onAdd, checked, onCheck }) {
  const [filter, setFilter] = useState('');
  const [page, setPage] = useState(1);
  const filtered = items.filter((item) => [item.title, item.sourceName, item.source, item.version]
    .some((value) => String(value || '').toLowerCase().includes(filter.trim().toLowerCase())));
  const pageCount = Math.ceil(filtered.length / pageSize);
  const position = Math.min(page, Math.max(1, pageCount));
  const shown = filtered.slice((position - 1) * pageSize, position * pageSize);
  const columns = [
    {
      key: 'title', label: 'Evidence', render: (item) => <>
        <strong>{item.title}</strong>
        <div className="help">{[item.sourceName || item.source, item.version, item.date].filter(Boolean).join(' · ')}</div>
        <details className="cyclone-excerpt">
          <summary>Review source details</summary>
          <p>{String(item.text || item.description || item.excerpt || 'No excerpt captured.').slice(0, 680)}</p>
          {publicLink(item.url) && <SourceLink url={item.url}>Open source</SourceLink>}
        </details>
      </>,
    },
    {
      key: 'review', label: 'Review', render: (item) => item.demo
        ? <Pill intent="neutral">Demo</Pill>
        : <Button size="sm" variant="ghost" aria-pressed={checked.has(item.id)} onClick={() => onCheck(item.id)}>
          {checked.has(item.id) ? 'Citation checked' : 'Mark citation checked'}
        </Button>,
    },
  ];

  return (
    <Panel title="Evidence Vault">
      <div className="cyclone-fields">
        <TextField label="Filter evidence" value={filter} onChange={(event) => { setFilter(event.target.value); setPage(1); }}
          type="search" placeholder="Find a repository, source, or version" />
        <DataTable columns={columns} rows={shown} rowKey={(item) => item.id} dense
          label="Evidence available to attach" empty={items.length ? 'No evidence matches this filter.' : 'Scan public sources or add an excerpt to begin.'}
          selected={selected} onToggleRow={onSelect} />
        {pageCount > 1 && <Pagination page={position} pageCount={pageCount} onChange={setPage} caption={`${filtered.length} evidence records`} />}
        <FormFoot note={`${selected.size} attached`}><Button onClick={onAdd}>Add excerpt</Button></FormFoot>
      </div>
    </Panel>
  );
}

function ClaimChart({ chart, notes, onNotes, onSave, saved }) {
  const { report } = chart;
  const columns = [
    {
      key: 'text', label: 'Claim limitation', render: (row) => <>
        <div className="help">Limitation {row.number}</div>
        <div>{row.text}</div>
      </>,
    },
    {
      key: 'status', label: 'Triage', render: (row) => {
        const [label, intent] = limitationLabels[row.status];
        return <Pill intent={intent}>{label}</Pill>;
      },
    },
    {
      key: 'evidence', label: 'Matched excerpts', render: (row) => row.evidence.length
        ? row.evidence.map((entry, index) => (
          <details className="cyclone-excerpt" open={index === 0} key={`${entry.title}-${index}`}>
            <summary>{entry.title} · {entry.score}/100</summary>
            <blockquote>{entry.excerpt}</blockquote>
            <div className="help">{entry.flags.join(' ')}</div>
            {publicLink(entry.url) && <SourceLink url={entry.url}>Open source</SourceLink>}
          </details>
        ))
        : <span className="help">Gather evidence for this limitation.</span>,
    },
  ];
  const rows = report.findings.map((item, index) => ({ ...item, number: index + 1 }));

  return (
    <Panel title="Claim chart">
      <div className="cyclone-fields">
        <DescriptionList items={[
          { term: 'Patent & claim', detail: <SourceLink url={chart.patentUrl}>{[chart.patentNumber, chart.claimNumber && `Claim ${chart.claimNumber}`].filter(Boolean).join(' · ')}</SourceLink> },
          { term: 'Product', detail: [chart.productName, chart.productVersion].filter(Boolean).join(' · ') },
          { term: 'Jurisdiction', detail: chart.jurisdiction },
        ]} />
        <StatBand stats={[
          { label: 'Limitations reviewed', value: report.limitationCount },
          { label: 'Textual support', value: report.matchedCount },
          { label: 'Partial', value: report.partialCount },
          { label: 'Evidence gaps', value: report.gapCount },
        ]} />
        {chart.demo && <Note intent="info" title="Demo evidence">This chart uses fictional patent or product material.</Note>}
        {report.omittedCount > 0 && <Note intent="warn">{report.omittedCount} limitations need a separate chart.</Note>}
        <DataTable label="Claim limitation chart" columns={columns} rows={rows} rowKey={(row) => String(row.number)} />
        <details className="cyclone-excerpt">
          <summary>Methodology and next steps</summary>
          <p>{report.methodology}</p>
          <ul>{report.nextSteps.map((step) => <li key={step}>{step}</li>)}</ul>
        </details>
        <TextArea label="Case notes" value={notes} onChange={(event) => onNotes(event.target.value)} rows={2} maxLength={8000}
          placeholder="Record missing facts, contradictory excerpts, and what needs review." />
        <FormFoot note={saved ? 'Case saved to intake' : 'Textual evidence screening for analyst review'}>
          <Button onClick={() => saveMarkdown({ ...chart, notes })}>Export chart</Button>
          <Button variant="primary" onClick={onSave} disabled={saved}>{saved ? 'Case saved' : 'Create case'}</Button>
        </FormFoot>
      </div>
    </Panel>
  );
}

function scopeFromSeed(seed) {
  return {
    ...initialScope,
    patentNumber: seed?.patentNumber || '',
    productName: seed?.productName || (!seed?.patentNumber && seed?.query) || '',
  };
}

export default function Cyclone({ evidence = [], onSaveCase, onScan, onAddEvidence, seed }) {
  const [mode, setMode] = useState(seed?.productName && !seed?.patentNumber ? 'product' : 'patent');
  const [scope, setScope] = useState(() => scopeFromSeed(seed));
  const [query, setQuery] = useState(seed?.query || '');
  const [patent, setPatent] = useState(null);
  const [lookup, setLookup] = useState({ busy: false, error: '' });
  const [selected, setSelected] = useState(() => new Set(seed?.evidenceId ? [seed.evidenceId] : []));
  const [checked, setChecked] = useState(() => new Set());
  const [local, setLocal] = useState([]);
  const [manualOpen, setManualOpen] = useState(false);
  const [candidateNumber, setCandidateNumber] = useState('');
  const [chart, setChart] = useState(null);
  const [notes, setNotes] = useState('');
  const [saved, setSaved] = useState(false);
  const [chartError, setChartError] = useState('');
  const lookupController = useRef();
  const chartRegion = useRef();

  useEffect(() => () => lookupController.current?.abort(), []);

  const seedNumber = seed?.patentNumber || '';
  const seedProduct = seed?.productName || '';
  const seedQuery = seed?.query || '';
  const seedEvidenceId = seed?.evidenceId || '';
  useEffect(() => {
    if (seedNumber) {
      lookupController.current?.abort();
      setPatent((current) => current?.publicationNumber === seedNumber ? current : null);
      setLookup({ busy: false, error: '' });
    }
    setScope((current) => ({
      ...current,
      ...(seedNumber && seedNumber !== current.patentNumber
        ? { patentNumber: seedNumber, claimNumber: '', claimText: '' } : {}),
      ...(seedProduct ? { productName: seedProduct } : {}),
    }));
    if (seedQuery) setQuery(seedQuery);
    if (seedEvidenceId) setSelected((current) => new Set([...current, seedEvidenceId]));
    if (seedProduct && !seedNumber) setMode('product');
    setChart(null);
  }, [seedNumber, seedProduct, seedQuery, seedEvidenceId]);

  useEffect(() => {
    if (chart) chartRegion.current?.focus();
  }, [chart]);

  const available = useMemo(() => [...new Map([...local, ...evidence].map((item) => [item.id, item])).values()], [local, evidence]);
  const productEvidence = available.filter((item) => !isPatent(item));
  const candidates = available.filter((item) => item.publicationNumber && !item.demo);
  const selectedRecords = productEvidence.filter((item) => selected.has(item.id));
  const canAnalyze = Boolean(scope.patentNumber.trim() && scope.productName.trim() && scope.claimText.trim());
  const tabId = 'cyclone-intake';
  const linkedPatent = patent?.publicationNumber === scope.patentNumber ? patent : null;

  function change(key, value) {
    setScope((current) => ({
      ...current,
      [key]: value,
      ...(key === 'patentNumber' && value !== current.patentNumber ? { claimNumber: '', claimText: '' } : {}),
    }));
    if (key === 'patentNumber') {
      setPatent(null);
      setLookup({ busy: false, error: '' });
    }
    setChart(null);
    setChartError('');
  }

  function applyPatent(record) {
    const first = record.claims?.[0];
    setPatent(record);
    setScope((current) => ({
      ...current,
      patentNumber: record.publicationNumber,
      jurisdiction: record.jurisdiction || current.jurisdiction,
      claimNumber: first ? String(first.number) : '',
      claimText: first?.text || record.claimText || '',
    }));
    setChart(null);
  }

  async function loadPatent(publicationNumber = scope.patentNumber) {
    const number = publicationNumber.trim();
    if (!number) return;
    lookupController.current?.abort();
    const controller = new AbortController();
    lookupController.current = controller;
    setLookup({ busy: true, error: '' });
    try {
      const response = await fetch('/api/patent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ publicationNumber: number }),
        signal: controller.signal,
      });
      const data = await response.json();
      if (!response.ok || !data.publicationNumber) throw new Error(data.error || 'No readable publication was returned.');
      if (controller.signal.aborted) return;
      applyPatent(data);
      setLookup({ busy: false, error: '' });
    } catch (error) {
      if (!controller.signal.aborted) setLookup({ busy: false, error: error.message || 'Patent lookup could not complete.' });
    }
  }

  function chooseClaim(number) {
    const matched = linkedPatent?.claims?.find((item) => String(item.number) === number);
    if (!matched) return;
    setScope((current) => ({ ...current, claimNumber: number, claimText: matched.text }));
    setChart(null);
  }

  function toggle(setter, id) {
    setter((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setChart(null);
    setChartError('');
  }

  function addEvidence(item) {
    setLocal((current) => [item, ...current]);
    setSelected((current) => new Set([...current, item.id]));
    onAddEvidence?.(item);
    setChart(null);
  }

  function loadExample() {
    if (linkedPatent?.demo) {
      setScope(initialScope);
      setPatent(null);
      setLocal((current) => current.filter((item) => item.id !== demoRecord.id));
      setSelected((current) => new Set([...current].filter((id) => id !== demoRecord.id)));
      setChart(null);
      setChartError('');
      setNotes('');
      return;
    }
    setScope(demoScope);
    setPatent(demoDocument);
    setLocal((current) => current.some((item) => item.id === demoRecord.id) ? current : [demoRecord, ...current]);
    setSelected(new Set([demoRecord.id]));
    setQuery('');
    setChart(null);
    setNotes('');
    setLookup({ busy: false, error: '' });
    setChartError('');
  }

  function openScan(intent) {
    const term = query.trim() || (linkedPatent?.demo ? '' : scope.productName.trim() || scope.patentNumber.trim());
    onScan?.({
      mode,
      query: term,
      sources: searchSources[intent],
      patentNumber: linkedPatent?.demo ? '' : scope.patentNumber.trim(),
      productName: linkedPatent?.demo ? '' : scope.productName.trim(),
      activity: 'cyclone',
    });
  }

  function buildChart(event) {
    event.preventDefault();
    if (!canAnalyze) {
      setChartError('Enter a patent publication, product, and claim text.');
      return;
    }
    if (selectedRecords.length > chartEvidenceLimit) {
      setChartError(`Limit this chart to ${chartEvidenceLimit} attached records so every attachment is evaluated.`);
      return;
    }
    const productName = scope.productName.trim();
    const patentNumber = scope.patentNumber.trim();
    const report = analyzeOverlap({
      claimText: scope.claimText,
      patentNumber: [patentNumber, scope.claimNumber && `claim ${scope.claimNumber}`].filter(Boolean).join(' · '),
      productName,
      evidence: selectedRecords,
    });
    if (!report.limitationCount) {
      setChartError('Enter technical claim language before building a chart.');
      return;
    }
    const createdAt = new Date().toISOString();
    setChart({
      id: crypto.randomUUID(), title: `${patentNumber} · ${productName}`, patentNumber,
      productName, productVersion: scope.version.trim(), jurisdiction: scope.jurisdiction.trim() || 'Pending',
      claimNumber: scope.claimNumber.trim(), claimText: scope.claimText.trim(),
      patentUrl: publicLink(linkedPatent?.url), officialUrl: publicLink(linkedPatent?.officialUrl),
      patentStatus: linkedPatent?.legalStatus || '', patentPublishedAt: linkedPatent?.date || '',
      status: 'intake', summary: report.summary, report, createdAt, updatedAt: createdAt,
      evidence: selectedRecords.map((item) => ({ ...item, attachedAt: createdAt, reviewStatus: checked.has(item.id) ? 'checked' : 'pending' })),
      demo: Boolean(linkedPatent?.demo || selectedRecords.some((item) => item.demo)),
      notes: '',
    });
    setSaved(false);
    setChartError('');
  }

  const patentFields = (
    <>
      <TextField label="Patent publication" value={scope.patentNumber} onChange={(event) => change('patentNumber', event.target.value)}
        placeholder="US11027428B2" required maxLength={80} disabled={lookup.busy} />
      <div className="cyclone-actions">
        <Button onClick={() => loadPatent()} loading={lookup.busy} disabled={!scope.patentNumber.trim() || linkedPatent?.demo}>Look up patent</Button>
        <Button variant="ghost" onClick={loadExample} disabled={lookup.busy}>{linkedPatent?.demo ? 'Clear demo case' : 'Load demo case'}</Button>
      </div>
      {lookup.error && <Note intent="bad">{lookup.error} You can also paste the claim text.</Note>}
      <PatentRecord record={linkedPatent} />
      <Grid2>
        {linkedPatent?.claims?.length > 0
          ? <Select label="Claim number" value={scope.claimNumber} onChange={(event) => chooseClaim(event.target.value)}
              options={linkedPatent.claims.map(({ number }) => ({ value: String(number), label: `Claim ${number}` }))} />
          : <TextField label="Claim number" value={scope.claimNumber} onChange={(event) => change('claimNumber', event.target.value)} maxLength={24} />}
        <TextField label="Jurisdiction" value={scope.jurisdiction} onChange={(event) => change('jurisdiction', event.target.value)} maxLength={80} />
      </Grid2>
    </>
  );

  const productFields = (
    <Grid2>
      <TextField label="Product or repository" value={scope.productName} onChange={(event) => change('productName', event.target.value)}
        required maxLength={160} placeholder="Product name or owner/repo" />
      <TextField label="Product version" value={scope.version} onChange={(event) => change('version', event.target.value)}
        maxLength={80} placeholder="Release, tag, or commit" />
    </Grid2>
  );

  return (
    <>
      <PageHeader title="LOLgotchaLOL" lead="Investigate potential patent claim overlap across software products, repositories, and releases." />
      <Steps steps={['Define scope', 'Gather evidence', 'Review chart']} current={chart ? 2 : canAnalyze ? 1 : 0} />
      <Tabs tabs={intakeTabs} value={mode} onChange={setMode} idBase={tabId} />
      <TabPanel idBase={tabId} value={mode}>
        <Grid2>
          <Panel title="Investigation scope">
            <form onSubmit={buildChart} className="cyclone-fields">
              {mode === 'product' && productFields}
              {mode === 'product' && candidates.length > 0 && (
                <div className="cyclone-fields">
                  <Select label="Patent candidates from scans" value={candidateNumber} onChange={(event) => setCandidateNumber(event.target.value)}
                    options={[{ value: '', label: 'Choose a publication' }, ...[...new Map(candidates.map((item) => [item.publicationNumber, item])).values()]
                      .map((item) => ({ value: item.publicationNumber, label: `${item.publicationNumber} · ${item.title}` }))]} />
                  <Button onClick={() => loadPatent(candidateNumber)} disabled={!candidateNumber} loading={lookup.busy}>Use candidate patent</Button>
                </div>
              )}
              {patentFields}
              {mode === 'patent' && productFields}
              <TextArea label="Claim text" required value={scope.claimText} onChange={(event) => change('claimText', event.target.value)}
                rows={5} maxLength={20000} help="Use a new line or semicolon for each limitation. Include inherited limitations when applicable." />
              {chartError && <Note intent="bad">{chartError}</Note>}
              <FormFoot><Button variant="primary" type="submit" disabled={lookup.busy}>Build claim chart</Button></FormFoot>
            </form>
          </Panel>
          <div className="cyclone-fields">
            <Panel title="Search public sources">
              <div className="cyclone-fields">
                <TextField label="Public search terms" type="search" value={query} onChange={(event) => setQuery(event.target.value)}
                  placeholder={mode === 'patent' ? 'Technical feature, product, or repository' : 'Product feature or implementation mechanism'}
                  maxLength={220} help="Search GitHub, launch directories, reviews, patent publications, and papers through available connectors." />
                <div className="cyclone-actions">
                  <Button variant={mode === 'patent' ? 'primary' : 'default'} onClick={() => openScan('product')}>Find product evidence</Button>
                  <Button variant={mode === 'product' ? 'primary' : 'default'} onClick={() => openScan('patents')}>Find related patents</Button>
                </div>
              </div>
            </Panel>
            <EvidencePicker items={productEvidence} selected={new Set(selectedRecords.map((item) => item.id))}
              onSelect={(id) => toggle(setSelected, id)} onAdd={() => setManualOpen(true)}
              checked={checked} onCheck={(id) => toggle(setChecked, id)} />
          </div>
        </Grid2>
      </TabPanel>
      <section ref={chartRegion} tabIndex={-1} aria-label="Claim chart results">
        {chart ? <ClaimChart chart={chart} notes={notes} onNotes={(value) => { setNotes(value); setSaved(false); }}
          saved={saved} onSave={() => {
            onSaveCase?.({ ...chart, notes, updatedAt: new Date().toISOString() });
            setSaved(true);
          }} /> : (
          <Panel><EmptyState title="Claim chart ready to build" glyph="≡">
            Supply a claim and attach product evidence to identify support, partial matches, and evidence gaps.
          </EmptyState></Panel>
        )}
      </section>
      <ManualEvidenceDialog open={manualOpen} onClose={() => setManualOpen(false)} onAdd={addEvidence} />
    </>
  );
}
