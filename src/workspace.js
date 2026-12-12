import { useEffect, useState } from 'react';

export function useSavedState(key, initial, onError) {
  const [value, setValue] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('kinetic-valhalla.' + key));
      return Array.isArray(saved) ? saved : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem('kinetic-valhalla.' + key, JSON.stringify(value));
    } catch {
      onError?.('This browser could not save workspace changes. Export important records before closing.');
    }
  }, [value, key, onError]);
  return [value, setValue];
}

export async function requestJson(path, method = 'GET', body, signal) {
  const response = await fetch(path, {
    method, signal,
    ...(body === undefined ? {} : {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) {
    throw new Error(data?.error || 'The request could not be completed.');
  }
  return data;
}

export function publicLink(value) {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
  } catch {
    return '';
  }
}

export function stamp(value) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? String(value) : date.toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
}

export function focusMobileRecord(element) {
  const compact = window.matchMedia('(max-width: 760px), (max-width: 950px) and (max-height: 520px) and (pointer: coarse)');
  if (!element?.isConnected || !compact.matches) return;
  requestAnimationFrame(() => {
    element.focus({ preventScroll: true });
    element.scrollIntoView({ block: 'start', behavior: 'auto' });
  });
}

export function sourceTitle(sources, id) {
  return sources.find((source) => source.id === id)?.name || id || 'Manual';
}

export function putRecord(items, item, limit = 100) {
  return [item, ...items.filter((other) => other.id !== item.id)].slice(0, limit);
}

export function sameEvidence(first, second) {
  const sameSource = (first.sourceRecordId || first.id) === (second.sourceRecordId || second.id)
    || Boolean(first.url && first.url === second.url);
  return sameSource && (first.text || first.description) === (second.text || second.description)
    && (first.version || '') === (second.version || '');
}

export function downloadText(filename, content) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/markdown;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
