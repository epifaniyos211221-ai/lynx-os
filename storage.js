// Persistent localStorage storage engine for Lynx OS

import { getSeedState, DEFAULT_VAULT_DOCS, DEFAULT_PACKAGES } from './data.js';

const STORAGE_KEY = 'lynx_os_state_v1';

// Deterministic salted hash for 4-digit PIN (works offline & on HTTP/HTTPS without external libs)
export function hashPin(pin) {
  const salt = 'lynx-agency-jimma-v1::';
  const input = salt + String(pin).trim();
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
}

function hydrateDefaults(parsed) {
  const seed = getSeedState();
  return {
    version: 1,
    settings: { ...seed.settings, ...(parsed.settings || {}) },
    tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
    leads: Array.isArray(parsed.leads) ? parsed.leads : [],
    timelines: Array.isArray(parsed.timelines) ? parsed.timelines : [],
    vaultDocs:
      Array.isArray(parsed.vaultDocs) && parsed.vaultDocs.length === 6
        ? parsed.vaultDocs
        : DEFAULT_VAULT_DOCS.map((def) => {
            const match = Array.isArray(parsed.vaultDocs)
              ? parsed.vaultDocs.find((d) => d.id === def.id)
              : null;
            return match ? { ...def, ...match } : { ...def };
          }),
    packages:
      Array.isArray(parsed.packages) && parsed.packages.length === 3
        ? parsed.packages
        : structuredClone(DEFAULT_PACKAGES),
    scratchpad: typeof parsed.scratchpad === 'string' ? parsed.scratchpad : '',
    noteSnippets: Array.isArray(parsed.noteSnippets) ? parsed.noteSnippets : [],
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = getSeedState();
      saveState(seed);
      return seed;
    }
    const parsed = JSON.parse(raw);
    return hydrateDefaults(parsed);
  } catch (err) {
    console.warn('Lynx OS: Could not read localStorage, falling back to seed state.', err);
    return getSeedState();
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return { ok: true };
  } catch (err) {
    console.warn('Lynx OS: localStorage write failed.', err);
    return {
      ok: false,
      quota: err && (err.name === 'QuotaExceededError' || err.code === 22),
      error: err,
    };
  }
}

export function exportBackupJson(state) {
  const payload = JSON.stringify(
    {
      app: 'Lynx OS',
      exportedAt: new Date().toISOString(),
      data: state,
    },
    null,
    2
  );
  const blob = new Blob([payload], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dateStamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `lynx-os-backup-${dateStamp}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function parseBackupJson(text) {
  const parsed = JSON.parse(text);
  const candidate = parsed && parsed.data ? parsed.data : parsed;
  if (!candidate || typeof candidate !== 'object') {
    throw new Error('Invalid backup format.');
  }
  return hydrateDefaults(candidate);
}
