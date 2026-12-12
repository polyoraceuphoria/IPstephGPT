import { useEffect, useId, useState } from 'react';
import {
  Button, DataTable, DescriptionList, Dialog, EmptyState, Fieldset, FormFoot, Grid2,
  Menu, Note, PageHeader, Panel, Pill, Select, TabPanel, Tabs, TextArea, TextField,
} from './kinetic-enterprise';
import { analyzeOverlap } from '../lib/analysis.mjs';
import { downloadText, publicLink as safeUrl, stamp } from './workspace.js';

const caseStatuses = [
  { value: 'intake', label: 'Intake', intent: 'neutral' },
  { value: 'evidence-review', label: 'Evidence review', intent: 'warn' },
  { value: 'counsel-review', label: 'Counsel review', intent: 'ok' },
  { value: 'closed', label: 'Closed', intent: 'neutral' },
];
const reviewOptions = [
  { value: 'unreviewed', label: 'Unreviewed', intent: 'neutral' },
  { value: 'supported', label: 'Support documented', intent: 'ok' },
  { value: 'unclear', label: 'Needs evidence', intent: 'warn' },
  { value: 'contradicted', label: 'Counterevidence documented', intent: 'bad' },
];
const chartLabels = { supported: 'Textual support', partial: 'Partial match', unmapped: 'Unmapped' };
const tabs = [
  { value: 'overview', label: 'Overview' },
  { value: 'chart', label: 'Claim chart' },
  { value: 'evidence', label: 'Evidence' },
  { value: 'timeline', label: 'Timeline' },
];
const row = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 'var(--s3)' };
const stack = { display: 'grid', gap: 'var(--s3)' };
const heading = { fontFamily: 'var(--serif)', fontWeight: 'var(--fw-medium)', fontSize: 'var(--fs-title)', overflowWrap: 'anywhere' };
const mono = { fontFamily: 'var(--mono)', fontSize: 'var(--fs-xs)', color: 'var(--dim)', overflowWrap: 'anywhere' };
const excerpt = { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' };
const sourceLink = { color: 'var(--fg)', overflowWrap: 'anywhere' };

function entries(value) {
  return Array.isArray(value) ? value : [];
}

function dateOnly(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? '' : date.toISOString().slice(0, 10);
}

function caseStatus(record) {
  return caseStatuses.find(({ value, label }) => [value, label.toLowerCase()].includes(String(record.status).toLowerCase()))
    ?? caseStatuses[record.report ? 1 : 0];
}

function reviewStatus(review) {
  return reviewOptions.find(({ value }) => value === review?.status) ?? reviewOptions[0];
}

function eventRecord(title, text = '', at = new Date().toISOString()) {
  return { id: crypto.randomUUID(), title, text, at };
}

function caseAttachments(record, vault) {
  return entries(record.evidence).map((item) => {
    if (typeof item !== 'string') return item;
    return vault.find(({ id }) => id === item) ?? { id: item, title: 'Unavailable vault record', source: 'Vault reference' };
  }).filter(Boolean);
}

function activity(record) {
  const noteEntries = typeof record.notes === 'string' && record.notes.trim()
    ? [{ id: 'original-note', title: 'Case note', text: record.notes, at: record.createdAt ?? record.date }]
    : entries(record.notes).map((note, index) => typeof note === 'string'
      ? { id: `note-${index}`, title: 'Case note', text: note, at: record.createdAt ?? record.date }
      : { ...note, id: note.id ?? `note-${index}`, title: note.title ?? 'Case note', at: note.at ?? note.date ?? note.createdAt });
  const createdAt = record.createdAt ?? record.date;
  return [
    ...entries(record.events), ...noteEntries,
    ...(!entries(record.events).some(({ title }) => title === 'Case opened') && createdAt
      ? [{ id: 'case-opened', title: 'Case opened', at: createdAt }] : []),
  ].sort((left, right) => String(right.at ?? '').localeCompare(String(left.at ?? '')));
}

function evidenceMetadata(item) {
  return [item.sourceName || item.source, dateOnly(item.date), item.version && `Version ${item.version}`].filter(Boolean).join(' · ');
}

function evidenceCapture(item) {
  return item.capturedAt || item.observedAt;
}

function sourceText(item) {
  return item.excerpt || item.description || item.text || '';
}

function findingKey(finding, index) {
  return String(finding.id ?? index);
}

function chartScope(record) {
  return record.chartScope ?? {
    patentNumber: record.patentNumber || record.patent,
    claimNumber: record.claimNumber,
    productName: record.productName || record.title,
    productVersion: record.productVersion,
    jurisdiction: record.jurisdiction || record.domain,
  };
}

function describeScope(scope) {
  return [scope.patentNumber, scope.claimNumber && `Claim ${scope.claimNumber}`, scope.productName, scope.productVersion, scope.jurisdiction].filter(Boolean).join(' · ');
}

function toReviewPacket(record, attachments) {
  const meta = [
    ['Case ID', record.id], ['Case stage', caseStatus(record).label], ['Patent publication', record.patentNumber || record.patent],
    ['Patent record', safeUrl(record.patentUrl)], ['Official record', safeUrl(record.officialUrl)],
    ['Claim number', record.claimNumber], ['Jurisdiction', record.jurisdiction || record.domain],
    ['Recorded patent status', record.patentStatus], ['Status checked', dateOnly(record.statusCheckedAt)],
    ['Claim priority date', dateOnly(record.priorityDate)], ['Publication date', dateOnly(record.patentPublishedAt)], ['Recorded owner', record.patentOwner],
    ['Product', record.productName || record.title], ['Product version', record.productVersion],
    ['Last case update', dateOnly(record.updatedAt || record.createdAt || record.date)],
  ].filter(([, value]) => value).map(([label, value]) => `- **${label}** ${value}`);
  const claims = entries(record.report?.findings).map((finding, index) => {
    const review = record.reviews?.[findingKey(finding, index)];
    const linked = attachments.find(({ id }) => id === review?.evidenceId);
    return [
      `### Limitation ${index + 1}`, finding.text, `Text mapping: ${chartLabels[finding.status] ?? 'Pending'}`,
      `Reviewer assessment: ${reviewStatus(review).label}`, review?.note,
      linked && `Reviewer source: ${linked.title}${safeUrl(linked.url) ? ` (${safeUrl(linked.url)})` : ''}`,
      ...entries(finding.evidence).map((item) => `- **${item.title || 'Source excerpt'}** ${[evidenceMetadata(item), safeUrl(item.url)].filter(Boolean).join(' · ')}\n${sourceText(item).split('\n').map((line) => `  > ${line}`).join('\n')}${entries(item.flags).length ? `\n  ${item.flags.join(' ')}` : ''}`),
    ].filter(Boolean).join('\n\n');
  });
  const sourceRecords = attachments.map((item) => [
    `### ${item.title || 'Source'}`,
    [evidenceMetadata(item), safeUrl(item.url), item.demo && 'Illustrative demo source'].filter(Boolean).join(' · '),
    evidenceCapture(item) && `Captured ${stamp(evidenceCapture(item))}`,
    item.attachedAt && `Attached ${stamp(item.attachedAt)}`,
    item.sha256 && `SHA-256 ${item.sha256}`, sourceText(item),
  ].filter(Boolean).join('\n\n'));
  return [
    `# IPStephGPT case packet · ${record.title}`, 'Case materials for counsel review.',
    (record.demo || attachments.some(({ demo }) => demo)) && 'Contains illustrative demo materials.', meta.join('\n'),
    record.summary && `## Case summary\n\n${record.summary}`,
    record.questions && `## Questions for counsel\n\n${record.questions}`,
    (record.claimText || record.claim) && `## Supplied claim text\n\n${record.claimText || record.claim}`,
    claims.length ? `## Claim chart\n\nChart scope: ${describeScope(chartScope(record)) || 'Pending'}\n\n${claims.join('\n\n')}` : '## Claim chart\n\nNo limitation chart is attached.',
    entries(record.report?.nextSteps).length > 0 && `## Research steps\n\n${record.report.nextSteps.map((text) => `- ${text}`).join('\n')}`,
    record.report?.methodology && `## Mapping methodology\n\n${record.report.methodology}`,
    sourceRecords.length && `## Attached evidence\n\n${sourceRecords.join('\n\n')}`,
    `## Case timeline\n\n${activity(record).map((item) => `- ${[item.at && stamp(item.at), item.title, item.text].filter(Boolean).join(' · ')}`).join('\n') || 'No timeline entries.'}`,
  ].filter(Boolean).join('\n\n') + '\n';
}

function downloadPacket(record, attachments) {
  const filename = record.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 90);
  downloadText(`${filename || 'ip-steph-gpt'}-case-packet.md`, toReviewPacket(record, attachments));
}

function EvidenceSource({ item }) {
  const url = safeUrl(item.url);
  return (
    <div style={stack}>
      <div style={row}>
        <strong style={{ overflowWrap: 'anywhere' }}>{item.title || 'Source'}</strong>
        {url && <a style={sourceLink} href={url} target="_blank" rel="noreferrer">Open source</a>}
      </div>
      {evidenceMetadata(item) && <span style={mono}>{evidenceMetadata(item)}</span>}
      {evidenceCapture(item) && <span style={mono}>Captured {stamp(evidenceCapture(item))}</span>}
      {item.demo && <span><Pill intent="neutral">Demo evidence</Pill></span>}
      {sourceText(item) && <blockquote style={excerpt}>{sourceText(item)}</blockquote>}
      {entries(item.flags).length > 0 && <p>{item.flags.join(' ')}</p>}
      {item.sha256 && <span style={mono}>SHA-256 {item.sha256}</span>}
    </div>
  );
}

function NewCaseDialog({ open, onClose, onCreate }) {
  const formId = useId();
  const [error, setError] = useState('');

  function submit(event) {
    event.preventDefault();
    const fields = Object.fromEntries([...new FormData(event.currentTarget)].map(([key, value]) => [key, value.trim()]));
    if (!fields.title) {
      setError('Enter a case name.');
      event.currentTarget.elements.title.focus();
      return;
    }
    onCreate(fields);
  }

  return (
    <Dialog open={open} onClose={onClose} title="Open a case" footer={<>
      <Button onClick={onClose}>Cancel</Button><Button variant="primary" type="submit" form={formId}>Create case</Button>
    </>}>
      <form id={formId} onSubmit={submit}>
        <TextField label="Case name" name="title" required maxLength={160} error={error} onChange={() => error && setError('')} />
        <TextField label="Patent publication" name="patentNumber" maxLength={120} />
        <TextField label="Product or implementation" name="productName" maxLength={160} />
        <TextField label="Jurisdiction" name="jurisdiction" maxLength={120} />
      </form>
    </Dialog>
  );
}

function CaseOverview({ record, update }) {
  const [error, setError] = useState('');
  const status = caseStatus(record);

  function submit(event) {
    event.preventDefault();
    const fields = Object.fromEntries([...new FormData(event.currentTarget)].map(([key, value]) => [key, value.trim()]));
    const invalidLink = ['patentUrl', 'officialUrl'].find((key) => fields[key] && !safeUrl(fields[key]));
    if (!fields.title || invalidLink) {
      setError(fields.title ? 'Use an HTTP or HTTPS patent record link.' : 'Enter a case name.');
      event.currentTarget.elements[fields.title ? invalidLink : 'title'].focus();
      return;
    }
    setError('');
    const next = caseStatus(fields);
    if (record.report) fields.chartScope = chartScope(record);
    update(fields, status.value !== next.value ? 'Case stage updated' : 'Case details saved', status.value !== next.value ? `${status.label} to ${next.label}` : '');
  }

  return (
    <Panel title="Case details">
      <form onSubmit={submit}>
        <Grid2>
          <div>
            <TextField label="Case name" name="title" required maxLength={160} defaultValue={record.title} />
            <Select key={status.value} label="Case stage" name="status" options={caseStatuses} defaultValue={status.value} />
            <TextField label="Product or implementation" name="productName" maxLength={160} defaultValue={record.productName || record.title} />
            <TextField label="Product version" name="productVersion" maxLength={160} defaultValue={record.productVersion} />
            <TextArea label="Case summary" name="summary" maxLength={6000} defaultValue={record.summary} />
            <TextArea label="Questions for counsel" name="questions" maxLength={6000} defaultValue={record.questions} />
          </div>
          <Fieldset legend="Patent record">
            <TextField label="Patent publication" name="patentNumber" maxLength={120} defaultValue={record.patentNumber || record.patent} />
            <TextField label="Claim number" name="claimNumber" maxLength={60} defaultValue={record.claimNumber} />
            <TextField label="Patent record link" name="patentUrl" type="url" maxLength={2000} defaultValue={record.patentUrl} />
            <TextField label="Official register link" name="officialUrl" type="url" maxLength={2000} defaultValue={record.officialUrl} />
            <TextField label="Jurisdiction" name="jurisdiction" maxLength={120} defaultValue={record.jurisdiction || record.domain} />
            <TextField label="Recorded owner" name="patentOwner" maxLength={160} defaultValue={record.patentOwner} />
            <TextField label="Recorded legal status" name="patentStatus" maxLength={120} defaultValue={record.patentStatus} />
            <TextField label="Status checked" name="statusCheckedAt" type="date" defaultValue={dateOnly(record.statusCheckedAt)} />
            <TextField label="Claim priority date" name="priorityDate" type="date" defaultValue={dateOnly(record.priorityDate)} />
            <TextField label="Patent publication date" name="patentPublishedAt" type="date" defaultValue={dateOnly(record.patentPublishedAt)} />
          </Fieldset>
        </Grid2>
        {error && <Note intent="bad" title={error} />}
        <FormFoot note="Case drafts are stored in this browser."><Button type="submit" variant="primary">Save case details</Button></FormFoot>
      </form>
    </Panel>
  );
}

function LimitationReview({ finding, index, assessment, attachments, onReview }) {
  const evidenceOptions = [{ value: '', label: 'None selected' }, ...attachments.map(({ id, title }) => ({ value: id, label: title }))];

  function submit(event) {
    event.preventDefault();
    const draft = Object.fromEntries(new FormData(event.currentTarget));
    const note = draft.note.trim();
    onReview({ status: draft.status, evidenceId: draft.evidenceId, note, at: new Date().toISOString() });
  }

  return (
    <Panel title={`Limitation ${index + 1}`}>
      <div style={stack}>
        <div style={row}>
          <Pill intent="neutral">{chartLabels[finding.status] ?? 'Mapping pending'}</Pill>
          <Pill intent={reviewStatus(assessment).intent}>{reviewStatus(assessment).label}</Pill>
        </div>
        <p style={excerpt}>{finding.text}</p>
        {entries(finding.evidence).length > 0 ? (
          <Fieldset legend="Mapped excerpts">
            <div style={stack}>{finding.evidence.map((item, itemIndex) => <EvidenceSource key={`${item.url}-${itemIndex}`} item={item} />)}</div>
          </Fieldset>
        ) : <p>No excerpts were mapped to this limitation.</p>}
        <form onSubmit={submit}>
          <Grid2>
            <div>
              <Select label="Reviewer assessment" name="status" options={reviewOptions} defaultValue={reviewStatus(assessment).value} />
              <Select label="Supporting or contrary evidence" name="evidenceId" options={evidenceOptions} defaultValue={assessment?.evidenceId ?? ''} />
            </div>
            <TextArea label="Reviewer rationale" name="note" maxLength={4000} defaultValue={assessment?.note} />
          </Grid2>
          <Button type="submit" size="sm">Save limitation review</Button>
        </form>
      </div>
    </Panel>
  );
}

function ChartTab({ record, attachments, update }) {
  const [claimText, setClaimText] = useState(record.claimText || record.claim || '');
  const [error, setError] = useState('');
  const findings = entries(record.report?.findings);

  function buildChart(event) {
    event.preventDefault();
    const report = analyzeOverlap({
      claimText: claimText.trim(), evidence: attachments,
      patentNumber: record.patentNumber || record.patent,
      productName: record.productName || record.title,
    });
    if (!report.limitationCount) {
      setError('Enter the technical language of one claim.');
      return;
    }
    update({ claimText: claimText.trim(), report, chartScope: chartScope(record) }, 'Claim chart built', `${report.limitationCount} limitations`);
  }

  return findings.length ? (
    <>
      <Panel title="Claim under review">
        <div style={stack}>
          {describeScope(chartScope(record)) && <p style={mono}>{describeScope(chartScope(record))}</p>}
          {(record.claimText || record.claim) && <p style={excerpt}>{record.claimText || record.claim}</p>}
          {record.report?.summary && <p>{record.report.summary}</p>}
          <p>Text mapping identifies excerpts to inspect. Record human review separately for each limitation.</p>
        </div>
      </Panel>
      {findings.map((finding, index) => {
        const key = findingKey(finding, index);
        return <LimitationReview key={key} finding={finding} index={index} attachments={attachments} assessment={record.reviews?.[key]}
          onReview={(review) => update({ reviews: { ...record.reviews, [key]: review } }, `Limitation ${index + 1} reviewed`, reviewStatus(review).label)} />;
      })}
    </>
  ) : (
    <Panel title="Claim chart">
      <form onSubmit={buildChart}>
        <TextArea label="Patent claim text" value={claimText} onChange={(event) => { setClaimText(event.target.value); setError(''); }}
          help="Paste one complete claim. The chart searches evidence attached to this case." error={error} maxLength={16000} required />
        <Button type="submit" variant="primary" disabled={!claimText.trim()}>Build claim chart</Button>
      </form>
    </Panel>
  );
}

function CaseEvidence({ record, vault, attachments, update }) {
  const [selected, setSelected] = useState('');
  const available = vault.filter(({ id }) => !attachments.some((item) => item.id === id));

  function attach(event) {
    event.preventDefault();
    const item = available.find(({ id }) => id === selected);
    if (!item) return;
    update({ evidence: [...entries(record.evidence), { ...item, attachedAt: new Date().toISOString() }] }, 'Evidence attached', item.title);
    setSelected('');
  }

  function detach(item) {
    const evidence = entries(record.evidence).filter((entry) => (typeof entry === 'string' ? entry : entry.id) !== item.id);
    const reviews = Object.fromEntries(Object.entries(record.reviews ?? {}).map(([key, review]) => [key, review.evidenceId === item.id ? { ...review, evidenceId: '' } : review]));
    update({ evidence, reviews }, 'Evidence detached', item.title);
  }

  return (
    <>
      <Panel title="Evidence vault">
        {available.length ? (
          <form onSubmit={attach}>
            <Select label="Evidence to attach" value={selected} onChange={(event) => setSelected(event.target.value)}
              options={[{ value: '', label: 'Select a saved source' }, ...available.map(({ id, title }) => ({ value: id, label: title }))]} />
            <Button type="submit" variant="primary" disabled={!selected}>Attach evidence</Button>
          </form>
        ) : <p>Save a new source to the Evidence Vault to attach it here.</p>}
      </Panel>
      {attachments.length ? attachments.map((item, index) => (
        <Panel title={`Source ${index + 1}`} key={item.id ?? index}>
          <div style={stack}>
            <EvidenceSource item={item} />
            {item.attachedAt && <span style={mono}>Attached {stamp(item.attachedAt)}</span>}
            {item.id && <div><Button size="sm" onClick={() => detach(item)}>Detach source</Button></div>}
          </div>
        </Panel>
      )) : <Panel title="Attached evidence"><EmptyState title="No sources attached">Attach a source from the Evidence Vault to keep a case copy.</EmptyState></Panel>}
    </>
  );
}

function CaseTimeline({ record, update }) {
  const [note, setNote] = useState('');
  const history = activity(record);

  function addNote(event) {
    event.preventDefault();
    if (!note.trim()) return;
    const previous = typeof record.notes === 'string' && record.notes.trim() ? [record.notes] : entries(record.notes);
    update({ notes: [...previous, eventRecord('Case note', note.trim())] });
    setNote('');
  }

  return (
    <>
      <Panel title="New timeline note">
        <form onSubmit={addNote}>
          <TextArea label="Case note" value={note} onChange={(event) => setNote(event.target.value)} maxLength={6000}
            help="Record a dated observation, evidence gap, or review decision." required />
          <Button type="submit" variant="primary" disabled={!note.trim()}>Add note</Button>
        </form>
      </Panel>
      <Panel title="Case activity">
        {history.length > 0 ? <DataTable dense label="Case activity timeline" rowKey={({ id }) => id} rows={history} columns={[
          { key: 'at', label: 'Recorded', render: ({ at }) => at ? stamp(at) : 'Date unknown' },
          { key: 'title', label: 'Event' },
          { key: 'text', label: 'Details', render: ({ text }) => <span style={excerpt}>{text || '—'}</span> },
        ]} /> : <EmptyState title="No activity recorded">Add a note to start the case timeline.</EmptyState>}
      </Panel>
    </>
  );
}

function CaseDetail({ record, vault, onSave, onRemove, onCounsel }) {
  const id = useId();
  const [tab, setTab] = useState('overview');
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState('');
  const status = caseStatus(record);
  const attachments = caseAttachments(record, vault);
  const actions = [
    { id: 'export', label: 'Download case packet' },
    ...(onCounsel ? [{ id: 'counsel', label: 'Prepare counsel handoff' }] : []),
    ...(onRemove ? ['separator', { id: 'delete', label: 'Delete case', danger: true }] : []),
  ];

  function update(changes, title, text) {
    const now = new Date().toISOString();
    const next = { ...record, ...changes, updatedAt: now };
    if (title) next.events = [...entries(record.events), eventRecord(title, text, now)];
    onSave(next);
    setFeedback(title ? `${title}.` : 'Case note added.');
    return next;
  }

  function action(choice) {
    if (choice === 'delete') setDeleting(true);
    if (choice === 'export') {
      downloadPacket(record, attachments);
      setFeedback('Case packet downloaded.');
    }
    if (choice === 'counsel') {
      const prepared = update({ status: 'counsel-review' }, 'Counsel packet prepared');
      onCounsel({ ...prepared, reviewPacket: toReviewPacket(prepared, attachments) });
    }
  }

  return (
    <section aria-label={`Case ${record.title}`} style={{ marginTop: 'var(--s5)' }}>
      <Panel>
        <div style={row}>
          <div style={stack}>
            <h2 style={heading}>{record.title}</h2>
            <div style={{ ...row, justifyContent: 'flex-start' }}>
              <Pill intent={status.intent}>{status.label}</Pill>
              {record.demo && <Pill intent="neutral">Demo case</Pill>}
            </div>
          </div>
          <Menu label="Case actions" items={actions} onSelect={action} align="end" />
        </div>
        <DescriptionList items={[
          { term: 'Patent', detail: record.patentNumber || record.patent || 'Pending' },
          { term: 'Jurisdiction', detail: record.jurisdiction || record.domain || 'Pending' },
          { term: 'Updated', detail: dateOnly(record.updatedAt || record.createdAt || record.date) || 'Date unknown' },
        ]} />
      </Panel>
      <p role="status" style={mono}>{feedback}</p>
      <div style={{ overflowX: 'auto' }}><Tabs idBase={id} tabs={tabs} value={tab} onChange={setTab} /></div>
      <TabPanel idBase={id} value={tab}>
        {tab === 'overview' && <CaseOverview record={record} update={update} />}
        {tab === 'chart' && <ChartTab record={record} attachments={attachments} update={update} />}
        {tab === 'evidence' && <CaseEvidence record={record} vault={vault} attachments={attachments} update={update} />}
        {tab === 'timeline' && <CaseTimeline record={record} update={update} />}
      </TabPanel>
      <Dialog open={deleting} onClose={() => setDeleting(false)} title={`Delete ${record.title}`} destructive footer={<>
        <Button onClick={() => setDeleting(false)}>Cancel</Button>
        <Button variant="danger-solid" onClick={() => { setDeleting(false); onRemove(record.id); }}>Delete case</Button>
      </>}><p>This removes the case, its timeline, and the case copies of attached sources. Evidence Vault records remain available.</p></Dialog>
    </section>
  );
}

export function Cases({ cases = [], onSave, onRemove, caseId, evidence = [], onCounsel }) {
  const [activeId, setActiveId] = useState(caseId);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('');
  const [creating, setCreating] = useState(false);
  const query = search.trim().toLowerCase();
  const sorted = [...cases].sort((left, right) => String(right.updatedAt || right.createdAt || right.date || '').localeCompare(String(left.updatedAt || left.createdAt || left.date || '')));
  const visible = sorted.filter((item) => (!filter || caseStatus(item).value === filter) && [item.title, item.patentNumber, item.patent, item.productName, item.jurisdiction, item.domain]
    .some((value) => String(value ?? '').toLowerCase().includes(query)));
  const active = sorted.find(({ id }) => id === activeId) ?? visible[0];
  useEffect(() => { if (caseId) setActiveId(caseId); }, [caseId]);

  function create(fields) {
    const now = new Date().toISOString();
    const record = { ...fields, id: crypto.randomUUID(), status: 'intake', createdAt: now, updatedAt: now,
      evidence: [], notes: [], events: [eventRecord('Case opened', '', now)] };
    onSave(record);
    setActiveId(record.id);
    setSearch('');
    setFilter('');
    setCreating(false);
  }

  return (
    <>
      <PageHeader title="Cases" lead="Build a dated record of patent claims, product evidence, and review decisions." />
      <Panel title="Case register">
        <div style={row}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <Grid2>
              <TextField label="Search cases" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Case, patent, or jurisdiction" />
              <Select label="Case stage" value={filter} onChange={(event) => setFilter(event.target.value)} options={[{ value: '', label: 'All stages' }, ...caseStatuses]} />
            </Grid2>
          </div>
          <Button variant="primary" onClick={() => setCreating(true)}>Open case</Button>
        </div>
        {visible.length > 0 ? <DataTable dense label="Case register" rowKey={({ id }) => id} rows={visible} selected={new Set(active ? [active.id] : [])} columns={[
          { key: 'title', label: 'Case', render: (record) => <Button size="sm" variant="ghost" aria-pressed={record.id === active?.id} onClick={() => setActiveId(record.id)}>{record.title}</Button> },
          { key: 'patentNumber', label: 'Patent', render: (record) => record.patentNumber || record.patent || 'Pending' },
          { key: 'jurisdiction', label: 'Jurisdiction', render: (record) => record.jurisdiction || record.domain || 'Pending' },
          { key: 'status', label: 'Stage', render: (record) => { const status = caseStatus(record); return <Pill intent={status.intent}>{status.label}</Pill>; } },
          { key: 'updatedAt', label: 'Updated', render: (record) => dateOnly(record.updatedAt || record.createdAt || record.date) || '—' },
        ]} /> : <EmptyState title={cases.length ? 'No matching cases' : 'No cases open'}>
          {cases.length ? 'Change the search or stage filter.' : 'Open a case here or bring in a completed LOLgotchaLOL claim chart.'}
        </EmptyState>}
      </Panel>
      {active && <CaseDetail key={active.id} record={active} vault={evidence} onSave={onSave} onRemove={onRemove} onCounsel={onCounsel} />}
      {creating && <NewCaseDialog open onClose={() => setCreating(false)} onCreate={create} />}
    </>
  );
}
