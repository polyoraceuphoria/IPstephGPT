import { useEffect, useId, useState } from 'react';
import {
  Activity, Archive, Bot, BriefcaseBusiness, Compass, Database, Download, Ellipsis, Radar, Scale, Share2,
} from 'lucide-react';
import { Button, Dialog } from './kinetic-enterprise';
import './mobile.css';

const mainDestinations = [
  { id: 'operations', label: 'Operations', Icon: Activity },
  { id: 'discovery', label: 'Discovery', Icon: Compass },
  { id: 'cyclone', label: 'LOLgotchaLOL', Icon: Radar },
  { id: 'cases', label: 'Cases', Icon: BriefcaseBusiness },
];

const moreDestinations = [
  { id: 'evidence', label: 'Evidence', Icon: Archive },
  { id: 'counsel', label: 'Counsel', Icon: Scale },
  { id: 'agents', label: 'Agents', Icon: Bot },
  { id: 'sources', label: 'Sources', Icon: Database },
];

const mobileViewport = '(max-width: 760px), (max-width: 950px) and (max-height: 520px) and (pointer: coarse)';

export default function MobileNav({ page, onNavigate, onInstall, onShare }) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const moreId = useId();

  useEffect(() => {
    if (!moreOpen) return undefined;
    const media = window.matchMedia(mobileViewport);
    function closeOnDesktop(event) {
      if (!event.matches) setMoreOpen(false);
    }
    media.addEventListener('change', closeOnDesktop);
    return () => media.removeEventListener('change', closeOnDesktop);
  }, [moreOpen]);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return undefined;
    const root = document.documentElement;
    function detectKeyboard() {
      const editing = document.activeElement?.matches('input, textarea, [contenteditable="true"]');
      const open = Boolean(editing && viewport.scale === 1 && window.innerHeight - viewport.height > 140);
      setKeyboardOpen(open);
      if (open) {
        root.dataset.valhallaKeyboard = 'open';
        root.style.setProperty('--valhalla-keyboard-height', viewport.height + 'px');
        root.style.setProperty('--valhalla-keyboard-top', viewport.offsetTop + 'px');
      } else {
        delete root.dataset.valhallaKeyboard;
        root.style.removeProperty('--valhalla-keyboard-height');
        root.style.removeProperty('--valhalla-keyboard-top');
      }
    }
    viewport.addEventListener('resize', detectKeyboard);
    viewport.addEventListener('scroll', detectKeyboard);
    document.addEventListener('focusout', detectKeyboard);
    return () => {
      viewport.removeEventListener('resize', detectKeyboard);
      viewport.removeEventListener('scroll', detectKeyboard);
      document.removeEventListener('focusout', detectKeyboard);
      delete root.dataset.valhallaKeyboard;
      root.style.removeProperty('--valhalla-keyboard-height');
      root.style.removeProperty('--valhalla-keyboard-top');
    };
  }, []);

  function navigate(destination) {
    setMoreOpen(false);
    onNavigate(destination);
    requestAnimationFrame(() => document.getElementById('k-main')?.focus({ preventScroll: true }));
  }

  function runAction(action) {
    setMoreOpen(false);
    action();
  }

  return (
    <>
      <nav className="valhalla-mobile-nav" aria-label="Mobile workspace" hidden={keyboardOpen}>
        {mainDestinations.map(({ id, label, Icon }) => (
          <button key={id} type="button" data-destination={id} aria-current={page === id ? 'page' : undefined} onClick={() => navigate(id)}>
            <Icon size={20} strokeWidth={1.8} aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
        <button type="button" aria-haspopup="dialog" aria-expanded={moreOpen}
          aria-controls={moreOpen ? moreId : undefined}
          data-active={moreDestinations.some((item) => item.id === page) ? 'true' : undefined}
          onClick={() => setMoreOpen(true)}>
          <Ellipsis size={22} strokeWidth={1.8} aria-hidden="true" />
          <span>More</span>
        </button>
      </nav>
      {moreOpen && (
        <div id={moreId} className="valhalla-mobile-overlay">
          <Dialog open title="More in IPStephGPT" onClose={() => setMoreOpen(false)}>
            <nav className="valhalla-mobile-menu" aria-label="More workspace pages">
              {moreDestinations.map(({ id, label, Icon }) => (
                <Button key={id} aria-current={page === id ? 'page' : undefined} onClick={() => navigate(id)}>
                  <Icon size={19} strokeWidth={1.8} aria-hidden="true" />
                  {label}
                </Button>
              ))}
            </nav>
            {(onInstall || onShare) && (
              <div className="valhalla-mobile-menu valhalla-mobile-actions">
                {onInstall && <Button onClick={() => runAction(onInstall)}><Download size={19} strokeWidth={1.8} aria-hidden="true" />Install IPStephGPT</Button>}
                {onShare && <Button onClick={() => runAction(onShare)}><Share2 size={19} strokeWidth={1.8} aria-hidden="true" />Share IPStephGPT</Button>}
              </div>
            )}
          </Dialog>
        </div>
      )}
    </>
  );
}
