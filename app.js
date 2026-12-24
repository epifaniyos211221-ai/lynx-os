// Lynx OS — Mobile-First Executive PWA Controller
import {
  AGENCY_INFO,
  LEAD_STATUSES,
  DEFAULT_PORTFOLIO_CASES,
  createClientTimeline,
  getSeedState,
  getEmptyState,
} from './data.js';
import { loadState, saveState, hashPin, exportBackupJson, parseBackupJson } from './storage.js';
import { icon, hydrateIcons } from './icons.js';

// ---------- Utilities ----------

const esc = (str = '') =>
  String(str).replace(/[&<>"']/g, (ch) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch])
  );

function safeUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (s.startsWith('data:application/pdf;base64,')) return s;
  try {
    const u = new URL(s.match(/^https?:\/\//i) ? s : `https://${s}`);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : '';
  } catch {
    return '';
  }
}

function toLocalDatetimeInputValue(iso) {
  const d = iso ? new Date(iso) : new Date(Date.now() + 3600000);
  if (Number.isNaN(d.getTime())) return toLocalDatetimeInputValue(null);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromLocalDatetimeInputValue(val) {
  if (!val) return new Date(Date.now() + 3600000).toISOString();
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

function isSameLocalDay(isoA, dateB = new Date()) {
  const a = new Date(isoA);
  return (
    a.getFullYear() === dateB.getFullYear() &&
    a.getMonth() === dateB.getMonth() &&
    a.getDate() === dateB.getDate()
  );
}

function formatClockParts(now, use24h) {
  let hours = now.getHours();
  const mins = String(now.getMinutes()).padStart(2, '0');
  const secs = String(now.getSeconds()).padStart(2, '0');
  let meridiem = '';
  if (!use24h) {
    meridiem = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
  }
  return {
    hm: `${String(hours).padStart(2, '0')}:${mins}`,
    sec: secs,
    meridiem: use24h ? '24H' : meridiem,
    date: now.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    }),
  };
}

function formatShortTime(iso, use24h) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const timeStr = d.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: !use24h,
  });
  const now = new Date();
  if (isSameLocalDay(iso, now)) return `Today · ${timeStr}`;
  const tomorrow = new Date(now.getTime() + 86400000);
  if (isSameLocalDay(iso, tomorrow)) return `Tomorrow · ${timeStr}`;
  const dayStr = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return `${dayStr} · ${timeStr}`;
}

function formatDuration(msAbs) {
  const totalSec = Math.max(0, Math.floor(msAbs / 1000));
  const days = Math.floor(totalSec / 86400);
  const hrs = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) return `${days}d ${hrs}h ${mins}m`;
  if (hrs > 0) return `${hrs}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

function getGreeting(hour) {
  if (hour < 12) return 'Good morning, Nati';
  if (hour < 17) return 'Good afternoon, Nati';
  return 'Good evening, Nati';
}

function leadBadgeClass(status) {
  switch (status) {
    case 'Won':
      return 'badge-teal';
    case 'Proposal Sent':
      return 'badge-blue';
    case 'Contacted':
      return 'badge-cyan';
    default:
      return 'badge-sky';
  }
}

function parseContactAction(contact) {
  const raw = String(contact || '').trim();
  if (!raw) return null;
  if (raw.startsWith('@') || /t\.me\//i.test(raw)) {
    const handle = raw.replace(/^https?:\/\/t\.me\//i, '').replace(/^@/, '').replace(/\/.*$/, '');
    if (handle) {
      return { type: 'telegram', href: `https://t.me/${encodeURIComponent(handle)}`, label: 'Telegram' };
    }
  }
  const digits = raw.replace(/[^\d+]/g, '');
  if (digits.replace(/\D/g, '').length >= 7) {
    return { type: 'phone', href: `tel:${digits}`, label: 'Call' };
  }
  return null;
}

function getDayNumber(startDateStr) {
  if (!startDateStr) return 1;
  const start = new Date(`${startDateStr}T00:00:00`);
  if (Number.isNaN(start.getTime())) return 1;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.floor((today - start) / 86400000) + 1;
  return Math.max(1, diffDays);
}

function getTaskStatus(task, nowMs = Date.now()) {
  if (task.done) return 'done';
  const diff = new Date(task.dueAt).getTime() - nowMs;
  if (diff < 0) return 'overdue';
  if (diff <= 60 * 60 * 1000) return 'soon';
  return 'upcoming';
}

function getNextCountdownTask(tasks, nowMs = Date.now()) {
  const open = tasks.filter((t) => !t.done && !Number.isNaN(new Date(t.dueAt).getTime()));
  if (open.length === 0) return null;
  const overdue = open
    .filter((t) => new Date(t.dueAt).getTime() < nowMs)
    .sort((a, b) => new Date(a.dueAt) - new Date(b.dueAt));
  if (overdue.length > 0) return { task: overdue[0], mode: 'overdue', overdueCount: overdue.length };
  const upcoming = open.sort((a, b) => new Date(a.dueAt) - new Date(b.dueAt));
  const diff = new Date(upcoming[0].dueAt).getTime() - nowMs;
  return { task: upcoming[0], mode: diff <= 3600000 ? 'soon' : 'upcoming', overdueCount: 0 };
}

async function copyText(text, label = 'Copied') {
  try {
    await navigator.clipboard.writeText(text);
    showToast(`${label} to clipboard`);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    showToast(`${label} to clipboard`);
  }
}

// ---------- App State ----------

let state = loadState();
let currentTab = 'home';
let timelineSubTab = 'tasks'; // 'tasks' | 'delivery'
let taskFilter = 'all'; // 'all' | 'today' | 'upcoming' | 'done'
let leadFilter = 'All';
let leadSearch = '';
let clientMode = false;
let deferredInstallPrompt = null;
let scratchSaveTimer = null;
let pinContext = null; // { mode, stage, firstPin, onSuccess, allowCancel }
let pinEntry = '';
let countdownTaskId = null;

// ---------- DOM Refs ----------

const elShell = document.getElementById('app-shell');
const elHeader = document.getElementById('app-header');
const elHeaderSub = document.getElementById('header-subtitle');
const elHeaderLockBtn = document.getElementById('btn-header-lock');
const elHeaderClientBtn = document.getElementById('btn-header-client-mode');
const elClientBar = document.getElementById('client-mode-bar');
const elExitClientBtn = document.getElementById('btn-exit-client-mode');
const elBottomNav = document.getElementById('bottom-nav');
const elModalRoot = document.getElementById('modal-root');
const elModalBackdrop = document.getElementById('modal-backdrop');
const elModalSheet = document.getElementById('modal-sheet');
const elToastRoot = document.getElementById('toast-root');
const elLockScreen = document.getElementById('lock-screen');
const elLockTitle = document.getElementById('lock-title');
const elLockSub = document.getElementById('lock-subtitle');
const elLockDots = document.getElementById('lock-dots');
const elLockFeedback = document.getElementById('lock-feedback');
const elLockKeypad = document.getElementById('lock-keypad');
const elLockCancel = document.getElementById('btn-lock-cancel');

const viewEls = {
  home: document.getElementById('view-home'),
  timeline: document.getElementById('view-timeline'),
  leads: document.getElementById('view-leads'),
  portfolio: document.getElementById('view-portfolio'),
  settings: document.getElementById('view-settings'),
};

const TAB_SUBTITLES = {
  home: 'Command Center',
  timeline: 'Timeline & Tasks',
  leads: 'Leads CRM',
  portfolio: 'Portfolio & Vault',
  settings: 'Notes & Settings',
};

function persist(silentQuotaToast = false) {
  const res = saveState(state);
  if (!res.ok && !silentQuotaToast) {
    showToast(
      res.quota
        ? 'Storage almost full — try linking PDFs by URL instead.'
        : 'Could not save to localStorage.'
    );
  }
  return res;
}

// ---------- Toast System ----------

function showToast(message, actionLabel = '', onAction = null, duration = 3600) {
  const toast = document.createElement('div');
  toast.className = 'toast';
  const span = document.createElement('span');
  span.textContent = message;
  toast.appendChild(span);
  if (actionLabel && typeof onAction === 'function') {
    const btn = document.createElement('button');
    btn.className = 'toast-action';
    btn.type = 'button';
    btn.textContent = actionLabel;
    btn.addEventListener('click', () => {
      onAction();
      toast.remove();
    });
    toast.appendChild(btn);
  }
  elToastRoot.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(8px)';
    toast.style.transition = 'opacity 0.2s ease, transform 0.2s ease';
    setTimeout(() => toast.remove(), 220);
  }, duration);
}

// ---------- Modal / Bottom Sheet ----------

function openModal(title, bodyHtml) {
  elModalSheet.innerHTML = `
    <div class="sheet-handle"></div>
    <div class="sheet-head">
      <h2 class="sheet-title">${esc(title)}</h2>
      <button type="button" class="row-icon-btn" id="modal-close-btn" aria-label="Close">
        ${icon('x')}
      </button>
    </div>
    <div class="sheet-body">${bodyHtml}</div>
  `;
  elModalRoot.classList.remove('hidden');
  document.getElementById('modal-close-btn').addEventListener('click', closeModal);
  const firstInput = elModalSheet.querySelector('input:not([type="hidden"]), textarea');
  if (firstInput) setTimeout(() => firstInput.focus(), 60);
}

function closeModal() {
  elModalRoot.classList.add('hidden');
  elModalSheet.innerHTML = '';
}

function openConfirmSheet(title, description, confirmLabel, onConfirm) {
  openModal(
    title,
    `
      <p style="font-size:0.88rem;color:var(--text-secondary);line-height:1.55;">${esc(description)}</p>
      <div class="sheet-actions">
        <button type="button" class="btn btn-secondary btn-full" id="confirm-cancel-btn">Cancel</button>
        <button type="button" class="btn btn-primary btn-full" id="confirm-ok-btn">${esc(confirmLabel)}</button>
      </div>
    `
  );
  document.getElementById('confirm-cancel-btn').addEventListener('click', closeModal);
  document.getElementById('confirm-ok-btn').addEventListener('click', () => {
    closeModal();
    onConfirm();
  });
}

// ---------- PIN Lock Screen ----------

function buildPinKeypad() {
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'CLR', '0', 'DEL'];
  elLockKeypad.innerHTML = keys
    .map((k) => {
      if (k === 'CLR') {
        return `<button type="button" class="pin-key muted" data-pin-key="CLR">Clear</button>`;
      }
      if (k === 'DEL') {
        return `<button type="button" class="pin-key muted" data-pin-key="DEL" aria-label="Delete">${icon('backspace')}</button>`;
      }
      return `<button type="button" class="pin-key" data-pin-key="${k}">${k}</button>`;
    })
    .join('');
}

function updatePinDots() {
  const dots = elLockDots.querySelectorAll('.pin-dot');
  dots.forEach((dot, idx) => dot.classList.toggle('filled', idx < pinEntry.length));
}

function shakePinDots(message) {
  elLockFeedback.textContent = message;
  elLockDots.classList.remove('shake');
  void elLockDots.offsetWidth;
  elLockDots.classList.add('shake');
  setTimeout(() => {
    pinEntry = '';
    updatePinDots();
  }, 260);
}

function openPinOverlay({ mode, title, subtitle, allowCancel = false, onSuccess = null }) {
  pinContext = { mode, stage: 'first', firstPin: '', onSuccess, allowCancel };
  pinEntry = '';
  elLockTitle.textContent = title;
  elLockSub.textContent = subtitle;
  elLockFeedback.textContent = '';
  elLockCancel.classList.toggle('hidden', !allowCancel);
  updatePinDots();
  elLockScreen.classList.remove('hidden');
}

function closePinOverlay() {
  pinContext = null;
  pinEntry = '';
  elLockFeedback.textContent = '';
  elLockScreen.classList.add('hidden');
}

function handlePinComplete() {
  if (!pinContext) return;
  const { mode, stage } = pinContext;

  if (mode === 'unlock' || mode === 'verify-disable' || mode === 'verify-change' || mode === 'exit-client') {
    if (hashPin(pinEntry) === state.settings.pinHash) {
      const cb = pinContext.onSuccess;
      closePinOverlay();
      if (typeof cb === 'function') cb();
    } else {
      shakePinDots('Incorrect PIN. Try again.');
    }
    return;
  }

  if (mode === 'set') {
    if (stage === 'first') {
      pinContext.firstPin = pinEntry;
      pinContext.stage = 'confirm';
      pinEntry = '';
      updatePinDots();
      elLockTitle.textContent = 'Confirm your PIN';
      elLockSub.textContent = 'Re-enter the same 4 digits';
      elLockFeedback.textContent = '';
    } else {
      if (pinEntry === pinContext.firstPin) {
        state.settings.pinHash = hashPin(pinEntry);
        state.settings.pinEnabled = true;
        persist();
        syncHeaderButtons();
        const cb = pinContext.onSuccess;
        closePinOverlay();
        showToast('4-digit PIN lock enabled');
        if (typeof cb === 'function') cb();
        renderSettings();
      } else {
        pinContext.stage = 'first';
        pinContext.firstPin = '';
        elLockTitle.textContent = 'Set 4-Digit PIN';
        elLockSub.textContent = 'Choose a PIN to protect Lynx OS';
        shakePinDots('PINs did not match. Start again.');
      }
    }
  }
}

elLockKeypad.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-pin-key]');
  if (!btn || !pinContext) return;
  const key = btn.dataset.pinKey;
  elLockFeedback.textContent = '';
  if (key === 'CLR') {
    pinEntry = '';
    updatePinDots();
    return;
  }
  if (key === 'DEL') {
    pinEntry = pinEntry.slice(0, -1);
    updatePinDots();
    return;
  }
  if (pinEntry.length >= 4) return;
  pinEntry += key;
  updatePinDots();
  if (pinEntry.length === 4) {
    setTimeout(handlePinComplete, 90);
  }
});

elLockCancel.addEventListener('click', () => {
  closePinOverlay();
  if (currentTab === 'settings') renderSettings();
});

// ---------- Navigation & Client Mode ----------

function syncHeaderButtons() {
  elHeaderLockBtn.classList.toggle('hidden', !state.settings.pinEnabled);
  elHeaderSub.textContent = TAB_SUBTITLES[currentTab] || 'Command Center';
}

function setTab(tab) {
  if (!viewEls[tab]) tab = 'home';
  if (clientMode && tab !== 'portfolio') return;
  currentTab = tab;
  Object.entries(viewEls).forEach(([key, el]) => {
    el.classList.toggle('active', key === tab);
  });
  elBottomNav.querySelectorAll('.nav-item').forEach((btn) => {
    const isAct = btn.dataset.tab === tab;
    btn.classList.toggle('active', isAct);
    if (isAct) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });
  syncHeaderButtons();
  renderCurrentTab();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function enterClientMode() {
  clientMode = true;
  elShell.classList.add('client-mode');
  elHeader.classList.add('hidden');
  elBottomNav.classList.add('hidden');
  elClientBar.classList.remove('hidden');
  currentTab = 'portfolio';
  Object.entries(viewEls).forEach(([key, el]) => {
    el.classList.toggle('active', key === 'portfolio');
  });
  renderPortfolio();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function exitClientModeUnlocked() {
  clientMode = false;
  elShell.classList.remove('client-mode');
  elHeader.classList.remove('hidden');
  elBottomNav.classList.remove('hidden');
  elClientBar.classList.add('hidden');
  setTab('portfolio');
}

function requestExitClientMode() {
  if (state.settings.pinEnabled && state.settings.pinHash) {
    openPinOverlay({
      mode: 'exit-client',
      title: 'Enter Founder PIN',
      subtitle: 'Unlock private Lynx OS workspace',
      allowCancel: true,
      onSuccess: exitClientModeUnlocked,
    });
  } else {
    exitClientModeUnlocked();
  }
}

function renderCurrentTab() {
  if (currentTab === 'home') renderHome();
  else if (currentTab === 'timeline') renderTimeline();
  else if (currentTab === 'leads') renderLeads();
  else if (currentTab === 'portfolio') renderPortfolio();
  else if (currentTab === 'settings') renderSettings();
}

// ---------- Live 1-Second Clock & Countdown Ticker ----------

function updateLiveClockAndCountdown() {
  const now = new Date();
  const hmEl = document.getElementById('clock-hm');
  if (!hmEl) return;
  const parts = formatClockParts(now, state.settings.clock24h);
  hmEl.textContent = parts.hm;
  document.getElementById('clock-sec').textContent = parts.sec;
  document.getElementById('clock-meridiem').textContent = parts.meridiem;
  document.getElementById('clock-date').textContent = parts.date;
  const greetEl = document.getElementById('home-greeting');
  if (greetEl) greetEl.textContent = getGreeting(now.getHours());

  // Re-evaluate countdown state
  const nextInfo = getNextCountdownTask(state.tasks, now.getTime());
  const nextId = nextInfo ? nextInfo.task.id : null;
  if (nextId !== countdownTaskId && currentTab === 'home') {
    // Re-render only if the highlighted task changed
    renderHome();
    return;
  }
  const valEl = document.getElementById('countdown-live');
  const badgeEl = document.getElementById('countdown-badge');
  const cardEl = document.getElementById('countdown-card');
  if (nextInfo && valEl && badgeEl && cardEl) {
    const diff = new Date(nextInfo.task.dueAt).getTime() - now.getTime();
    cardEl.classList.remove('card-alert-overdue', 'card-alert-soon');
    valEl.classList.remove('is-overdue', 'is-soon');
    badgeEl.classList.remove('badge-gold', 'badge-cyan', 'badge-sky');
    if (diff < 0) {
      cardEl.classList.add('card-alert-overdue');
      valEl.classList.add('is-overdue');
      badgeEl.classList.add('badge-gold');
      badgeEl.innerHTML = `${icon('alert')}<span>Overdue</span>`;
      valEl.textContent = `-${formatDuration(Math.abs(diff))}`;
    } else if (diff <= 3600000) {
      cardEl.classList.add('card-alert-soon');
      valEl.classList.add('is-soon');
      badgeEl.classList.add('badge-cyan');
      badgeEl.innerHTML = `${icon('clock')}<span>Approaching</span>`;
      valEl.textContent = `In ${formatDuration(diff)}`;
    } else {
      badgeEl.classList.add('badge-sky');
      badgeEl.innerHTML = `${icon('clock')}<span>Next Up</span>`;
      valEl.textContent = `In ${formatDuration(diff)}`;
    }
  }
}

// ---------- VIEW 1: HOME (Command Center) ----------

function renderHome() {
  const now = new Date();
  const parts = formatClockParts(now, state.settings.clock24h);
  const nextInfo = getNextCountdownTask(state.tasks, now.getTime());
  countdownTaskId = nextInfo ? nextInfo.task.id : null;

  const activeLeads = state.leads.filter((l) => l.status !== 'Won').length;
  const wonLeads = state.leads.filter((l) => l.status === 'Won').length;
  const activeClients = Math.max(wonLeads, state.timelines.length);
  const totalTasks = state.tasks.length;
  const doneTasks = state.tasks.filter((t) => t.done).length;
  const taskPct = totalTasks ? Math.round((doneTasks / totalTasks) * 100) : 0;

  // Countdown widget HTML
  let countdownHtml = '';
  if (nextInfo) {
    const { task, mode, overdueCount } = nextInfo;
    const diff = new Date(task.dueAt).getTime() - now.getTime();
    const cardCls =
      mode === 'overdue' ? 'card card-alert-overdue' : mode === 'soon' ? 'card card-alert-soon' : 'card';
    const badgeCls = mode === 'overdue' ? 'badge-gold' : mode === 'soon' ? 'badge-cyan' : 'badge-sky';
    const badgeTxt = mode === 'overdue' ? 'Overdue' : mode === 'soon' ? 'Approaching' : 'Next Up';
    const badgeIco = mode === 'overdue' ? 'alert' : 'clock';
    const valCls = mode === 'overdue' ? 'is-overdue' : mode === 'soon' ? 'is-soon' : '';
    const valTxt = mode === 'overdue' ? `-${formatDuration(Math.abs(diff))}` : `In ${formatDuration(diff)}`;
    countdownHtml = `
      <div id="countdown-card" class="${cardCls}">
        <div class="countdown-top">
          <span class="eyebrow">Next Schedule · Countdown</span>
          <span id="countdown-badge" class="badge ${badgeCls}">${icon(badgeIco)}<span>${badgeTxt}</span></span>
        </div>
        <div class="countdown-task-title">${esc(task.title)}</div>
        <div class="countdown-meta">
          <span>${icon('calendar')}${esc(formatShortTime(task.dueAt, state.settings.clock24h))}</span>
          ${task.tag ? `<span class="badge badge-slate">${esc(task.tag)}</span>` : ''}
          ${overdueCount > 1 ? `<span class="badge badge-gold">${overdueCount} overdue</span>` : ''}
        </div>
        <div class="countdown-timer-bar">
          <div id="countdown-live" class="countdown-value ${valCls}">${valTxt}</div>
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn btn-sm btn-primary" data-action="complete-countdown" data-id="${esc(task.id)}">
              ${icon('check')}<span>Done</span>
            </button>
          </div>
        </div>
      </div>
    `;
  } else {
    countdownHtml = `
      <div id="countdown-card" class="card">
        <div class="countdown-top">
          <span class="eyebrow">Next Schedule · Countdown</span>
          <span class="badge badge-teal">${icon('check')}<span>All Clear</span></span>
        </div>
        <div class="countdown-task-title">No pending deadlines on the board</div>
        <p class="page-sub" style="margin-top:6px;">Schedule your next shoot, proposal, or client check-in.</p>
        <div style="margin-top:14px;">
          <button type="button" class="btn btn-sm btn-secondary" data-action="open-add-task">
            ${icon('plus')}<span>Schedule Task</span>
          </button>
        </div>
      </div>
    `;
  }

  // Top 3 preview tasks
  const previewTasks = [...state.tasks]
    .sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1;
      return new Date(a.dueAt) - new Date(b.dueAt);
    })
    .slice(0, 3);

  const previewHtml =
    previewTasks.length > 0
      ? previewTasks
          .map((t) => {
            const st = getTaskStatus(t, now.getTime());
            const badge =
              st === 'overdue'
                ? `<span class="badge badge-gold">Overdue</span>`
                : st === 'soon'
                  ? `<span class="badge badge-cyan">Soon</span>`
                  : '';
            return `
              <div class="task-row-inline ${t.done ? 'done' : ''}">
                <button type="button" class="check-btn ${t.done ? 'checked' : ''}" data-action="toggle-task" data-id="${esc(t.id)}" aria-label="Toggle task">
                  ${t.done ? icon('check') : ''}
                </button>
                <div class="task-body">
                  <div class="task-title">${esc(t.title)}</div>
                  <div class="task-meta">
                    <span class="task-time">${icon('clock')}${esc(formatShortTime(t.dueAt, state.settings.clock24h))}</span>
                    ${badge}
                  </div>
                </div>
              </div>
            `;
          })
          .join('')
      : `<p class="page-sub">Your schedule is empty. Tap "+ Task" to add your first deliverable.</p>`;

  viewEls.home.innerHTML = `
    <div class="card-hero">
      <div class="greeting-row">
        <span id="home-greeting" class="greeting-text">${esc(getGreeting(now.getHours()))}</span>
        <span class="location-chip">${icon('mapPin')}<span>Jimma, ET</span></span>
      </div>
      <div class="clock-display">
        <span id="clock-hm" class="clock-hm">${parts.hm}</span>
        <div class="clock-sec-wrap">
          <span id="clock-sec" class="clock-sec">${parts.sec}</span>
          <span id="clock-meridiem" class="clock-meridiem">${parts.meridiem}</span>
        </div>
      </div>
      <div id="clock-date" class="clock-date">${esc(parts.date)}</div>
    </div>

    ${countdownHtml}

    <div class="stats-grid">
      <button type="button" class="stat-card" data-jump="leads">
        <span class="stat-value sky">${activeLeads}</span>
        <span class="stat-label">Active Leads</span>
        <span class="stat-sub">${state.leads.length} total</span>
      </button>
      <button type="button" class="stat-card" data-jump="delivery">
        <span class="stat-value cyan">${activeClients}</span>
        <span class="stat-label">Active Clients</span>
        <span class="stat-sub">${state.timelines.length} tracking</span>
      </button>
      <button type="button" class="stat-card" data-jump="timeline">
        <span class="stat-value teal">${doneTasks}/${totalTasks}</span>
        <span class="stat-label">Tasks Done</span>
        <div class="progress-track slim" style="margin-top:4px;">
          <div class="progress-fill teal" style="width:${taskPct}%"></div>
        </div>
      </button>
    </div>

    <div class="quick-actions">
      <button type="button" class="quick-action-btn" data-action="open-add-task">
        ${icon('plus')}<span>Add Task</span>
      </button>
      <button type="button" class="quick-action-btn" data-action="open-add-lead">
        ${icon('users')}<span>New Lead</span>
      </button>
      <button type="button" class="quick-action-btn" data-action="enter-client-mode">
        ${icon('presentation')}<span>Client View</span>
      </button>
    </div>

    <div class="card">
      <div class="section-header" style="margin-bottom:8px;">
        <h2 class="section-title">Focus Queue</h2>
        <button type="button" class="btn-ghost" data-jump="timeline">View all</button>
      </div>
      ${previewHtml}
    </div>
  `;
}

// ---------- VIEW 2: TIMELINE & TASKS ----------

function renderTimeline() {
  let contentHtml = '';

  if (timelineSubTab === 'tasks') {
    const now = new Date();
    const sorted = [...state.tasks].sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1;
      return new Date(a.dueAt) - new Date(b.dueAt);
    });

    const filtered = sorted.filter((t) => {
      if (taskFilter === 'today') return isSameLocalDay(t.dueAt, now);
      if (taskFilter === 'upcoming') return !t.done;
      if (taskFilter === 'done') return t.done;
      return true;
    });

    const counts = {
      all: state.tasks.length,
      today: state.tasks.filter((t) => isSameLocalDay(t.dueAt, now)).length,
      upcoming: state.tasks.filter((t) => !t.done).length,
      done: state.tasks.filter((t) => t.done).length,
    };

    const listHtml =
      filtered.length > 0
        ? `<div class="task-list">${filtered
            .map((t) => {
              const st = getTaskStatus(t, now.getTime());
              const statusBadge =
                st === 'overdue'
                  ? `<span class="badge badge-gold">Overdue</span>`
                  : st === 'soon'
                    ? `<span class="badge badge-cyan">Due Soon</span>`
                    : t.priority === 'Deadline'
                      ? `<span class="badge badge-sky">Deadline</span>`
                      : t.priority === 'Priority'
                        ? `<span class="badge badge-blue">Priority</span>`
                        : '';
              return `
                <div class="task-row ${t.done ? 'done' : ''} ${st === 'overdue' ? 'overdue' : ''}">
                  <button type="button" class="check-btn ${t.done ? 'checked' : ''}" data-action="toggle-task" data-id="${esc(t.id)}" aria-label="Toggle task complete">
                    ${t.done ? icon('check') : ''}
                  </button>
                  <div class="task-body">
                    <div class="task-title">${esc(t.title)}</div>
                    <div class="task-meta">
                      <span class="task-time">${icon('clock')}${esc(formatShortTime(t.dueAt, state.settings.clock24h))}</span>
                      ${t.tag ? `<span class="badge badge-slate">${esc(t.tag)}</span>` : ''}
                      ${statusBadge}
                    </div>
                  </div>
                  <div class="task-actions">
                    <button type="button" class="row-icon-btn" data-action="edit-task" data-id="${esc(t.id)}" aria-label="Edit task">${icon('edit')}</button>
                    <button type="button" class="row-icon-btn" data-action="delete-task" data-id="${esc(t.id)}" aria-label="Delete task">${icon('trash')}</button>
                  </div>
                </div>
              `;
            })
            .join('')}</div>`
        : `
          <div class="empty-state">
            ${icon('calendar')}
            <h3>No tasks in this view</h3>
            <p>Keep your shoots, proposals, and client reviews on track.</p>
            <button type="button" class="btn btn-primary btn-sm" data-action="open-add-task">${icon('plus')}<span>Add Task</span></button>
          </div>
        `;

    contentHtml = `
      <div class="chips-scroll">
        ${[
          ['all', 'All'],
          ['today', 'Today'],
          ['upcoming', 'Open'],
          ['done', 'Completed'],
        ]
          .map(
            ([key, label]) => `
              <button type="button" class="chip ${taskFilter === key ? 'active' : ''}" data-task-filter="${key}">
                <span>${label}</span>
                <span class="chip-count">${counts[key]}</span>
              </button>
            `
          )
          .join('')}
      </div>
      ${listHtml}
    `;
  } else {
    // 30-Day Client Delivery Tracker
    const activeId = state.settings.activeTimelineId;
    const current = state.timelines.find((t) => t.id === activeId) || state.timelines[0] || null;
    if (current && state.settings.activeTimelineId !== current.id) {
      state.settings.activeTimelineId = current.id;
      persist(true);
    }

    const switcherHtml = `
      <div class="client-switcher">
        ${state.timelines
          .map(
            (tl) => `
              <button type="button" class="chip ${current && tl.id === current.id ? 'active' : ''}" data-select-timeline="${esc(tl.id)}">
                ${esc(tl.clientName)}
              </button>
            `
          )
          .join('')}
        <button type="button" class="chip" data-action="open-add-timeline">
          ${icon('plus')}<span>Client</span>
        </button>
      </div>
    `;

    if (!current) {
      contentHtml = `
        ${switcherHtml}
        <div class="empty-state">
          ${icon('layers')}
          <h3>No 30-day trackers yet</h3>
          <p>Launch a structured Onboarding → Strategy → Deliver → Report timeline for each signed client.</p>
          <button type="button" class="btn btn-primary btn-sm" data-action="open-add-timeline">${icon('plus')}<span>New Client Tracker</span></button>
        </div>
      `;
    } else {
      const allMilestones = current.phases.flatMap((p) => p.milestones);
      const completedCount = allMilestones.filter((m) => m.done).length;
      const overallPct = allMilestones.length ? Math.round((completedCount / allMilestones.length) * 100) : 0;
      const dayNum = getDayNumber(current.startDate);
      const dayBadgeTxt = dayNum <= 30 ? `Day ${dayNum} of 30` : `Day ${dayNum} · Wrap-up`;

      contentHtml = `
        ${switcherHtml}
        <div class="card">
          <div class="section-header" style="margin-bottom:6px;">
            <div style="min-width:0;">
              <div class="eyebrow">30-Day Delivery Sprint</div>
              <h2 class="section-title" style="font-size:1.08rem;margin-top:2px;">${esc(current.clientName)}</h2>
            </div>
            <div style="display:flex;align-items:center;gap:4px;">
              <button type="button" class="row-icon-btn" data-action="edit-timeline" data-id="${esc(current.id)}" aria-label="Edit client tracker">${icon('edit')}</button>
              <button type="button" class="row-icon-btn" data-action="delete-timeline" data-id="${esc(current.id)}" aria-label="Delete client tracker">${icon('trash')}</button>
            </div>
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;">
            <span class="badge badge-sky">${esc(dayBadgeTxt)}</span>
            <span class="tabular" style="font-size:0.86rem;font-weight:700;color:var(--cyan-bright);">${overallPct}% Complete</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill ${overallPct === 100 ? 'teal' : ''}" style="width:${overallPct}%"></div>
          </div>
          <div style="display:flex;justify-content:space-between;margin-top:8px;font-size:0.72rem;color:var(--text-muted);">
            <span>Started ${esc(current.startDate)}</span>
            <span>${completedCount} / ${allMilestones.length} milestones</span>
          </div>
        </div>

        ${current.phases
          .map((phase) => {
            const pDone = phase.milestones.filter((m) => m.done).length;
            const pPct = phase.milestones.length ? Math.round((pDone / phase.milestones.length) * 100) : 0;
            return `
              <div class="phase-card">
                <div class="phase-head">
                  <div>
                    <span class="badge ${pPct === 100 ? 'badge-teal' : 'badge-cyan'}" style="margin-bottom:6px;">${esc(phase.label)}</span>
                    <div class="phase-title">${esc(phase.title)}</div>
                    <div class="phase-sub">${esc(phase.subtitle)}</div>
                  </div>
                  <div class="phase-pct">${pPct}%</div>
                </div>
                <div class="progress-track slim">
                  <div class="progress-fill ${pPct === 100 ? 'teal' : ''}" style="width:${pPct}%"></div>
                </div>
                <div class="milestone-list">
                  ${phase.milestones
                    .map(
                      (m) => `
                        <button type="button" class="milestone-item ${m.done ? 'done' : ''}" data-action="toggle-milestone" data-tl="${esc(current.id)}" data-phase="${esc(phase.key)}" data-ms="${esc(m.id)}">
                          <span class="check-btn ${m.done ? 'checked' : ''}" style="width:20px;height:20px;border-radius:7px;margin-top:0;">
                            ${m.done ? icon('check') : ''}
                          </span>
                          <span>${esc(m.text)}</span>
                        </button>
                      `
                    )
                    .join('')}
                </div>
              </div>
            `;
          })
          .join('')}
      `;
    }
  }

  viewEls.timeline.innerHTML = `
    <div class="page-title-row">
      <div>
        <h1 class="page-title">Timeline & Tasks</h1>
        <p class="page-sub">Daily schedule & 30-day client delivery</p>
      </div>
      <button type="button" class="btn btn-primary btn-sm" data-action="${timelineSubTab === 'tasks' ? 'open-add-task' : 'open-add-timeline'}">
        ${icon('plus')}<span>${timelineSubTab === 'tasks' ? 'Task' : 'Client'}</span>
      </button>
    </div>

    <div class="segmented">
      <button type="button" class="seg-btn ${timelineSubTab === 'tasks' ? 'active' : ''}" data-subtab="tasks">
        ${icon('clock')}<span>Daily Tasks</span>
      </button>
      <button type="button" class="seg-btn ${timelineSubTab === 'delivery' ? 'active' : ''}" data-subtab="delivery">
        ${icon('layers')}<span>30-Day Delivery</span>
      </button>
    </div>

    ${contentHtml}
  `;
}

// ---------- VIEW 3: LEADS (CRM) ----------

function renderLeads() {
  const counts = {
    All: state.leads.length,
    'New Lead': 0,
    Contacted: 0,
    'Proposal Sent': 0,
    Won: 0,
  };
  state.leads.forEach((l) => {
    if (counts[l.status] !== undefined) counts[l.status] += 1;
  });

  const q = leadSearch.trim().toLowerCase();
  const filtered = state.leads
    .filter((l) => (leadFilter === 'All' ? true : l.status === leadFilter))
    .filter((l) => {
      if (!q) return true;
      return (
        l.name.toLowerCase().includes(q) ||
        l.businessType.toLowerCase().includes(q) ||
        l.contact.toLowerCase().includes(q) ||
        (l.note || '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

  const listHtml =
    filtered.length > 0
      ? filtered
          .map((l) => {
            const action = parseContactAction(l.contact);
            return `
              <div class="lead-card">
                <div class="lead-top">
                  <div style="min-width:0;">
                    <div class="lead-name">${esc(l.name)}</div>
                    <div class="lead-biz">${esc(l.businessType)}${l.packageTier ? ` · ${esc(l.packageTier)} tier` : ''}</div>
                  </div>
                  <span class="badge ${leadBadgeClass(l.status)}">${esc(l.status)}</span>
                </div>
                <div class="lead-contact">
                  <span>${icon(action?.type === 'telegram' ? 'send' : 'phone')}</span>
                  <span class="tabular">${esc(l.contact)}</span>
                </div>
                ${l.note ? `<div class="lead-note">${esc(l.note)}</div>` : ''}
                <div class="lead-footer">
                  <div class="lead-contact-btns">
                    ${
                      action
                        ? `<a class="btn btn-secondary btn-sm" href="${esc(action.href)}" ${action.type === 'telegram' ? 'target="_blank" rel="noopener noreferrer"' : ''}>
                            ${icon(action.type === 'telegram' ? 'send' : 'phone')}<span>${action.label}</span>
                          </a>`
                        : ''
                    }
                    <select class="status-select" data-lead-status-id="${esc(l.id)}" aria-label="Change lead status">
                      ${LEAD_STATUSES.map(
                        (st) => `<option value="${st}" ${l.status === st ? 'selected' : ''}>${st}</option>`
                      ).join('')}
                    </select>
                  </div>
                  <div style="display:flex;align-items:center;gap:2px;">
                    <button type="button" class="row-icon-btn" data-action="edit-lead" data-id="${esc(l.id)}" aria-label="Edit lead">${icon('edit')}</button>
                    <button type="button" class="row-icon-btn" data-action="delete-lead" data-id="${esc(l.id)}" aria-label="Delete lead">${icon('trash')}</button>
                  </div>
                </div>
              </div>
            `;
          })
          .join('')
      : `
        <div class="empty-state">
          ${icon('users')}
          <h3>No matching leads</h3>
          <p>Capture every prospect from Jimma cafés, clinics, boutiques, and Telegram referrals.</p>
          <button type="button" class="btn btn-primary btn-sm" data-action="open-add-lead">${icon('plus')}<span>Add Lead</span></button>
        </div>
      `;

  viewEls.leads.innerHTML = `
    <div class="page-title-row">
      <div>
        <h1 class="page-title">Leads CRM</h1>
        <p class="page-sub">Track prospects from first DM to Won</p>
      </div>
      <button type="button" class="btn btn-primary btn-sm" data-action="open-add-lead">
        ${icon('plus')}<span>Lead</span>
      </button>
    </div>

    <div class="pipeline-bar">
      ${LEAD_STATUSES.map(
        (st) => `
          <button type="button" class="pipeline-stat ${leadFilter === st ? 'active' : ''}" data-lead-filter="${st}">
            <span class="pipeline-num">${counts[st]}</span>
            <span class="pipeline-lbl">${st === 'Proposal Sent' ? 'Proposal' : st === 'New Lead' ? 'New' : st}</span>
          </button>
        `
      ).join('')}
    </div>

    <div class="search-wrap">
      ${icon('search')}
      <input id="lead-search-input" class="search-input" type="search" placeholder="Search client, business, or @handle…" value="${esc(leadSearch)}" />
    </div>

    <div class="chips-scroll">
      ${['All', ...LEAD_STATUSES]
        .map(
          (st) => `
            <button type="button" class="chip ${leadFilter === st ? 'active' : ''}" data-lead-filter="${st}">
              <span>${st}</span>
              <span class="chip-count">${counts[st]}</span>
            </button>
          `
        )
        .join('')}
    </div>

    ${listHtml}
  `;

  const searchInput = document.getElementById('lead-search-input');
  searchInput.addEventListener('input', (e) => {
    leadSearch = e.target.value;
    const caret = e.target.selectionStart;
    renderLeads();
    const next = document.getElementById('lead-search-input');
    if (next) {
      next.focus();
      next.setSelectionRange(caret, caret);
    }
  });
}

// ---------- VIEW 4: PORTFOLIO & VAULT ----------

function renderPortfolio() {
  const clientToggleHtml = clientMode
    ? ''
    : `
      <div class="client-toggle-card">
        <div>
          <h3>Client View / Portfolio Mode</h3>
          <p>Hide tasks, leads & vault while pitching</p>
        </div>
        <button type="button" class="btn btn-primary btn-sm" data-action="enter-client-mode">
          ${icon('presentation')}<span>Present</span>
        </button>
      </div>
    `;

  const casesHtml = DEFAULT_PORTFOLIO_CASES.map(
    (c) => `
      <article class="case-card">
        <div class="case-media">
          <img src="${esc(c.image)}" alt="${esc(c.title)}" loading="lazy" />
          <span class="case-tag">${esc(c.tag)}</span>
        </div>
        <div class="case-body">
          <h3 class="case-title">${esc(c.title)}</h3>
          <p class="case-desc">${esc(c.description)}</p>
          <div class="case-result">
            <strong>${esc(c.result)}</strong>
            <span style="color:var(--text-dim);">${esc(c.period)}</span>
          </div>
        </div>
      </article>
    `
  ).join('');

  const packagesHtml = state.packages
    .map(
      (pkg) => `
        <div class="package-card ${pkg.featured ? 'featured' : ''}">
          <div class="package-head">
            <div>
              <div class="package-name">${esc(pkg.name)}</div>
              <div class="package-tagline">${esc(pkg.tagline)}</div>
            </div>
            ${pkg.featured ? `<span class="badge badge-sky">Popular</span>` : ''}
          </div>
          <div class="package-price">${esc(pkg.price || 'Custom Quote')}</div>
          <ul class="package-features">
            ${pkg.features.map((f) => `<li>${icon('check')}<span>${esc(f)}</span></li>`).join('')}
          </ul>
          <a class="btn ${pkg.featured ? 'btn-primary' : 'btn-secondary'} btn-full btn-sm" href="mailto:${encodeURIComponent(AGENCY_INFO.email)}?subject=${encodeURIComponent(`Lynx Agency — ${pkg.name} Package Inquiry`)}" style="margin-top:auto;">
            ${icon('mail')}<span>Inquire about ${esc(pkg.name)}</span>
          </a>
        </div>
      `
    )
    .join('');

  const vaultHtml = clientMode
    ? ''
    : `
      <div class="section-header" style="margin-top:6px;margin-bottom:0;">
        <div>
          <h2 class="page-title" style="font-size:1.18rem;">Document Vault</h2>
          <p class="page-sub">Link or attach your 6 core agency PDFs</p>
        </div>
        <span class="badge badge-cyan">${state.vaultDocs.filter((d) => d.url || d.dataUrl).length}/6 linked</span>
      </div>
      <div class="vault-grid">
        ${state.vaultDocs
          .map((doc) => {
            const hasFile = Boolean(doc.dataUrl || doc.url);
            const metaText = doc.fileName
              ? `Saved PDF: ${doc.fileName}`
              : doc.url
                ? doc.url.replace(/^https?:\/\//i, '').slice(0, 42)
                : doc.subtitle;
            return `
              <div class="vault-card">
                <div class="vault-ico ${hasFile ? '' : 'empty'}">${icon('filePdf')}</div>
                <div class="vault-body">
                  <div class="vault-title">${esc(doc.title)}</div>
                  <div class="vault-desc">${esc(metaText)}</div>
                </div>
                <div class="vault-actions">
                  ${
                    hasFile
                      ? `<button type="button" class="btn btn-secondary btn-sm" data-action="open-doc" data-id="${esc(doc.id)}" aria-label="Open ${esc(doc.title)}">
                          ${icon('external')}<span>Open</span>
                        </button>`
                      : ''
                  }
                  <button type="button" class="row-icon-btn" data-action="edit-doc" data-id="${esc(doc.id)}" aria-label="Manage ${esc(doc.title)}">
                    ${icon(hasFile ? 'edit' : 'link')}
                  </button>
                </div>
              </div>
            `;
          })
          .join('')}
      </div>
    `;

  const phoneHref = `tel:${AGENCY_INFO.phone.replace(/\s+/g, '')}`;

  viewEls.portfolio.innerHTML = `
    ${clientToggleHtml}

    <section class="portfolio-hero">
      <div class="portfolio-hero-top">
        <img src="icons/lynx-mark.png" alt="Lynx Agency" class="portfolio-hero-logo" />
        <div>
          <span class="eyebrow">${esc(AGENCY_INFO.city)}</span>
          <h1>${esc(AGENCY_INFO.name)}</h1>
        </div>
      </div>
      <p>${esc(AGENCY_INFO.tagline)} Founded by ${esc(AGENCY_INFO.founder)}, we partner with ambitious cafés, clinics, retailers, and venues to craft scroll-stopping content and reliable monthly growth.</p>
      <div class="hero-metrics">
        <div>
          <div class="hero-metric-val">30-Day</div>
          <div class="hero-metric-lbl">Delivery System</div>
        </div>
        <div>
          <div class="hero-metric-val">3 Tiers</div>
          <div class="hero-metric-lbl">Flexible Retainers</div>
        </div>
        <div>
          <div class="hero-metric-val">Jimma</div>
          <div class="hero-metric-lbl">On-Site Shoots</div>
        </div>
      </div>
    </section>

    <div class="section-header" style="margin-top:4px;margin-bottom:0;">
      <h2 class="section-title" style="font-size:1.06rem;">Selected Work</h2>
      <span class="badge badge-slate">Showcase</span>
    </div>
    <div class="case-grid">${casesHtml}</div>

    <div class="section-header" style="margin-top:6px;margin-bottom:0;">
      <h2 class="section-title" style="font-size:1.06rem;">Service Packages</h2>
      ${
        clientMode
          ? ''
          : `<button type="button" class="btn-ghost" data-action="edit-packages">${icon('edit')} Edit rates</button>`
      }
    </div>
    <div class="packages-grid">${packagesHtml}</div>

    <div class="card">
      <div class="section-header" style="margin-bottom:6px;">
        <h2 class="section-title">Work With ${esc(AGENCY_INFO.name)}</h2>
        <span class="badge badge-teal">Direct Contact</span>
      </div>
      <div class="contact-list">
        <div class="contact-row">
          <div class="contact-left">
            <span class="contact-ico">${icon('mapPin')}</span>
            <div>
              <div class="contact-label">Agency & Location</div>
              <div class="contact-val">${esc(AGENCY_INFO.name)} · ${esc(AGENCY_INFO.city)}</div>
            </div>
          </div>
        </div>
        <div class="contact-row">
          <div class="contact-left">
            <span class="contact-ico">${icon('phone')}</span>
            <div>
              <div class="contact-label">Phone</div>
              <a class="contact-val tabular" href="${phoneHref}">${esc(AGENCY_INFO.phone)}</a>
            </div>
          </div>
          <div style="display:flex;gap:6px;">
            <button type="button" class="row-icon-btn" data-copy="${esc(AGENCY_INFO.phone)}" data-copy-lbl="Phone number" aria-label="Copy phone">${icon('copy')}</button>
            <a class="btn btn-secondary btn-sm" href="${phoneHref}">Call</a>
          </div>
        </div>
        <div class="contact-row">
          <div class="contact-left">
            <span class="contact-ico">${icon('mail')}</span>
            <div>
              <div class="contact-label">Email</div>
              <a class="contact-val" href="mailto:${encodeURIComponent(AGENCY_INFO.email)}">${esc(AGENCY_INFO.email)}</a>
            </div>
          </div>
          <div style="display:flex;gap:6px;">
            <button type="button" class="row-icon-btn" data-copy="${esc(AGENCY_INFO.email)}" data-copy-lbl="Email address" aria-label="Copy email">${icon('copy')}</button>
            <a class="btn btn-secondary btn-sm" href="mailto:${encodeURIComponent(AGENCY_INFO.email)}">Email</a>
          </div>
        </div>
      </div>
    </div>

    ${vaultHtml}
  `;
}

// ---------- VIEW 5: NOTES & SETTINGS ----------

function renderSettings() {
  const words = state.scratchpad.trim() ? state.scratchpad.trim().split(/\s+/).length : 0;
  const chars = state.scratchpad.length;
  const standalone =
    window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

  const snippetsHtml =
    state.noteSnippets.length > 0
      ? `
        <div class="snippet-list">
          ${state.noteSnippets
            .map(
              (s) => `
                <div class="snippet-item">
                  <div class="snippet-text">${esc(s.text)}<span class="snippet-date">${esc(new Date(s.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }))}</span></div>
                  <div style="display:flex;gap:2px;flex:0 0 auto;">
                    <button type="button" class="row-icon-btn" data-copy="${esc(s.text)}" data-copy-lbl="Note" aria-label="Copy note">${icon('copy')}</button>
                    <button type="button" class="row-icon-btn" data-action="delete-snippet" data-id="${esc(s.id)}" aria-label="Delete note">${icon('trash')}</button>
                  </div>
                </div>
              `
            )
            .join('')}
        </div>
      `
      : '';

  viewEls.settings.innerHTML = `
    <div class="page-title-row">
      <div>
        <h1 class="page-title">Notes & Settings</h1>
        <p class="page-sub">Scratchpad, security PIN & backup</p>
      </div>
    </div>

    <div class="card">
      <div class="section-header" style="margin-bottom:10px;">
        <h2 class="section-title">Quick Scratchpad</h2>
        <span id="scratch-status" class="badge badge-teal">Auto-saved</span>
      </div>
      <textarea id="scratchpad-input" class="scratchpad" placeholder="Jot shoot ideas, reel hooks, client quotes, or quick reminders…">${esc(state.scratchpad)}</textarea>
      <div class="note-meta-bar">
        <span id="scratch-count" class="tabular">${words} words · ${chars} chars</span>
        <div style="display:flex;gap:6px;">
          <button type="button" class="btn btn-secondary btn-sm" id="btn-save-snippet">${icon('plus')}<span>Save Note</span></button>
          <button type="button" class="btn btn-ghost" id="btn-clear-scratch">Clear</button>
        </div>
      </div>
      ${snippetsHtml}
    </div>

    <div class="card">
      <div class="section-header" style="margin-bottom:4px;">
        <h2 class="section-title">Security & Preferences</h2>
      </div>
      <div class="setting-row">
        <div>
          <div class="setting-title">4-Digit PIN Lock</div>
          <div class="setting-desc">Protects dashboard & exiting Client View</div>
        </div>
        <label class="switch" aria-label="Toggle 4-digit PIN lock">
          <input id="toggle-pin" type="checkbox" ${state.settings.pinEnabled ? 'checked' : ''} />
          <span class="switch-track"></span>
        </label>
      </div>
      ${
        state.settings.pinEnabled
          ? `
            <div class="setting-row">
              <div>
                <div class="setting-title">PIN Controls</div>
                <div class="setting-desc">Update your code or lock immediately</div>
              </div>
              <div style="display:flex;gap:8px;">
                <button type="button" class="btn btn-secondary btn-sm" id="btn-change-pin">Change</button>
                <button type="button" class="btn btn-primary btn-sm" id="btn-lock-now">${icon('lock')}<span>Lock</span></button>
              </div>
            </div>
          `
          : ''
      }
      <div class="setting-row">
        <div>
          <div class="setting-title">24-Hour Clock</div>
          <div class="setting-desc">Display time in 24-hour executive format</div>
        </div>
        <label class="switch" aria-label="Toggle 24-hour clock format">
          <input id="toggle-24h" type="checkbox" ${state.settings.clock24h ? 'checked' : ''} />
          <span class="switch-track"></span>
        </label>
      </div>
    </div>

    <div class="card install-card">
      <div class="section-header" style="margin-bottom:4px;">
        <div style="display:flex;align-items:center;gap:10px;">
          <span class="contact-ico">${icon('smartphone')}</span>
          <div>
            <h2 class="section-title">Install Lynx OS on Android</h2>
            <p class="page-sub">${standalone ? 'Already running as an installed app!' : 'Full-screen home screen app with offline access'}</p>
          </div>
        </div>
      </div>
      ${
        deferredInstallPrompt && !standalone
          ? `<button type="button" class="btn btn-primary btn-full" id="btn-install-pwa" style="margin-top:12px;">${icon('download')}<span>Add to Home Screen</span></button>`
          : !standalone
            ? `
              <ul class="step-list">
                <li><span class="step-num">1</span><span>Open Lynx OS in Chrome on Android</span></li>
                <li><span class="step-num">2</span><span>Tap the menu icon (⋮) in the top corner</span></li>
                <li><span class="step-num">3</span><span>Choose <strong>Install app</strong> or <strong>Add to Home screen</strong></span></li>
              </ul>
            `
            : ''
      }
    </div>

    <div class="card">
      <div class="section-header" style="margin-bottom:6px;">
        <h2 class="section-title">Data & Backup</h2>
        <span class="badge badge-slate">localStorage</span>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:8px;">
        <button type="button" class="btn btn-secondary btn-sm" id="btn-export-json">${icon('download')}<span>Export JSON</span></button>
        <button type="button" class="btn btn-secondary btn-sm" id="btn-import-json">${icon('upload')}<span>Import JSON</span></button>
      </div>
      <input type="file" id="import-file-input" accept="application/json" class="hidden" />
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px;">
        <button type="button" class="btn btn-ghost" id="btn-reset-demo">${icon('refresh')} Restore Demo</button>
        <button type="button" class="btn btn-ghost" id="btn-clear-all" style="color:var(--gold-bright);">Clear All Data</button>
      </div>
    </div>
  `;

  // Wire Scratchpad
  const pad = document.getElementById('scratchpad-input');
  const statusBadge = document.getElementById('scratch-status');
  const countEl = document.getElementById('scratch-count');
  pad.addEventListener('input', () => {
    state.scratchpad = pad.value;
    const w = pad.value.trim() ? pad.value.trim().split(/\s+/).length : 0;
    countEl.textContent = `${w} words · ${pad.value.length} chars`;
    statusBadge.textContent = 'Saving…';
    clearTimeout(scratchSaveTimer);
    scratchSaveTimer = setTimeout(() => {
      persist(true);
      statusBadge.textContent = 'Auto-saved';
    }, 300);
  });

  document.getElementById('btn-save-snippet').addEventListener('click', () => {
    const text = state.scratchpad.trim();
    if (!text) {
      showToast('Write a quick note first');
      return;
    }
    state.noteSnippets.unshift({
      id: `n-${Date.now()}`,
      text,
      createdAt: new Date().toISOString(),
    });
    state.scratchpad = '';
    persist();
    showToast('Saved to notes archive');
    renderSettings();
  });

  document.getElementById('btn-clear-scratch').addEventListener('click', () => {
    if (!state.scratchpad) return;
    const prev = state.scratchpad;
    state.scratchpad = '';
    persist();
    renderSettings();
    showToast('Scratchpad cleared', 'Undo', () => {
      state.scratchpad = prev;
      persist();
      renderSettings();
    });
  });

  // Wire PIN toggle
  document.getElementById('toggle-pin').addEventListener('change', (e) => {
    const wantsOn = e.target.checked;
    if (wantsOn) {
      e.target.checked = false; // wait until confirmed
      openPinOverlay({
        mode: 'set',
        title: 'Set 4-Digit PIN',
        subtitle: 'Choose a code to lock Lynx OS',
        allowCancel: true,
      });
    } else {
      e.target.checked = true; // wait until verified
      openPinOverlay({
        mode: 'verify-disable',
        title: 'Confirm Current PIN',
        subtitle: 'Enter your PIN to turn off lock',
        allowCancel: true,
        onSuccess: () => {
          state.settings.pinEnabled = false;
          state.settings.pinHash = '';
          persist();
          syncHeaderButtons();
          showToast('PIN lock disabled');
          renderSettings();
        },
      });
    }
  });

  const btnChangePin = document.getElementById('btn-change-pin');
  if (btnChangePin) {
    btnChangePin.addEventListener('click', () => {
      openPinOverlay({
        mode: 'verify-change',
        title: 'Enter Current PIN',
        subtitle: 'Verify before setting a new PIN',
        allowCancel: true,
        onSuccess: () => {
          setTimeout(() => {
            openPinOverlay({
              mode: 'set',
              title: 'Choose New PIN',
              subtitle: 'Enter your new 4-digit code',
              allowCancel: true,
            });
          }, 120);
        },
      });
    });
  }

  const btnLockNow = document.getElementById('btn-lock-now');
  if (btnLockNow) {
    btnLockNow.addEventListener('click', () => {
      openPinOverlay({
        mode: 'unlock',
        title: 'Lynx OS Locked',
        subtitle: 'Enter your 4-digit PIN to continue',
        allowCancel: false,
      });
    });
  }

  document.getElementById('toggle-24h').addEventListener('change', (e) => {
    state.settings.clock24h = e.target.checked;
    persist();
    updateLiveClockAndCountdown();
    showToast(e.target.checked ? '24-hour clock enabled' : '12-hour clock enabled');
  });

  const installBtn = document.getElementById('btn-install-pwa');
  if (installBtn) {
    installBtn.addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      renderSettings();
    });
  }

  document.getElementById('btn-export-json').addEventListener('click', () => {
    exportBackupJson(state);
    showToast('Backup exported as JSON');
  });

  const importFile = document.getElementById('import-file-input');
  document.getElementById('btn-import-json').addEventListener('click', () => importFile.click());
  importFile.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const txt = await file.text();
      state = parseBackupJson(txt);
      persist();
      syncHeaderButtons();
      showToast('Backup restored successfully');
      renderCurrentTab();
    } catch {
      showToast('Could not read that backup JSON file');
    }
    e.target.value = '';
  });

  document.getElementById('btn-reset-demo').addEventListener('click', () => {
    openConfirmSheet(
      'Restore Demo Workspace?',
      'This replaces current data with the starter Lynx Agency sample tasks, leads, and 30-day timeline. Your PIN setting will also reset.',
      'Restore Demo',
      () => {
        state = getSeedState();
        persist();
        syncHeaderButtons();
        showToast('Demo workspace restored');
        renderCurrentTab();
      }
    );
  });

  document.getElementById('btn-clear-all').addEventListener('click', () => {
    openConfirmSheet(
      'Clear All Data?',
      'This removes all tasks, leads, timelines, notes, PDF links, and PIN settings from this browser. Export a backup first if needed.',
      'Clear Everything',
      () => {
        state = getEmptyState();
        persist();
        syncHeaderButtons();
        showToast('All local data cleared');
        renderCurrentTab();
      }
    );
  });
}

// ---------- Modals for CRUD ----------

function openTaskModal(taskId = null) {
  const existing = taskId ? state.tasks.find((t) => t.id === taskId) : null;
  openModal(
    existing ? 'Edit Task' : 'New Task / Schedule',
    `
      <form id="task-form" class="form-stack">
        <div class="field">
          <label for="task-title-in">Task or Meeting Title</label>
          <input id="task-title-in" class="input" type="text" required placeholder="e.g. Shoot product reels for client" value="${esc(existing?.title || '')}" />
        </div>
        <div class="field">
          <label for="task-due-in">Date & Timestamp</label>
          <input id="task-due-in" class="input" type="datetime-local" required value="${toLocalDatetimeInputValue(existing?.dueAt)}" />
        </div>
        <div class="field-row">
          <div class="field">
            <label for="task-tag-in">Category</label>
            <input id="task-tag-in" class="input" type="text" placeholder="Production" value="${esc(existing?.tag || '')}" />
          </div>
          <div class="field">
            <label for="task-prio-in">Priority</label>
            <select id="task-prio-in" class="select">
              ${['Standard', 'Priority', 'Deadline']
                .map((p) => `<option value="${p}" ${(existing?.priority || 'Standard') === p ? 'selected' : ''}>${p}</option>`)
                .join('')}
            </select>
          </div>
        </div>
        <div class="sheet-actions">
          <button type="button" class="btn btn-secondary btn-full" id="task-cancel-btn">Cancel</button>
          <button type="submit" class="btn btn-primary btn-full">${existing ? 'Save Changes' : 'Add Task'}</button>
        </div>
      </form>
    `
  );
  document.getElementById('task-cancel-btn').addEventListener('click', closeModal);
  document.getElementById('task-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const title = document.getElementById('task-title-in').value.trim();
    const dueAt = fromLocalDatetimeInputValue(document.getElementById('task-due-in').value);
    const tag = document.getElementById('task-tag-in').value.trim();
    const priority = document.getElementById('task-prio-in').value;
    if (!title) return;
    if (existing) {
      existing.title = title;
      existing.dueAt = dueAt;
      existing.tag = tag;
      existing.priority = priority;
      showToast('Task updated');
    } else {
      state.tasks.push({
        id: `t-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        title,
        dueAt,
        tag,
        priority,
        done: false,
      });
      showToast('Task scheduled');
    }
    persist();
    closeModal();
    renderCurrentTab();
  });
}

function openTimelineModal(tlId = null) {
  const existing = tlId ? state.timelines.find((t) => t.id === tlId) : null;
  const todayStr = new Date().toISOString().slice(0, 10);
  openModal(
    existing ? 'Edit Client Tracker' : 'New 30-Day Client Tracker',
    `
      <form id="tl-form" class="form-stack">
        <div class="field">
          <label for="tl-name-in">Client Name</label>
          <input id="tl-name-in" class="input" type="text" required placeholder="e.g. Aroma Roastery" value="${esc(existing?.clientName || '')}" />
        </div>
        <div class="field">
          <label for="tl-start-in">Day 1 Start Date</label>
          <input id="tl-start-in" class="input" type="date" required value="${esc(existing?.startDate || todayStr)}" />
        </div>
        <div class="sheet-actions">
          <button type="button" class="btn btn-secondary btn-full" id="tl-cancel-btn">Cancel</button>
          <button type="submit" class="btn btn-primary btn-full">${existing ? 'Save' : 'Launch Tracker'}</button>
        </div>
      </form>
    `
  );
  document.getElementById('tl-cancel-btn').addEventListener('click', closeModal);
  document.getElementById('tl-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('tl-name-in').value.trim();
    const startDate = document.getElementById('tl-start-in').value || todayStr;
    if (!name) return;
    if (existing) {
      existing.clientName = name;
      existing.startDate = startDate;
      showToast('Tracker updated');
    } else {
      const created = createClientTimeline(name, startDate);
      state.timelines.push(created);
      state.settings.activeTimelineId = created.id;
      showToast(`30-day tracker launched for ${name}`);
    }
    persist();
    closeModal();
    timelineSubTab = 'delivery';
    renderTimeline();
  });
}

function openLeadModal(leadId = null) {
  const existing = leadId ? state.leads.find((l) => l.id === leadId) : null;
  const bizChips = ['Specialty Café', 'Clinic', 'Boutique', 'Hotel / Lounge', 'Real Estate', 'Tech / App'];
  openModal(
    existing ? 'Edit Lead' : 'Add New Lead',
    `
      <form id="lead-form" class="form-stack">
        <div class="field">
          <label for="lead-name-in">Client / Business Name</label>
          <input id="lead-name-in" class="input" type="text" required placeholder="e.g. Gibe View Lounge" value="${esc(existing?.name || '')}" />
        </div>
        <div class="field">
          <label for="lead-biz-in">Business Type</label>
          <input id="lead-biz-in" class="input" type="text" required placeholder="Café & Restaurant" value="${esc(existing?.businessType || '')}" />
          <div class="suggestion-chips">
            ${bizChips.map((b) => `<button type="button" class="suggestion-chip" data-biz-pick="${b}">${b}</button>`).join('')}
          </div>
        </div>
        <div class="field">
          <label for="lead-contact-in">Phone or Telegram (@handle)</label>
          <input id="lead-contact-in" class="input" type="text" required placeholder="+251 9XX XXX XXX or @username" value="${esc(existing?.contact || '')}" />
        </div>
        <div class="field-row">
          <div class="field">
            <label for="lead-status-in">Status</label>
            <select id="lead-status-in" class="select">
              ${LEAD_STATUSES.map(
                (st) => `<option value="${st}" ${(existing?.status || 'New Lead') === st ? 'selected' : ''}>${st}</option>`
              ).join('')}
            </select>
          </div>
          <div class="field">
            <label for="lead-tier-in">Target Package</label>
            <select id="lead-tier-in" class="select">
              ${['Starter', 'Growth', 'Authority', '']
                .map((p) => `<option value="${p}" ${(existing?.packageTier ?? 'Growth') === p ? 'selected' : ''}>${p || 'Undecided'}</option>`)
                .join('')}
            </select>
          </div>
        </div>
        <div class="field">
          <label for="lead-note-in">Quick Note (optional)</label>
          <textarea id="lead-note-in" class="textarea" placeholder="Goals, referral source, or follow-up reminder…">${esc(existing?.note || '')}</textarea>
        </div>
        <div class="sheet-actions">
          <button type="button" class="btn btn-secondary btn-full" id="lead-cancel-btn">Cancel</button>
          <button type="submit" class="btn btn-primary btn-full">${existing ? 'Save Lead' : 'Add Lead'}</button>
        </div>
      </form>
    `
  );
  elModalSheet.querySelectorAll('[data-biz-pick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.getElementById('lead-biz-in').value = btn.dataset.bizPick;
    });
  });
  document.getElementById('lead-cancel-btn').addEventListener('click', closeModal);
  document.getElementById('lead-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('lead-name-in').value.trim();
    const businessType = document.getElementById('lead-biz-in').value.trim();
    const contact = document.getElementById('lead-contact-in').value.trim();
    const status = document.getElementById('lead-status-in').value;
    const packageTier = document.getElementById('lead-tier-in').value;
    const note = document.getElementById('lead-note-in').value.trim();
    if (!name || !contact) return;

    const wasWon = existing?.status === 'Won';
    if (existing) {
      Object.assign(existing, { name, businessType, contact, status, packageTier, note });
      showToast('Lead updated');
    } else {
      state.leads.push({
        id: `l-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name,
        businessType,
        contact,
        status,
        packageTier,
        note,
        createdAt: new Date().toISOString(),
      });
      showToast('Lead added to pipeline');
    }
    persist();
    closeModal();
    if (status === 'Won' && !wasWon && !state.timelines.some((t) => t.clientName.toLowerCase() === name.toLowerCase())) {
      offerCreateTimelineForLead(name);
    }
    renderCurrentTab();
  });
}

function offerCreateTimelineForLead(name) {
  showToast(
    `${name} won! Start 30-day delivery?`,
    'Start',
    () => {
      const created = createClientTimeline(name);
      state.timelines.push(created);
      state.settings.activeTimelineId = created.id;
      persist();
      timelineSubTab = 'delivery';
      setTab('timeline');
    },
    6000
  );
}

function openVaultDocModal(docId) {
  const doc = state.vaultDocs.find((d) => d.id === docId);
  if (!doc) return;
  openModal(
    doc.title,
    `
      <form id="doc-form" class="form-stack">
        <p style="font-size:0.82rem;color:var(--text-muted);">${esc(doc.subtitle)}</p>
        <div class="field">
          <label for="doc-url-in">Cloud PDF Link (Google Drive, Dropbox, URL)</label>
          <input id="doc-url-in" class="input" type="url" placeholder="https://drive.google.com/…" value="${esc(doc.url || '')}" />
        </div>
        <div class="field">
          <label for="doc-file-in">Or attach a local PDF (up to 1.8 MB)</label>
          <input id="doc-file-in" class="input" type="file" accept="application/pdf,.pdf" style="font-size:0.8rem;padding:9px;" />
          ${doc.fileName ? `<span style="font-size:0.74rem;color:var(--cyan-bright);">Current file: ${esc(doc.fileName)}</span>` : ''}
        </div>
        <div class="sheet-actions">
          ${doc.url || doc.dataUrl ? `<button type="button" class="btn btn-secondary" id="doc-clear-btn">Clear</button>` : ''}
          <button type="submit" class="btn btn-primary btn-full">Save Document</button>
        </div>
      </form>
    `
  );

  const clearBtn = document.getElementById('doc-clear-btn');
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      doc.url = '';
      doc.fileName = '';
      doc.dataUrl = '';
      doc.updatedAt = null;
      persist();
      closeModal();
      showToast(`${doc.title} cleared`);
      renderPortfolio();
    });
  }

  document.getElementById('doc-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const rawUrl = document.getElementById('doc-url-in').value.trim();
    const fileInput = document.getElementById('doc-file-in');
    const file = fileInput.files?.[0];

    if (rawUrl) {
      const clean = safeUrl(rawUrl);
      if (!clean) {
        showToast('Please enter a valid http/https link');
        return;
      }
      doc.url = clean;
      if (!file) {
        doc.fileName = '';
        doc.dataUrl = '';
      }
    } else if (!file) {
      doc.url = '';
    }

    if (file) {
      if (file.size > 1.8 * 1024 * 1024) {
        showToast('PDF exceeds 1.8 MB — please link via Google Drive URL instead.');
        return;
      }
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const prev = { fileName: doc.fileName, dataUrl: doc.dataUrl };
      doc.fileName = file.name;
      doc.dataUrl = dataUrl;
      doc.url = '';
      doc.updatedAt = new Date().toISOString();
      const saveRes = persist();
      if (!saveRes.ok) {
        doc.fileName = prev.fileName;
        doc.dataUrl = prev.dataUrl;
        persist(true);
        return;
      }
    } else {
      doc.updatedAt = doc.url ? new Date().toISOString() : null;
      persist();
    }

    closeModal();
    showToast(`${doc.title} saved in Vault`);
    renderPortfolio();
  });
}

function openPackagesModal() {
  openModal(
    'Edit Package Rates',
    `
      <form id="pkg-form" class="form-stack">
        ${state.packages
          .map(
            (pkg, idx) => `
              <div class="field">
                <label for="pkg-price-${idx}">${esc(pkg.name)} Package Price / Label</label>
                <input id="pkg-price-${idx}" class="input" type="text" placeholder="e.g. 25,000 ETB / mo" value="${esc(pkg.price)}" />
              </div>
            `
          )
          .join('')}
        <div class="sheet-actions">
          <button type="button" class="btn btn-secondary btn-full" id="pkg-cancel-btn">Cancel</button>
          <button type="submit" class="btn btn-primary btn-full">Save Rates</button>
        </div>
      </form>
    `
  );
  document.getElementById('pkg-cancel-btn').addEventListener('click', closeModal);
  document.getElementById('pkg-form').addEventListener('submit', (e) => {
    e.preventDefault();
    state.packages.forEach((pkg, idx) => {
      const val = document.getElementById(`pkg-price-${idx}`).value.trim();
      pkg.price = val || 'Custom Quote';
    });
    persist();
    closeModal();
    showToast('Package rates updated');
    renderPortfolio();
  });
}

function openStoredPdf(doc) {
  const target = doc.dataUrl || safeUrl(doc.url);
  if (!target) {
    openVaultDocModal(doc.id);
    return;
  }
  if (target.startsWith('data:application/pdf')) {
    const win = window.open();
    if (win) {
      win.document.write(
        `<title>${esc(doc.title)} — Lynx OS</title><body style="margin:0;background:#0B0F19;"><iframe src="${target}" style="border:0;width:100vw;height:100vh;"></iframe></body>`
      );
      return;
    }
    const a = document.createElement('a');
    a.href = target;
    a.download = doc.fileName || `${doc.title}.pdf`;
    a.click();
    return;
  }
  window.open(target, '_blank', 'noopener,noreferrer');
}

// ---------- Global Event Delegation ----------

elBottomNav.addEventListener('click', (e) => {
  const btn = e.target.closest('.nav-item');
  if (btn) setTab(btn.dataset.tab);
});

elHeaderClientBtn.addEventListener('click', enterClientMode);
elExitClientBtn.addEventListener('click', requestExitClientMode);
elHeaderLockBtn.addEventListener('click', () => {
  if (!state.settings.pinEnabled) return;
  openPinOverlay({
    mode: 'unlock',
    title: 'Lynx OS Locked',
    subtitle: 'Enter your 4-digit PIN to continue',
    allowCancel: false,
  });
});
elModalBackdrop.addEventListener('click', closeModal);

document.getElementById('app-main').addEventListener('click', (e) => {
  const copyBtn = e.target.closest('[data-copy]');
  if (copyBtn) {
    copyText(copyBtn.dataset.copy, copyBtn.dataset.copyLbl || 'Copied');
    return;
  }

  const jumpBtn = e.target.closest('[data-jump]');
  if (jumpBtn) {
    const dest = jumpBtn.dataset.jump;
    if (dest === 'delivery') {
      timelineSubTab = 'delivery';
      setTab('timeline');
    } else {
      setTab(dest);
    }
    return;
  }

  const subBtn = e.target.closest('[data-subtab]');
  if (subBtn) {
    timelineSubTab = subBtn.dataset.subtab;
    renderTimeline();
    return;
  }

  const tfBtn = e.target.closest('[data-task-filter]');
  if (tfBtn) {
    taskFilter = tfBtn.dataset.taskFilter;
    renderTimeline();
    return;
  }

  const lfBtn = e.target.closest('[data-lead-filter]');
  if (lfBtn) {
    leadFilter = lfBtn.dataset.leadFilter;
    renderLeads();
    return;
  }

  const selTl = e.target.closest('[data-select-timeline]');
  if (selTl) {
    state.settings.activeTimelineId = selTl.dataset.selectTimeline;
    persist(true);
    renderTimeline();
    return;
  }

  const actEl = e.target.closest('[data-action]');
  if (!actEl) return;
  const action = actEl.dataset.action;
  const id = actEl.dataset.id;

  switch (action) {
    case 'enter-client-mode':
      enterClientMode();
      break;
    case 'open-add-task':
      openTaskModal();
      break;
    case 'edit-task':
      openTaskModal(id);
      break;
    case 'complete-countdown':
    case 'toggle-task': {
      const t = state.tasks.find((x) => x.id === id);
      if (!t) return;
      t.done = action === 'complete-countdown' ? true : !t.done;
      persist();
      if (t.done) showToast('Task completed');
      renderCurrentTab();
      break;
    }
    case 'delete-task': {
      const idx = state.tasks.findIndex((x) => x.id === id);
      if (idx === -1) return;
      const [removed] = state.tasks.splice(idx, 1);
      persist();
      renderCurrentTab();
      showToast('Task removed', 'Undo', () => {
        state.tasks.splice(idx, 0, removed);
        persist();
        renderCurrentTab();
      });
      break;
    }
    case 'open-add-timeline':
      openTimelineModal();
      break;
    case 'edit-timeline':
      openTimelineModal(id);
      break;
    case 'delete-timeline': {
      const tl = state.timelines.find((x) => x.id === id);
      if (!tl) return;
      openConfirmSheet(
        `Remove ${tl.clientName}?`,
        'This deletes the 30-day delivery tracker and milestone checkmarks for this client.',
        'Remove Tracker',
        () => {
          state.timelines = state.timelines.filter((x) => x.id !== id);
          state.settings.activeTimelineId = state.timelines[0]?.id || null;
          persist();
          showToast('Tracker removed');
          renderTimeline();
        }
      );
      break;
    }
    case 'toggle-milestone': {
      const tl = state.timelines.find((x) => x.id === actEl.dataset.tl);
      const ph = tl?.phases.find((p) => p.key === actEl.dataset.phase);
      const ms = ph?.milestones.find((m) => m.id === actEl.dataset.ms);
      if (!ms) return;
      ms.done = !ms.done;
      persist();
      renderTimeline();
      break;
    }
    case 'open-add-lead':
      openLeadModal();
      break;
    case 'edit-lead':
      openLeadModal(id);
      break;
    case 'delete-lead': {
      const idx = state.leads.findIndex((x) => x.id === id);
      if (idx === -1) return;
      const [removed] = state.leads.splice(idx, 1);
      persist();
      renderLeads();
      showToast('Lead removed', 'Undo', () => {
        state.leads.splice(idx, 0, removed);
        persist();
        renderLeads();
      });
      break;
    }
    case 'open-doc': {
      const doc = state.vaultDocs.find((d) => d.id === id);
      if (doc) openStoredPdf(doc);
      break;
    }
    case 'edit-doc':
      openVaultDocModal(id);
      break;
    case 'edit-packages':
      openPackagesModal();
      break;
    case 'delete-snippet': {
      const idx = state.noteSnippets.findIndex((s) => s.id === id);
      if (idx === -1) return;
      const [removed] = state.noteSnippets.splice(idx, 1);
      persist();
      renderSettings();
      showToast('Note removed', 'Undo', () => {
        state.noteSnippets.splice(idx, 0, removed);
        persist();
        renderSettings();
      });
      break;
    }
    default:
      break;
  }
});

// Inline lead status dropdown
document.getElementById('app-main').addEventListener('change', (e) => {
  const sel = e.target.closest('[data-lead-status-id]');
  if (!sel) return;
  const lead = state.leads.find((l) => l.id === sel.dataset.leadStatusId);
  if (!lead) return;
  const prev = lead.status;
  lead.status = sel.value;
  persist();
  renderLeads();
  if (lead.status === 'Won' && prev !== 'Won' && !state.timelines.some((t) => t.clientName.toLowerCase() === lead.name.toLowerCase())) {
    offerCreateTimelineForLead(lead.name);
  } else {
    showToast(`Status set to ${lead.status}`);
  }
});

// PWA install prompt listener
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  if (currentTab === 'settings') renderSettings();
});

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  showToast('Lynx OS installed on your home screen!');
  if (currentTab === 'settings') renderSettings();
});

// Escape key closes modals
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !elModalRoot.classList.contains('hidden')) {
    closeModal();
  }
});

// ---------- Boot ----------

function init() {
  hydrateIcons();
  buildPinKeypad();
  syncHeaderButtons();

  // Support PWA shortcut hashes (#timeline, #leads, #portfolio)
  const hashTab = window.location.hash.replace('#', '');
  const initialTab = viewEls[hashTab] ? hashTab : 'home';
  setTab(initialTab);

  // Start live 1-second clock & countdown engine
  updateLiveClockAndCountdown();
  setInterval(updateLiveClockAndCountdown, 1000);

  // Lock immediately on load if PIN lock is enabled
  if (state.settings.pinEnabled && state.settings.pinHash) {
    openPinOverlay({
      mode: 'unlock',
      title: 'Lynx OS Locked',
      subtitle: 'Enter your 4-digit PIN to continue',
      allowCancel: false,
    });
  }

  // Register offline-capable Service Worker
  if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('Service Worker registration skipped:', err);
    });
  }
}

init();
