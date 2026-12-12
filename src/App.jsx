import { useCallback, useEffect, useState } from 'react';
import { Button, Crumbs, Footer, Kbd, KineticStyles, Note, Shell, Toasts } from './kinetic-enterprise';
import Operations from './Operations.jsx';
import Cyclone from './Cyclone.jsx';
import { Cases } from './Cases.jsx';
import Counsel from './Counsel.jsx';
import Watches from './Watches.jsx';
import MobileNav from './MobileNav.jsx';
import { InstallHelp, ShareDialog, useAppInstall } from './MobileTools.jsx';
import { Discovery, Evidence, ScanDialog, Sources } from './Intelligence.jsx';
import { putRecord, requestJson, sameEvidence, useSavedState } from './workspace.js';

const pages = {
  operations: 'Operations', discovery: 'Discovery', cyclone: 'LOLgotchaLOL',
  cases: 'Cases', evidence: 'Evidence', counsel: 'Counsel', agents: 'Agents', sources: 'Sources',
};

function pageFromHash() {
  const page = window.location.hash.slice(1);
  return Object.hasOwn(pages, page) ? page : 'operations';
}

export default function App() {
  const [page, setPage] = useState(pageFromHash);
  const [sources, setSources] = useState([]);
  const [sourceError, setSourceError] = useState('');
  const [storageError, setStorageError] = useState('');
  const [agentError, setAgentError] = useState('');
  const [watchList, setWatchList] = useState(null);
  const [cases, setCases] = useSavedState('cases', [], setStorageError);
  const [evidence, setEvidence] = useSavedState('evidence', [], setStorageError);
  const [history, setHistory] = useSavedState('scans', [], setStorageError);
  const [current, setCurrent] = useState(null);
  const [scanSeed, setScanSeed] = useState(null);
  const [claimSeed, setClaimSeed] = useState(null);
  const [cycloneOpen, setCycloneOpen] = useState(page === 'cyclone');
  const [caseId, setCaseId] = useState('');
  const [counselPacket, setCounselPacket] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [online, setOnline] = useState(navigator.onLine);
  const [shareOpen, setShareOpen] = useState(false);
  const install = useAppInstall();
  const watches = watchList || [];

  useEffect(() => {
    function updateConnection() { setOnline(navigator.onLine); }
    window.addEventListener('online', updateConnection);
    window.addEventListener('offline', updateConnection);
    return () => {
      window.removeEventListener('online', updateConnection);
      window.removeEventListener('offline', updateConnection);
    };
  }, []);

  useEffect(() => {
    if (!online) return undefined;
    const controller = new AbortController();
    requestJson('/api/sources', 'GET', undefined, controller.signal)
      .then((result) => { setSources(result.sources); setSourceError(''); })
      .catch((error) => { if (!controller.signal.aborted) setSourceError(error.message); });
    return () => controller.abort();
  }, [online]);

  useEffect(() => {
    if (page === 'agents' || !online) return undefined;
    const controller = new AbortController();
    async function refresh() {
      try {
        const result = await requestJson('/api/watches', 'GET', undefined, controller.signal);
        if (!controller.signal.aborted) {
          setWatchList(result.watches);
          setAgentError('');
        }
      } catch (error) {
        if (!controller.signal.aborted) setAgentError(error.message);
      }
    }
    void refresh();
    const timer = setInterval(refresh, 15000);
    return () => { clearInterval(timer); controller.abort(); };
  }, [page, online]);

  useEffect(() => {
    function onHistory() { setPage(pageFromHash()); }
    window.addEventListener('hashchange', onHistory);
    return () => window.removeEventListener('hashchange', onHistory);
  }, []);

  useEffect(() => {
    function shortcuts(event) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        if (document.querySelector('[aria-modal="true"]') || !online || !sources.length) return;
        event.preventDefault();
        setScanSeed((existing) => existing || {});
      }
    }
    window.addEventListener('keydown', shortcuts);
    return () => window.removeEventListener('keydown', shortcuts);
  }, [online, sources.length]);

  function go(next) {
    if (next === 'cyclone') setCycloneOpen(true);
    if (next === page) return;
    window.location.hash = next;
    setPage(next);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  const syncWatches = useCallback((items) => { setWatchList(items); setAgentError(''); }, []);
  const dismissNotification = useCallback((id) => setNotifications((items) => items.filter((item) => item.id !== id)), []);

  function toast(title, body, intent) {
    const id = crypto.randomUUID();
    setNotifications((items) => [{ id, title, body, intent }, ...items].slice(0, 3));
    window.setTimeout(() => dismissNotification(id), 6000);
  }

  function openScan(seed = {}) {
    if (!online) {
      toast('You’re offline', 'Connect to the internet to run a new scan.', 'warn');
      return;
    }
    if (!sources.length) {
      toast('Sources unavailable', sourceError || 'The source catalog is still loading.', 'warn');
      return;
    }
    setScanSeed(seed);
  }

  function addEvidence(item) {
    const existing = evidence.find((previous) => sameEvidence(previous, item));
    if (existing) return existing;
    const snapshot = evidence.some((previous) => previous.id === item.id)
      ? { ...item, id: crypto.randomUUID(), sourceRecordId: item.sourceRecordId || item.id }
      : item;
    setEvidence((items) => {
      const match = items.some((previous) => sameEvidence(previous, snapshot));
      return match ? items : putRecord(items, snapshot, 300);
    });
    toast('Evidence saved', item.title);
    return snapshot;
  }

  function investigate(item, context = {}) {
    const entry = addEvidence({ ...item, capturedAt: new Date().toISOString() });
    setClaimSeed({
      query: item.title,
      patentNumber: item.publicationNumber || context.patentNumber,
      productName: context.productName || (item.kind === 'patent' ? '' : item.title),
      evidenceId: item.kind === 'patent' ? undefined : entry.id,
    });
    go('cyclone');
  }

  function openResults(scan) {
    setCurrent(scan);
    go('discovery');
  }

  function saveCase(item, notice = 'Case saved') {
    setCases((items) => putRecord(items, item, Math.max(items.length + 1, 100)));
    setCaseId(item.id);
    toast(notice, item.title);
  }

  function openCase(item) {
    setCaseId(item.id);
    go('cases');
  }

  function openWatchRun(run, watch) {
    openResults({
      id: run.scanId || run.id, query: watch.query,
      date: run.finishedAt || run.startedAt, results: run.results || [], statuses: run.sources || [],
      context: { patentNumber: watch.patentNumber, productName: watch.productName },
      overlap: run.overlap,
    });
  }

  const nav = [
    { title: 'Intelligence', items: ['operations', 'discovery', 'cyclone'].map((id) => ({ id, label: pages[id] })) },
    { title: 'Investigations', items: ['cases', 'evidence', 'counsel'].map((id) => ({ id, label: pages[id], badge: id === 'cases' && cases.length ? cases.length : undefined })) },
    { title: 'Monitoring', items: ['agents', 'sources'].map((id) => ({ id, label: pages[id], badge: id === 'agents' ? watches.filter((watch) => watch.enabled).length || undefined : undefined })) },
  ];

  const enabled = watches.filter((watch) => watch.enabled).length;

  return <>
    <KineticStyles />
    <div className="valhalla-app"><Shell brand={<>IPSteph<b>GPT</b></>} brandSub="LOLgotchaLOL" nav={nav} active={page} onNavigate={go}
      foot={<><span className={enabled && online ? 'watch-dot active' : 'watch-dot'} />{!online ? 'Offline' : agentError ? 'Scheduler unavailable' : enabled ? `${enabled} active ${enabled === 1 ? 'watch' : 'watches'}` : 'No active watches'}</>}>
      <div className="workspace-top">
        <Crumbs trail={[{ label: 'IPStephGPT', href: '#operations' }, { label: pages[page] }]} />
        <div className="workspace-utilities action-row">
          {page !== 'operations' && <Button className="desktop-scan-button" variant="ghost" size="sm" onClick={() => openScan()}>New scan <Kbd>⌘ K</Kbd></Button>}
          {!install.installed && <Button variant="ghost" size="sm" onClick={install.open}>Install app</Button>}
          <Button variant="ghost" size="sm" onClick={() => setShareOpen(true)}>Share</Button>
        </div>
      </div>
      {!online && <Note intent="warn" title="Offline">Saved cases, evidence, and scans are available. Live sources and watch controls reconnect when you’re online.</Note>}
      {storageError && <Note intent="warn" title="Storage unavailable" onDismiss={() => setStorageError('')}>{storageError}</Note>}
      {page === 'operations' && <Operations cases={cases} watches={watches} watchesLoaded={online && watchList !== null} agentError={online ? agentError : 'Live monitoring requires a connection.'} history={history}
        onScan={openScan} onWatch={() => go('agents')} onDiscover={() => go('discovery')} onCase={openCase} onEvidence={investigate} />}
      {page === 'discovery' && <Discovery current={current || history[0]} history={history} sources={sources} evidence={evidence}
        onScan={openScan} onOpen={openResults} onAdd={addEvidence} onInvestigate={investigate} />}
      {(cycloneOpen || page === 'cyclone') && <div hidden={page !== 'cyclone'}><Cyclone evidence={evidence}
        onSaveCase={(item) => { saveCase(item); go('cases'); }} onScan={openScan} onAddEvidence={addEvidence} seed={claimSeed} /></div>}
      {page === 'cases' && <Cases cases={cases} caseId={caseId} evidence={evidence} onSave={saveCase}
        onRemove={(id) => { setCases((items) => items.filter((item) => item.id !== id)); setCaseId(''); toast('Case removed'); }}
        onCounsel={(item) => { setCounselPacket(item); go('counsel'); }} />}
      {page === 'evidence' && <Evidence evidence={evidence} onAdd={addEvidence} onInvestigate={investigate}
        onRemove={(id) => { setEvidence((items) => items.filter((item) => item.id !== id)); toast('Evidence removed'); }} />}
      {page === 'counsel' && <Counsel prepared={counselPacket} onCases={() => go('cases')} />}
      {page === 'agents' && <Watches sources={sources} onOpenRun={openWatchRun} onUpdate={syncWatches} />}
      {page === 'sources' && <Sources sources={sources} history={history} watches={watches} error={sourceError} onScan={openScan} />}
      <Footer>IPStephGPT · Cases and evidence are stored in this browser</Footer>
    </Shell>
      <MobileNav page={page} onNavigate={go} onInstall={install.installed ? undefined : install.open} onShare={() => setShareOpen(true)} />
    </div>
    {install.help && <InstallHelp onClose={install.close} />}
    {shareOpen && <ShareDialog onClose={() => setShareOpen(false)} />}
    {scanSeed && <ScanDialog seed={scanSeed} sources={sources} onClose={() => setScanSeed(null)}
      onComplete={(scan) => {
        const archived = { ...scan, results: scan.results.map(({ claims, claimText, ...item }) => item) };
        setHistory((items) => putRecord(items, archived, 18));
        setScanSeed(null);
        openResults(scan);
        toast('Scan complete', scan.results.length + ' records found across selected sources.');
      }} />}
    <div className="valhalla-notifications"><Toasts items={notifications} onDismiss={dismissNotification} /></div>
  </>;
}
