import { useEffect, useRef, useState } from 'react';
import { Button, Dialog, Note, TextField } from './kinetic-enterprise';

const shareImage = '/valhalla-share.jpg?v=ip-steph-gpt';
const shareFilename = 'ip-steph-gpt-share.jpg';
const shareTitle = 'IPStephGPT';
const shareText = 'Track emerging software, investigate patent claims, and build a sourced case.';
const shareAlt = 'An adult woman in a retro apron holds a broom and reaches forward with a coral manicure. The speech bubble reads “I will find you”.';

function isAppleMobile() {
  return /iP(?:hone|ad|od)/i.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function inStandaloneMode() {
  return navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
}

export function useAppInstall() {
  const [installed, setInstalled] = useState(inStandaloneMode);
  const [help, setHelp] = useState(false);
  const deferred = useRef(null);

  useEffect(() => {
    const displayMode = window.matchMedia('(display-mode: standalone)');
    const capture = (event) => { event.preventDefault(); deferred.current = event; };
    const sync = () => setInstalled(inStandaloneMode());
    const complete = () => {
      deferred.current = null;
      setInstalled(true);
      setHelp(false);
    };
    window.addEventListener('beforeinstallprompt', capture);
    window.addEventListener('appinstalled', complete);
    displayMode.addEventListener('change', sync);
    return () => {
      window.removeEventListener('beforeinstallprompt', capture);
      window.removeEventListener('appinstalled', complete);
      displayMode.removeEventListener('change', sync);
    };
  }, []);

  async function open() {
    if (installed) return;
    const prompt = deferred.current;
    if (isAppleMobile() || !prompt) {
      setHelp(true);
      return;
    }
    deferred.current = null;
    try {
      await prompt.prompt();
      if ((await prompt.userChoice).outcome === 'accepted') setInstalled(true);
    } catch {
      setHelp(true);
    }
  }

  return { installed, help, open, close: () => setHelp(false) };
}

export function InstallHelp({ onClose }) {
  const apple = isAppleMobile();
  return <Dialog open title="Install IPStephGPT" onClose={onClose} footer={<Button variant="primary" onClick={onClose}>Done</Button>}>
    {apple ? <>
      <p>Open IPStephGPT in Safari, then add it to your Home Screen.</p>
      <ol className="install-steps">
        <li>Tap Safari’s <strong>Share</strong> button, the square with an arrow.</li>
        <li>Choose <strong>Add to Home Screen</strong>. If it isn’t listed, look under <strong>Edit Actions</strong>.</li>
        <li>Turn on <strong>Open as Web App</strong> if shown, then tap <strong>Add</strong>.</li>
      </ol>
      <p>Launch IPStephGPT from the new icon on your Home Screen.</p>
    </> : <>
      <p>Open your browser menu and choose <strong>Install app</strong> or <strong>Add to Home Screen</strong>, when available.</p>
      <p>On an iPhone or iPad, use Safari’s Share menu and choose <strong>Add to Home Screen</strong>.</p>
    </>}
  </Dialog>;
}

function appShareUrl() {
  const origin = import.meta.env.VITE_VALHALLA_PUBLIC_URL || window.location.origin;
  return new URL('/', origin).href;
}

export function ShareDialog({ onClose }) {
  const url = appShareUrl();
  const [card, setCard] = useState(null);
  const [notice, setNotice] = useState(null);
  const sharing = useRef(false);

  useEffect(() => {
    if (!navigator.share || !navigator.canShare) return undefined;
    const request = new AbortController();
    async function prepare() {
      try {
        const response = await fetch(shareImage, { signal: request.signal });
        if (!response.ok) return;
        const file = new File([await response.blob()], shareFilename, { type: 'image/jpeg' });
        if (!request.signal.aborted && navigator.canShare({ files: [file] })) setCard(file);
      } catch {
        // The download and link remain available when native file sharing is unavailable.
      }
    }
    void prepare();
    return () => request.abort();
  }, []);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setNotice({ title: 'Link copied' });
    } catch {
      setNotice({ title: 'Copy the app link from the field below.', intent: 'warn' });
    }
  }

  async function share(data) {
    if (sharing.current) return;
    sharing.current = true;
    try {
      await navigator.share(data);
    } catch (error) {
      if (error.name !== 'AbortError') setNotice({ title: 'Sharing was unavailable. Use Download card or Copy link.', intent: 'warn' });
    } finally {
      sharing.current = false;
    }
  }

  return <Dialog open title="Share IPStephGPT" onClose={onClose}>
    <div className="share-preview">
      <img src={shareImage} width={1200} height={630} alt={shareAlt} />
      <div className="action-row">
        {card && <Button variant="primary" onClick={() => share({ files: [card], title: shareTitle, text: shareText })}>Share image</Button>}
        <a className={card ? 'btn' : 'btn primary'} href={shareImage} download={shareFilename}>Download card</a>
        {typeof navigator.share === 'function' && <Button onClick={() => share({ url, title: shareTitle, text: shareText })}>Share link</Button>}
        <Button onClick={copyLink}>Copy link</Button>
      </div>
      {notice && <Note title={notice.title} intent={notice.intent} onDismiss={() => setNotice(null)} />}
      <TextField label="App link" value={url} readOnly onFocus={(event) => event.currentTarget.select()} />
    </div>
  </Dialog>;
}
