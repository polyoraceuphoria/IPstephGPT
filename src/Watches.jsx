import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  Button,
  Checkbox,
  DataTable,
  Dialog,
  EmptyState,
  Fieldset,
  FormFoot,
  Grid2,
  Note,
  PageHeader,
  Panel,
  Pill,
  Select,
  Skeleton,
  StatBand,
  TextArea,
  TextField,
  Toggle,
} from './kinetic-enterprise';

const cadences = [
  { value: '15m', label: 'Every 15 minutes' },
  { value: '1h', label: 'Every hour' },
  { value: '6h', label: 'Every 6 hours' },
  { value: '24h', label: 'Every day' },
];

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function Time({ value, fallback = '—' }) {
  const date = new Date(value || '');
  if (!Number.isFinite(date.getTime())) return fallback;
  return <time dateTime={date.toISOString()}>{dateFormat.format(date)}</time>;
}

async function watchRequest(path = '', method = 'GET', payload) {
  const response = await fetch(`/api/watches${path}`, {
    method,
    cache: 'no-store',
    ...(payload && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || 'The watch request failed. Try again.');
  return body;
}

function WatchEditor({ watch, sources, busy, error, onClose, onSave }) {
  const form = useId();
  const [values, setValues] = useState({
    name: watch?.name || '',
    query: watch?.query || '',
    interval: watch?.interval || '6h',
    sources: watch?.sources || [],
    claimText: watch?.claimText || '',
    patentNumber: watch?.patentNumber || '',
    productName: watch?.productName || '',
  });
  const [claimEnabled, setClaimEnabled] = useState(Boolean(watch?.claimText));
  const [validation, setValidation] = useState('');

  function field(name) {
    return {
      value: values[name],
      onChange: (event) => {
        const value = event.target.value;
        setValues((current) => ({ ...current, [name]: value }));
      },
    };
  }

  function toggleSource(id, checked) {
    setValidation('');
    setValues((current) => ({
      ...current,
      sources: checked ? [...current.sources, id] : current.sources.filter((source) => source !== id),
    }));
  }

  function submit(event) {
    event.preventDefault();
    const name = values.name.trim();
    const query = values.query.trim();
    const sourceIds = values.sources.filter((id) => sources.some((source) => source.id === id && source.mode !== 'unconfigured'));

    if (!name || query.length < 2) {
      setValidation('Enter a name and a search query with at least two characters.');
      return;
    }
    if (sourceIds.length === 0) {
      setValidation('Select at least one available source.');
      return;
    }
    if (claimEnabled && !values.claimText.trim()) {
      setValidation('Enter the public claim you want to compare.');
      return;
    }

    setValidation('');
    onSave({
      name,
      query,
      sources: sourceIds,
      interval: values.interval,
      claimText: claimEnabled ? values.claimText.trim() : '',
      patentNumber: claimEnabled ? values.patentNumber.trim() : '',
      productName: claimEnabled ? values.productName.trim() : '',
    });
  }

  return (
    <Dialog open title={watch ? 'Edit watch' : 'Create watch'} onClose={onClose} footer={(
      <>
        <Button variant="ghost" disabled={busy} onClick={onClose}>Cancel</Button>
        <Button form={form} type="submit" variant="primary" loading={busy}>{watch ? 'Save changes' : 'Create watch'}</Button>
      </>
    )}>
      <form id={form} onSubmit={submit}>
        {(error || validation) && <Note intent="bad">{error || validation}</Note>}
        <TextField label="Watch name" placeholder="Battery diagnostic releases" required maxLength={120} disabled={busy} {...field('name')} />
        <TextField label="Search query" help="IPStephGPT sends this query to the sources you select." placeholder="offline battery state of health estimation"
          required minLength={2} maxLength={220} disabled={busy} {...field('query')} />
        <Select label="Run cadence" options={cadences} required disabled={busy} {...field('interval')} />
        <Fieldset legend="Search sources">
          {sources.map((source) => (
            <Checkbox key={source.id}
              label={<>{source.name}{source.mode === 'unconfigured' && <small> · Setup required</small>}{source.mode === 'optional' && <small> · Limited until configured</small>}</>}
              disabled={busy || (source.mode === 'unconfigured' && !values.sources.includes(source.id))}
              checked={values.sources.includes(source.id)}
              onChange={(event) => toggleSource(source.id, event.target.checked)} />
          ))}
        </Fieldset>
        <Fieldset legend="Claim comparison">
          <Toggle label="Compare with a public patent claim" checked={claimEnabled} disabled={busy}
            onChange={(event) => setClaimEnabled(event.target.checked)} />
          {claimEnabled && (
            <>
              <Grid2>
                <TextField label="Patent and claim number" placeholder="US… · Claim 1" maxLength={160} disabled={busy} {...field('patentNumber')} />
                <TextField label="Product or technology" maxLength={160} disabled={busy} {...field('productName')} />
              </Grid2>
              <TextArea label="Published claim text" help="Use public claim text. IPStephGPT stores it with the watch and uses it to compare retrieved evidence."
                required rows={4} maxLength={16_000} disabled={busy} {...field('claimText')} />
            </>
          )}
        </Fieldset>
      </form>
    </Dialog>
  );
}

export default function Watches({ onOpenRun, sources = [], onUpdate, revision }) {
  const [watches, setWatches] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [activity, setActivity] = useState('');
  const [editor, setEditor] = useState(null);
  const [remove, setRemove] = useState(null);
  const refreshVersion = useRef(0);
  const busy = useRef(false);
  const updateHandler = useRef(onUpdate);

  useEffect(() => { updateHandler.current = onUpdate; }, [onUpdate]);
  useEffect(() => { if (watches) updateHandler.current?.(watches); }, [watches]);

  const refresh = useCallback(async () => {
    if (busy.current) return;
    const token = ++refreshVersion.current;
    try {
      const response = await watchRequest();
      if (!Array.isArray(response.watches)) throw new Error('The scheduler returned an invalid watch list.');
      if (token !== refreshVersion.current) return;
      setWatches(response.watches);
      setLoadError('');
    } catch (error) {
      if (token === refreshVersion.current) setLoadError(error.message);
    }
  }, []);

  useEffect(() => {
    void refresh();
    return () => { refreshVersion.current += 1; };
  }, [refresh, revision]);

  const rows = watches || [];
  const enabledCount = rows.filter((watch) => watch.enabled).length;
  const runningCount = rows.filter((watch) => watch.status === 'running' || activity === `${watch.id}:run`).length;
  const attentionCount = rows.filter((watch) => ['failed', 'partial'].includes(watch.lastRun?.status)).length;

  useEffect(() => {
    if (!enabledCount && !runningCount) return;
    const poll = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, runningCount ? 4_000 : 15_000);
    return () => window.clearInterval(poll);
  }, [enabledCount, refresh, runningCount]);

  async function change(key, method, path = '', payload) {
    if (busy.current) return false;
    busy.current = true;
    refreshVersion.current += 1;
    setActivity(key);
    setActionError('');

    try {
      const response = await watchRequest(path, method, payload);
      if (method === 'DELETE') {
        setWatches((current) => current?.filter((watch) => watch.id !== key) || []);
      } else {
        const saved = response.watch;
        if (!saved?.id) throw new Error('The scheduler did not return the updated watch.');
        setWatches((current) => {
          const list = current || [];
          return list.some((watch) => watch.id === saved.id)
            ? list.map((watch) => watch.id === saved.id ? saved : watch)
            : [saved, ...list];
        });
      }
      setLoadError('');
      return true;
    } catch (error) {
      setActionError(error.message);
      return false;
    } finally {
      setActivity('');
      busy.current = false;
    }
  }

  function startEditor(watch) {
    setActionError('');
    setEditor({ watch });
  }

  function closeEditor() {
    if (activity) return;
    setEditor(null);
    setActionError('');
  }

  function closeRemoval() {
    if (activity) return;
    setRemove(null);
    setActionError('');
  }

  async function save(payload) {
    const id = editor.watch?.id;
    if (await change('save', id ? 'PATCH' : 'POST', id ? `/${encodeURIComponent(id)}` : '', payload)) setEditor(null);
  }

  async function deleteWatch() {
    if (await change(remove.id, 'DELETE', `/${encodeURIComponent(remove.id)}`)) setRemove(null);
  }

  const columns = [
    { key: 'name', label: 'Watch', render: (watch) => (
      <>
        <strong>{watch.name}</strong>
        <div>{watch.query}</div>
        <small>{watch.sources.map((id) => sources.find((source) => source.id === id)?.name || id).join(' · ')}</small>
        {watch.claimText && <div><small>Public claim comparison{watch.patentNumber && ` · ${watch.patentNumber}`}</small></div>}
      </>
    ) },
    { key: 'interval', label: 'Schedule', render: (watch) => {
      const running = watch.status === 'running' || activity === `${watch.id}:run`;
      return (
        <>
          <Pill intent={watch.enabled ? 'ok' : 'neutral'} processing={running}>{running ? 'Running' : watch.enabled ? 'Scheduled' : 'Paused'}</Pill>
          <div><small>{cadences.find((cadence) => cadence.value === watch.interval)?.label || watch.interval}</small></div>
          {watch.enabled && !running && <small><Time value={watch.nextRunAt} fallback="Awaiting schedule" /></small>}
        </>
      );
    } },
    { key: 'lastRun', label: 'Last run', render: (watch) => {
      const run = watch.lastRun;
      if (!run) return <small>Awaiting first run</small>;

      const notes = run.status === 'failed' ? ['bad', 'Failed'] : run.status === 'partial' ? ['warn', 'Partial coverage'] : ['ok', 'Completed'];
      return (
        <>
          <Pill intent={notes[0]}>{notes[1]}</Pill>
          <div><small><Time value={run.finishedAt || watch.lastRunAt} /></small></div>
          {run.error ? <div><small>{run.error}</small></div> : <div><small>{run.newCount || 0} new · {run.changedCount || 0} changed</small></div>}
          {onOpenRun && <Button size="sm" variant="ghost" aria-label={`Review last scan for ${watch.name}`} onClick={() => onOpenRun(run, watch)}>Review scan</Button>}
        </>
      );
    } },
    { key: 'id', label: 'Actions', render: (watch) => {
      const running = watch.status === 'running' || activity === `${watch.id}:run`;
      const path = `/${encodeURIComponent(watch.id)}`;
      return (
        <>
          <div>
            <Button size="sm" disabled={Boolean(activity) || running} loading={activity === `${watch.id}:run`}
              aria-label={`Run ${watch.name} now`} onClick={() => void change(`${watch.id}:run`, 'POST', `${path}/run`)}>
              Run now
            </Button>{' '}
            <Button size="sm" variant="ghost" disabled={Boolean(activity)} aria-label={`${watch.enabled ? 'Pause' : 'Resume'} ${watch.name}`}
              onClick={() => void change(watch.id, 'PATCH', path, { enabled: !watch.enabled })}>{watch.enabled ? 'Pause' : 'Resume'}</Button>
          </div>
          <div>
            <Button size="sm" variant="ghost" disabled={Boolean(activity) || running || !sources.length} aria-label={`Edit ${watch.name}`}
              onClick={() => startEditor(watch)}>Edit</Button>{' '}
            <Button size="sm" variant="ghost" disabled={Boolean(activity) || running} aria-label={`Delete ${watch.name}`}
              onClick={() => { setActionError(''); setRemove(watch); }}>Delete</Button>
          </div>
        </>
      );
    } },
  ];

  const canCreate = sources.some((source) => source.mode !== 'unconfigured');
  const createButton = <Button variant="primary" disabled={!canCreate || Boolean(activity)} onClick={() => startEditor(null)}>New watch</Button>;

  return (
    <>
      <PageHeader kicker="OPERATIONS" title="Watches" lead="Run recurring searches for new evidence in patents, repositories, product launches, and research." />
      {rows.length > 0 && <StatBand stats={[
        { label: 'Enabled watches', value: enabledCount },
        { label: 'Running now', value: runningCount },
        { label: 'Last run needs review', value: attentionCount },
      ]} />}

      <Panel title="Watch agents">
        <Note intent="info">Scheduled runs require the IPStephGPT server to be online. Each run records its source coverage and highlights new or changed evidence.</Note>
        {loadError && watches && (
          <Note intent="warn" title="Watch status may be stale">{loadError}{' '}<Button size="sm" onClick={() => void refresh()}>Refresh</Button></Note>
        )}
        {actionError && !editor && !remove && <Note intent="bad">{actionError}</Note>}
        {!watches && (loadError ? (
          <EmptyState title="Watch service unavailable" error action={<Button onClick={() => void refresh()}>Retry</Button>}>{loadError}</EmptyState>
        ) : <Skeleton label="Loading watches" />)}
        {watches && (rows.length ? (
          <>
            <FormFoot>{createButton}</FormFoot>
            <DataTable dense label="Scheduled watches" rowKey={(watch) => watch.id} columns={columns} rows={rows} />
          </>
        ) : (
          <EmptyState title="No watches yet" action={createButton}>
            {canCreate ? 'Choose a search query, sources, and a cadence to start monitoring.' : 'An available research source is needed to start a watch.'}
          </EmptyState>
        ))}
      </Panel>

      {editor && <WatchEditor watch={editor.watch} sources={sources} busy={Boolean(activity)} error={actionError} onClose={closeEditor} onSave={save} />}
      {remove && <Dialog open destructive title="Delete watch" onClose={closeRemoval} footer={(
        <>
          <Button variant="ghost" disabled={Boolean(activity)} onClick={closeRemoval}>Cancel</Button>
          <Button variant="danger-solid" loading={Boolean(activity)} onClick={() => void deleteWatch()}>Delete watch</Button>
        </>
      )}>
        {actionError && <Note intent="bad">{actionError}</Note>}
        <p>Delete <strong>{remove.name}</strong> and its watch run history?</p>
      </Dialog>}
    </>
  );
}
