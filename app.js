'use strict';

const el = id => document.getElementById(id);
const storageKey = 'ae-rera-rent.language';
const stateKey = 'ae-rera-rent.state.v1';

const language = el('language');
const dialog = document.querySelector('dialog');
const toast = el('toast');
const toastText = el('toastText');
const undoBtn = el('undoBtn');

const SAMPLE_STATE = Object.freeze({
  currentRent: 90_000,
  marketIndexAvg: 115_000,
  proposedRent: 110_000,
  cheques: 4,
  customNoticeEnabled: false,
  customNoticeDays: 90,
  leaseExpiry: defaultExpiryIso(),
  noticeSentDate: ''
});

const RESET_STATE = Object.freeze({
  currentRent: 100_000,
  marketIndexAvg: 100_000,
  proposedRent: 0,
  cheques: 4,
  customNoticeEnabled: false,
  customNoticeDays: 90,
  leaseExpiry: defaultExpiryIso(),
  noticeSentDate: ''
});

function loadInitialState() {
  try {
    const fromHash = typeof location !== 'undefined' ? decodeHash(location.hash) : null;
    if (fromHash) return fromHash;
  } catch {}
  try {
    const raw = localStorage.getItem(stateKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return normalizeState(parsed);
    }
  } catch {}
  return normalizeState(SAMPLE_STATE);
}

let state = loadInitialState();
let undoSnapshot = null;
let toastTimer = 0;

function saveState() {
  try {
    localStorage.setItem(stateKey, JSON.stringify({ ...state, schemaVersion: 1 }));
  } catch {}
}

function showToast(message, options = {}) {
  if (!toast || !toastText) return;
  clearTimeout(toastTimer);
  toastText.textContent = String(message ?? '');
  const canUndo = Boolean(options.canUndo && undoSnapshot);
  if (undoBtn) undoBtn.hidden = !canUndo;
  toast.classList.toggle('has-action', canUndo);
  if (typeof toast.showPopover === 'function') {
    try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
    try { toast.showPopover(); } catch {}
  }
  toast.classList.add('show');
  toastTimer = setTimeout(() => {
    toast.classList.remove('show', 'has-action');
    if (undoBtn) undoBtn.hidden = true;
    if (typeof toast.hidePopover === 'function') {
      try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
    }
  }, options.durationMs ?? (canUndo ? 3600 : 1800));
}

let choice = matchLanguage(new URLSearchParams(location.search).get('lang'));
try { choice ||= matchLanguage(localStorage.getItem(storageKey)); } catch {}
el('version').textContent = RELEASE;
language.add(new Option('', 'auto'));
for (const [code, text] of Object.entries(messages)) language.add(new Option(text.name, code));

function currentLang() {
  return choice || detectLanguage(navigator.languages, navigator.language);
}

function ltr(value) {
  return `\u2066${String(value ?? '')}\u2069`;
}

function fmtAedFromFils(fils, code) {
  const val = fromFils(fils);
  const hasFils = Math.abs(fils % 100) !== 0;
  const numStr = val.toLocaleString('en-US', {
    minimumFractionDigits: hasFils ? 2 : 0,
    maximumFractionDigits: hasFils ? 2 : 0
  });
  return code === 'ar' ? `${ltr(numStr)} د.إ` : ltr(`AED ${numStr}`);
}

function fmtSignedAedFromFils(fils, code) {
  const sign = fils > 0 ? '+' : fils < 0 ? '−' : '';
  const val = fromFils(Math.abs(fils));
  const hasFils = Math.abs(fils % 100) !== 0;
  const numStr = val.toLocaleString('en-US', {
    minimumFractionDigits: hasFils ? 2 : 0,
    maximumFractionDigits: hasFils ? 2 : 0
  });
  return code === 'ar' ? `${ltr(sign + numStr)} د.إ` : ltr(`${sign}AED ${numStr}`);
}

function fmtPct(val, digits = 1) {
  return Number(val.toFixed(digits)).toString();
}

async function copyText(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {}
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return Boolean(ok);
  } catch {
    return false;
  }
}

function syncInputsFromState() {
  el('currentRent').value = String(state.currentRent);
  el('marketIndexAvg').value = String(state.marketIndexAvg);
  el('proposedRent').value = state.proposedRent > 0 ? String(state.proposedRent) : '';
  el('leaseExpiry').value = state.leaseExpiry;
  el('noticeSentDate').value = state.noticeSentDate;
  el('customNoticeEnabled').checked = state.customNoticeEnabled;
  el('customNoticeDays').value = String(state.customNoticeDays);
  el('customDaysWrap').hidden = !state.customNoticeEnabled;

  for (const btn of document.querySelectorAll('.chq-btn')) {
    btn.setAttribute('aria-pressed', String(Number(btn.dataset.cheques) === state.cheques));
  }
  for (const btn of document.querySelectorAll('[data-cur-preset]')) {
    btn.classList.toggle('is-active', Number(btn.dataset.curPreset) === state.currentRent);
  }
  for (const btn of document.querySelectorAll('[data-idx-preset]')) {
    btn.classList.toggle('is-active', Number(btn.dataset.idxPreset) === state.marketIndexAvg);
  }
}

function renderResults() {
  const code = currentLang();
  const t = messages[code];
  const res = calculateRentCap(state);

  // Hero metric & cap badge
  el('heroRent').textContent = fmtAedFromFils(res.maxAllowedFils, code);
  if (res.effectiveCapPct > 0) {
    el('heroSub').textContent = t.heroSub
      .replaceAll('{delta}', fmtSignedAedFromFils(res.maxIncreaseFils, code))
      .replaceAll('{pct}', String(res.effectiveCapPct))
      .replaceAll('{monthly}', fmtAedFromFils(res.monthlyFils, code));
  } else {
    el('heroSub').textContent = t.heroZeroSub;
  }

  const badge = el('capBadge');
  badge.classList.remove('is-warn', 'is-blocked');
  if (res.noticeBlocksIncrease) {
    badge.textContent = t.heroCapBlockedPill;
    badge.classList.add('is-blocked');
  } else {
    badge.textContent = t.heroCapPill.replaceAll('{pct}', String(res.indexCapPct));
    if (res.indexCapPct >= 15) badge.classList.add('is-warn');
  }

  // Proposed rent verdict
  const verdictEl = el('proposedVerdict');
  const verdictText = el('proposedVerdictText');
  verdictEl.classList.remove('is-ok', 'is-over', 'is-neutral');
  if (res.proposedStatus === 'none') {
    verdictEl.classList.add('is-neutral');
    verdictText.textContent = t.verdictNoAsk;
  } else if (res.proposedStatus === 'over') {
    verdictEl.classList.add('is-over');
    const tpl = res.noticeBlocksIncrease ? t.verdictOverNotice : t.verdictOver;
    verdictText.textContent = tpl
      .replaceAll('{ask}', fmtAedFromFils(res.proposedFils, code))
      .replaceAll('{diff}', fmtAedFromFils(res.overCapFils, code))
      .replaceAll('{days}', String(res.requiredNoticeDays));
  } else if (res.proposedStatus === 'decrease') {
    verdictEl.classList.add('is-ok');
    verdictText.textContent = t.verdictDecrease
      .replaceAll('{ask}', fmtAedFromFils(res.proposedFils, code))
      .replaceAll('{diff}', fmtAedFromFils(Math.abs(res.proposedIncreaseFils), code));
  } else {
    verdictEl.classList.add('is-ok');
    verdictText.textContent = t.verdictWithin.replaceAll('{ask}', fmtAedFromFils(res.proposedFils, code));
  }

  // 4-cell breakdown
  el('bdBelowVal').textContent = fmtPct(res.belowPct, 1) + '%';
  el('bdCapVal').textContent = res.noticeBlocksIncrease
    ? `0% (${res.indexCapPct}%)`
    : `${res.indexCapPct}%`;
  el('bdDeadlineVal').textContent = res.deadlineIso || '—';
  const firstCheque = res.chequeScheduleFils[0] ?? res.maxAllowedFils;
  el('bdChequesVal').textContent = t.chequesFmt
    .replaceAll('{n}', ltr(res.config.cheques))
    .replaceAll('{amt}', fmtAedFromFils(firstCheque, code));

  // 90-day notice details
  const deadlineLtr = res.deadlineIso ? ltr(res.deadlineIso) : '—';
  el('noticeDeadlineLabel').textContent = t.noticeDeadlineLabel.replaceAll('{days}', ltr(res.requiredNoticeDays));
  el('noticeDeadlineVal').textContent = res.deadlineIso || '—';
  if (!res.config.noticeSentDate) {
    el('noticeSentVal').textContent = t.noticeNotEntered;
  } else if (res.noticeDaysBeforeExpiry >= 0) {
    el('noticeSentVal').textContent = `${ltr(res.config.noticeSentDate)} (${t.noticeDaysBefore.replaceAll('{days}', ltr(res.noticeDaysBeforeExpiry))})`;
  } else {
    el('noticeSentVal').textContent = `${ltr(res.config.noticeSentDate)} (${t.noticeAfterExpiry.replaceAll('{days}', ltr(Math.abs(res.noticeDaysBeforeExpiry)))})`;
  }

  const noteEl = el('noticeStatusNote');
  noteEl.classList.remove('is-ok', 'is-warn', 'is-blocked');
  if (res.noticeStatus === 'timely') {
    noteEl.classList.add('is-ok');
    noteEl.textContent = t.noticeStatusTimely.replaceAll('{days}', ltr(res.requiredNoticeDays));
  } else if (res.noticeStatus === 'late') {
    noteEl.classList.add('is-blocked');
    noteEl.textContent = t.noticeStatusLate
      .replaceAll('{actual}', ltr(res.noticeDaysBeforeExpiry))
      .replaceAll('{days}', ltr(res.requiredNoticeDays));
  } else if (res.noticeStatus === 'after-expiry') {
    noteEl.classList.add('is-blocked');
    noteEl.textContent = t.noticeStatusAfter;
  } else if (res.noticeStatus === 'window-closed') {
    noteEl.classList.add('is-warn');
    noteEl.textContent = t.noticeStatusWindowClosed
      .replaceAll('{days}', ltr(res.requiredNoticeDays))
      .replaceAll('{deadline}', deadlineLtr);
  } else if (res.daysToDeadline !== null && res.daysToDeadline >= 0) {
    noteEl.classList.add('is-ok');
    noteEl.textContent = t.noticeStatusPending
      .replaceAll('{days}', ltr(res.daysToDeadline))
      .replaceAll('{daysReq}', ltr(res.requiredNoticeDays))
      .replaceAll('{deadline}', deadlineLtr);
  } else {
    noteEl.classList.add('is-warn');
    noteEl.textContent = t.noticeStatusPendingPast.replaceAll('{deadline}', deadlineLtr);
  }

  // Cheque split list
  const list = el('chequeList');
  list.textContent = '';
  res.chequeScheduleFils.forEach((fils, idx) => {
    const li = document.createElement('li');
    const lbl = document.createElement('span');
    lbl.textContent = t.chequeLabelItem.replaceAll('{i}', String(idx + 1));
    const amt = document.createElement('strong');
    amt.className = 'num';
    amt.dir = 'auto';
    amt.textContent = fmtAedFromFils(fils, code);
    li.append(lbl, amt);
    list.append(li);
  });

  // Highlight active slab item
  for (const item of document.querySelectorAll('#slabStrip .slab-item')) {
    item.classList.toggle('is-current', item.dataset.slab === res.slab.id);
  }

  // Print summary header line
  const chqWord = res.config.cheques === 1 ? t.chequeWord1 : t.chequeWordN.replaceAll('{n}', String(res.config.cheques));
  el('printInputsSummary').textContent =
    `${fmtAedFromFils(res.currentFils, code)} → ${fmtAedFromFils(res.indexFils, code)} · ${chqWord} · ${res.config.leaseExpiry}`;

  // Cross-year reviewDue yellow banner (R130)
  const banner = el('lawReviewBanner');
  if (isLawReviewDue()) {
    banner.hidden = false;
    banner.textContent = t.lawReviewWarn.replaceAll('{reviewDue}', LAW_META.reviewDue);
  } else {
    banner.hidden = true;
  }
}

function buildSummaryText() {
  const code = currentLang();
  const t = messages[code];
  const res = calculateRentCap(state);
  return t.summaryTemplate
    .replaceAll('{current}', fmtAedFromFils(res.currentFils, code))
    .replaceAll('{index}', fmtAedFromFils(res.indexFils, code))
    .replaceAll('{belowPct}', fmtPct(res.belowPct, 1))
    .replaceAll('{indexCap}', String(res.indexCapPct))
    .replaceAll('{effCap}', String(res.effectiveCapPct))
    .replaceAll('{maxRent}', fmtAedFromFils(res.maxAllowedFils, code))
    .replaceAll('{monthly}', fmtAedFromFils(res.monthlyFils, code))
    .replaceAll('{proposed}', res.proposedFils > 0 ? fmtAedFromFils(res.proposedFils, code) : '—')
    .replaceAll('{expiry}', res.config.leaseExpiry || '—')
    .replaceAll('{reqDays}', String(res.requiredNoticeDays))
    .replaceAll('{deadline}', res.deadlineIso || '—');
}

function translate() {
  const code = currentLang();
  const t = messages[code];
  document.documentElement.lang = code;
  document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
  document.title = t.appTitle;
  language.options[0].textContent = t.auto;
  language.value = choice || 'auto';
  for (const id of ['language', 'help', 'close']) {
    const node = el(id);
    if (node) node.setAttribute('aria-label', t[id]);
  }
  el('proposedRent').setAttribute('placeholder', t.proposedPlaceholder);
  for (const node of document.querySelectorAll('[data-text]')) {
    const key = node.dataset.text;
    if (Object.hasOwn(t, key)) node.textContent = t[key];
  }
  const moreApps = el('moreApps');
  if (moreApps) moreApps.setAttribute('aria-label', t.moreAppsAria);
  const fb = el('feedback');
  if (fb) {
    const ver = typeof RELEASE === 'string' ? RELEASE : '';
    const params = new URLSearchParams({ app: 'ae-rera-rent', v: ver, lang: code });
    fb.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
  }
  renderResults();
}

function updateAndRender(nextPartial) {
  state = normalizeState({ ...state, ...nextPartial });
  saveState();
  renderResults();
  for (const btn of document.querySelectorAll('[data-cur-preset]')) {
    btn.classList.toggle('is-active', Number(btn.dataset.curPreset) === state.currentRent);
  }
  for (const btn of document.querySelectorAll('[data-idx-preset]')) {
    btn.classList.toggle('is-active', Number(btn.dataset.idxPreset) === state.marketIndexAvg);
  }
}

language.onchange = () => {
  choice = matchLanguage(language.value);
  try {
    if (choice) localStorage.setItem(storageKey, choice);
    else localStorage.removeItem(storageKey);
  } catch {}
  if (location.protocol !== 'file:') {
    const url = new URL(location.href);
    url.searchParams.delete('lang');
    history.replaceState(null, '', url);
  }
  translate();
};

window.addEventListener('languagechange', () => {
  if (!choice) translate();
});

el('help').onclick = () => dialog.showModal();

// Mobile tab switching
function switchTab(tab) {
  const isInputs = tab === 'inputs';
  el('tabInputs').setAttribute('aria-selected', String(isInputs));
  el('tabDetails').setAttribute('aria-selected', String(!isInputs));
  el('panelInputs').classList.toggle('is-active', isInputs);
  el('panelDetails').classList.toggle('is-active', !isInputs);
}
el('tabInputs').onclick = () => switchTab('inputs');
el('tabDetails').onclick = () => switchTab('details');

// Live inputs
el('currentRent').oninput = e => updateAndRender({ currentRent: e.target.value || 0 });
el('marketIndexAvg').oninput = e => updateAndRender({ marketIndexAvg: e.target.value || 0 });
el('proposedRent').oninput = e => updateAndRender({ proposedRent: e.target.value || 0 });
el('leaseExpiry').oninput = e => updateAndRender({ leaseExpiry: e.target.value });
el('noticeSentDate').oninput = e => updateAndRender({ noticeSentDate: e.target.value });

el('clearNoticeBtn').onclick = () => {
  updateAndRender({ noticeSentDate: '' });
  el('noticeSentDate').value = '';
};

el('rentDown').onclick = () => {
  const next = Math.max(0, state.currentRent - 5000);
  updateAndRender({ currentRent: next });
  el('currentRent').value = String(next);
};
el('rentUp').onclick = () => {
  const next = Math.min(MAX_AED, state.currentRent + 5000);
  updateAndRender({ currentRent: next });
  el('currentRent').value = String(next);
};

for (const btn of document.querySelectorAll('[data-cur-preset]')) {
  btn.onclick = () => {
    const val = Number(btn.dataset.curPreset);
    updateAndRender({ currentRent: val });
    el('currentRent').value = String(val);
  };
}
for (const btn of document.querySelectorAll('[data-idx-preset]')) {
  btn.onclick = () => {
    const val = Number(btn.dataset.idxPreset);
    updateAndRender({ marketIndexAvg: val });
    el('marketIndexAvg').value = String(val);
  };
}
for (const btn of document.querySelectorAll('.chq-btn')) {
  btn.onclick = () => {
    const val = Number(btn.dataset.cheques);
    updateAndRender({ cheques: val });
    syncInputsFromState();
  };
}

el('customNoticeEnabled').onchange = e => {
  const enabled = Boolean(e.target.checked);
  el('customDaysWrap').hidden = !enabled;
  updateAndRender({ customNoticeEnabled: enabled });
};
el('customNoticeDays').oninput = e => {
  updateAndRender({ customNoticeDays: e.target.value });
};

el('sampleBtn').onclick = () => {
  undoSnapshot = { ...state };
  state = normalizeState(SAMPLE_STATE);
  saveState();
  syncInputsFromState();
  renderResults();
  showToast(messages[currentLang()].sampleLoaded, { canUndo: true });
};

el('resetBtn').onclick = () => {
  undoSnapshot = { ...state };
  state = normalizeState(RESET_STATE);
  saveState();
  syncInputsFromState();
  renderResults();
  showToast(messages[currentLang()].resetDone, { canUndo: true });
};

if (undoBtn) {
  undoBtn.onclick = () => {
    if (!undoSnapshot) return;
    state = normalizeState(undoSnapshot);
    undoSnapshot = null;
    saveState();
    syncInputsFromState();
    renderResults();
    showToast(messages[currentLang()].undo);
  };
}

el('copySummaryBtn').onclick = async () => {
  const t = messages[currentLang()];
  const ok = await copyText(buildSummaryText());
  showToast(ok ? t.copied : t.copyFailed);
};

el('copyNoticeBtn').onclick = async () => {
  const code = currentLang();
  const t = messages[code];
  const res = calculateRentCap(state);
  const text = `${t.noticeCardTitle}\n` +
    `${t.leaseExpiryLabel}: ${res.config.leaseExpiry}\n` +
    `${t.noticeDeadlineLabel.replaceAll('{days}', String(res.requiredNoticeDays))}: ${res.deadlineIso}\n` +
    `${el('noticeStatusNote').textContent}`;
  const ok = await copyText(text);
  showToast(ok ? t.noticeCopied : t.copyFailed);
};

el('printBtn').onclick = () => window.print();

el('shareBtn').onclick = async () => {
  const code = currentLang();
  const t = messages[code];
  const res = calculateRentCap(state);
  const hash = encodeHash(state);
  const baseUrl = /^https?:$/.test(location.protocol) ? location.origin + location.pathname + hash : '';
  const askInfo = res.proposedFils > 0 ? fmtAedFromFils(res.proposedFils, code) : '—';
  const shareText = t.shareTextTemplate
    .replaceAll('{maxRent}', fmtAedFromFils(res.maxAllowedFils, code))
    .replaceAll('{pct}', String(res.effectiveCapPct))
    .replaceAll('{askInfo}', askInfo)
    .replaceAll('{deadline}', res.deadlineIso || '—');
  const title = document.title;
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share(baseUrl ? { title, text: shareText, url: baseUrl } : { title, text: shareText });
      return;
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }
  const payload = baseUrl ? `${shareText}\n${baseUrl}` : shareText;
  const ok = await copyText(payload);
  showToast(ok ? t.shareCopied : t.shareFailed);
};

syncInputsFromState();
translate();
