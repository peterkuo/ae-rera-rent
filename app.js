'use strict';

const el = id => document.getElementById(id);
const storageKey = 'ae-rera-rent.language';
const stateKey = 'ae-rera-rent.state.v1';
const stateV2Key = 'ae-rera-rent.state.v2';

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

const storageCtrl = CalculatorKit.createRevisionSafeStorage({
  appId: 'ae-rera-rent',
  legacyKey: stateKey,
  v2Key: stateV2Key,
  defaultState: { ...SAMPLE_STATE, schemaVersion: 2 },
  validateV2: validateStateV2,
  transformV1ToV2: migrateStateV1ToV2,
  projectV2ToV1: projectStateV2ToV1
});

function loadInitialState() {
  try {
    const fromHash = typeof location !== 'undefined' ? decodeHash(location.hash) : null;
    if (fromHash) return fromHash;
  } catch {}
  const loaded = storageCtrl.load();
  if (loaded?.state && validateStateV2({ ...loaded.state, schemaVersion: 2 })) {
    const s = loaded.state;
    return normalizeState({
      currentRent: s.currentRent,
      marketIndexAvg: s.marketIndexAvg,
      proposedRent: s.proposedRent,
      cheques: s.cheques,
      customNoticeEnabled: s.customNoticeEnabled,
      customNoticeDays: s.customNoticeDays,
      leaseExpiry: s.leaseExpiry,
      noticeSentDate: s.noticeSentDate
    });
  }
  return normalizeState(SAMPLE_STATE);
}

let state = loadInitialState();
let rawDraft = {
  currentRent: String(state.currentRent),
  marketIndexAvg: String(state.marketIndexAvg),
  proposedRent: state.proposedRent > 0 ? String(state.proposedRent) : '',
  customNoticeDays: String(state.customNoticeDays)
};
let undoSnapshot = null;
let toastTimer = 0;

function saveState() {
  try {
    storageCtrl.save({ ...state, schemaVersion: 2 });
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
  return CalculatorKit.isolateLtr(value, true);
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

function fmtBelowPct(belowPct) {
  for (const bound of [10, 20, 30, 40]) {
    if (belowPct > bound && belowPct < bound + 0.1) {
      const decimals = belowPct < bound + 0.001 ? 4 : 3;
      const fixed = belowPct.toFixed(decimals).replace(/0+$/, '').replace(/\.$/, '');
      if (Number(fixed) <= bound) return belowPct.toFixed(4);
      return fixed;
    }
  }
  return Number(belowPct.toFixed(1)).toString();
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
  rawDraft = {
    currentRent: String(state.currentRent),
    marketIndexAvg: String(state.marketIndexAvg),
    proposedRent: state.proposedRent > 0 ? String(state.proposedRent) : '',
    customNoticeDays: String(state.customNoticeDays)
  };
  el('currentRent').value = rawDraft.currentRent;
  el('marketIndexAvg').value = rawDraft.marketIndexAvg;
  el('proposedRent').value = rawDraft.proposedRent;
  el('leaseExpiry').value = state.leaseExpiry;
  el('noticeSentDate').value = state.noticeSentDate;
  el('customNoticeEnabled').checked = state.customNoticeEnabled;
  el('customNoticeDays').value = rawDraft.customNoticeDays;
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

const fieldWarnings = new Map();
function setFieldValidity(inputId, isInvalid, message) {
  const input = el(inputId);
  if (!input) return;
  const box = input.closest('.input-box');
  if (box) box.classList.toggle('is-invalid', isInvalid);
  input.setAttribute('aria-invalid', String(isInvalid));
  let note = fieldWarnings.get(inputId);
  if (!note && isInvalid && box) {
    note = document.createElement('small');
    note.className = 'field-warning';
    note.setAttribute('role', 'alert');
    note.dataset.fieldWarning = inputId;
    box.after(note);
    fieldWarnings.set(inputId, note);
  }
  if (note) {
    note.hidden = !isInvalid;
    note.textContent = isInvalid ? message : '';
  }
}

function getEffectiveRawInputs() {
  const curInput = el('currentRent');
  const idxInput = el('marketIndexAvg');
  const askInput = el('proposedRent');
  const cndInput = el('customNoticeDays');
  return {
    currentRent: curInput?.validity?.badInput ? '__BAD__' : rawDraft.currentRent,
    marketIndexAvg: idxInput?.validity?.badInput ? '__BAD__' : rawDraft.marketIndexAvg,
    proposedRent: askInput?.validity?.badInput ? '__BAD__' : rawDraft.proposedRent,
    customNoticeDays: cndInput?.validity?.badInput ? '__BAD__' : rawDraft.customNoticeDays
  };
}

function updateNoticeHeadingLabels(days, t) {
  if (days !== 90) {
    el('tabDetails').textContent = t.tabDetailsDyn.replaceAll('{days}', String(days));
    el('bdDeadlineLabel').textContent = t.bdDeadlineDyn.replaceAll('{days}', String(days));
    el('noticeCardTitle').textContent = t.noticeCardTitleDyn.replaceAll('{days}', String(days));
  } else {
    el('tabDetails').textContent = t.tabDetails;
    el('bdDeadlineLabel').textContent = t.bdDeadline;
    el('noticeCardTitle').textContent = t.noticeCardTitle;
  }
}

function renderResults() {
  const code = currentLang();
  const t = messages[code];
  const raw = getEffectiveRawInputs();

  const curOk = parseRentInput(raw.currentRent, { allowZero: false, required: true }).status === 'ok';
  const idxOk = parseRentInput(raw.marketIndexAvg, { allowZero: false, required: true }).status === 'ok';
  const askOk = parseRentInput(raw.proposedRent, { allowZero: true, required: false }).status === 'ok';
  const cndOk = !state.customNoticeEnabled || parseCustomDaysInput(raw.customNoticeDays).status === 'ok';

  setFieldValidity('currentRent', !curOk, t.invalidFieldPositive);
  setFieldValidity('marketIndexAvg', !idxOk, t.invalidFieldPositive);
  setFieldValidity('proposedRent', !askOk, t.invalidFieldProposed);
  setFieldValidity('customNoticeDays', state.customNoticeEnabled && !cndOk, t.invalidFieldCustomDays);

  const res = calculateRentCap({
    ...state,
    currentRent: raw.currentRent,
    marketIndexAvg: raw.marketIndexAvg,
    proposedRent: raw.proposedRent,
    customNoticeDays: state.customNoticeEnabled ? raw.customNoticeDays : state.customNoticeDays
  });

  updateNoticeHeadingLabels(res.requiredNoticeDays, t);

  // Notice check section (always available from dates)
  const deadlineLtr = res.deadlineIso ? ltr(res.deadlineIso) : '—';
  el('bdDeadlineVal').textContent = res.deadlineIso || '—';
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

  // Cross-year reviewDue yellow banner (R130) — warn only, never lock calculation
  const banner = el('lawReviewBanner');
  if (isLawReviewDue()) {
    banner.hidden = false;
    banner.textContent = t.lawReviewWarn.replaceAll('{reviewDue}', LAW_META.reviewDue);
  } else {
    banner.hidden = true;
  }

  // Retract derived outputs cleanly on invalid/missing/non-positive inputs (AE-RERA-RENT-P1-001)
  const shareBtn = el('shareBtn');
  const copySummaryBtn = el('copySummaryBtn');
  const printBtn = el('printBtn');
  const heroRent = el('heroRent');
  const badge = el('capBadge');
  const verdictEl = el('proposedVerdict');
  const verdictText = el('proposedVerdictText');
  const list = el('chequeList');

  if (!res.actionsAllowed) {
    heroRent.textContent = '—';
    heroRent.classList.add('is-retracted');
    el('heroSub').textContent = t.invalidRentSub;
    badge.classList.remove('is-warn');
    badge.classList.add('is-blocked');
    badge.textContent = '—';

    verdictEl.classList.remove('is-ok', 'is-neutral');
    verdictEl.classList.add('is-over');
    if (res.errorField === 'customNoticeDays') verdictText.textContent = t.invalidCustomDaysVerdict;
    else if (res.errorField === 'proposedRent') verdictText.textContent = t.invalidProposedVerdict;
    else verdictText.textContent = t.invalidRentVerdict;

    el('bdBelowVal').textContent = '—';
    el('bdCapVal').textContent = '—';
    el('bdChequesVal').textContent = '—';

    list.textContent = '';
    const emptyLi = document.createElement('li');
    emptyLi.className = 'cheque-empty';
    emptyLi.textContent = t.invalidChequesNote;
    list.append(emptyLi);

    for (const item of document.querySelectorAll('#slabStrip .slab-item')) {
      item.classList.remove('is-current');
    }
    el('printInputsSummary').textContent = t.invalidRentSub;

    shareBtn.disabled = true;
    copySummaryBtn.disabled = true;
    printBtn.disabled = true;
    return;
  }

  shareBtn.disabled = false;
  copySummaryBtn.disabled = false;
  printBtn.disabled = false;
  heroRent.classList.remove('is-retracted');

  // Hero metric & cap badge
  heroRent.textContent = fmtAedFromFils(res.maxAllowedFils, code);
  if (res.effectiveCapPct > 0) {
    el('heroSub').textContent = t.heroSub
      .replaceAll('{delta}', fmtSignedAedFromFils(res.maxIncreaseFils, code))
      .replaceAll('{pct}', String(res.effectiveCapPct))
      .replaceAll('{monthly}', fmtAedFromFils(res.monthlyFils, code));
  } else {
    el('heroSub').textContent = t.heroZeroSub;
  }

  badge.classList.remove('is-warn', 'is-blocked');
  if (res.noticeBlocksIncrease) {
    badge.textContent = t.heroCapBlockedPill;
    badge.classList.add('is-blocked');
  } else {
    badge.textContent = t.heroCapPill.replaceAll('{pct}', String(res.indexCapPct));
    if (res.indexCapPct >= 15) badge.classList.add('is-warn');
  }

  // Proposed rent verdict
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
  el('bdBelowVal').textContent = fmtBelowPct(res.belowPct) + '%';
  el('bdCapVal').textContent = res.noticeBlocksIncrease
    ? `0% (${res.indexCapPct}%)`
    : `${res.indexCapPct}%`;
  const firstCheque = res.chequeScheduleFils[0] ?? res.maxAllowedFils;
  el('bdChequesVal').textContent = t.chequesFmt
    .replaceAll('{n}', ltr(res.config.cheques))
    .replaceAll('{amt}', fmtAedFromFils(firstCheque, code));

  // Cheque split list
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
}

function buildSummaryText() {
  const code = currentLang();
  const t = messages[code];
  const res = calculateRentCap(state);
  if (!res.actionsAllowed) return t.invalidRentVerdict;
  return t.summaryTemplate
    .replaceAll('{current}', fmtAedFromFils(res.currentFils, code))
    .replaceAll('{index}', fmtAedFromFils(res.indexFils, code))
    .replaceAll('{belowPct}', fmtBelowPct(res.belowPct))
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

function updatePresetsActive() {
  for (const btn of document.querySelectorAll('[data-cur-preset]')) {
    btn.classList.toggle('is-active', Number(btn.dataset.curPreset) === state.currentRent && rawDraft.currentRent === String(state.currentRent));
  }
  for (const btn of document.querySelectorAll('[data-idx-preset]')) {
    btn.classList.toggle('is-active', Number(btn.dataset.idxPreset) === state.marketIndexAvg && rawDraft.marketIndexAvg === String(state.marketIndexAvg));
  }
}

function updateAndRender(nextPartial, draftOverrides = null) {
  if (draftOverrides) {
    rawDraft = { ...rawDraft, ...draftOverrides };
  }
  const curDraftCheck = parseRentInput(rawDraft.currentRent, { allowZero: false, required: true });
  const idxDraftCheck = parseRentInput(rawDraft.marketIndexAvg, { allowZero: false, required: true });
  const askDraftCheck = parseRentInput(rawDraft.proposedRent, { allowZero: true, required: false });
  const nextCustomEnabled = Object.hasOwn(nextPartial, 'customNoticeEnabled')
    ? Boolean(nextPartial.customNoticeEnabled)
    : state.customNoticeEnabled;
  const cndDraftCheck = parseCustomDaysInput(rawDraft.customNoticeDays);

  const canPersist =
    curDraftCheck.status === 'ok' &&
    idxDraftCheck.status === 'ok' &&
    askDraftCheck.status === 'ok' &&
    (!nextCustomEnabled || cndDraftCheck.status === 'ok');

  if (canPersist) {
    state = normalizeState({
      ...state,
      ...nextPartial,
      currentRent: curDraftCheck.value,
      marketIndexAvg: idxDraftCheck.value,
      proposedRent: askDraftCheck.value,
      customNoticeDays: cndDraftCheck.status === 'ok' ? Number(cndDraftCheck.value) : state.customNoticeDays
    });
    saveState();
  } else {
    state = normalizeState({
      ...state,
      ...Object.fromEntries(
        Object.entries(nextPartial).filter(([k]) => !['currentRent', 'marketIndexAvg', 'proposedRent', 'customNoticeDays'].includes(k))
      )
    });
  }
  renderResults();
  updatePresetsActive();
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

// Live inputs (keep raw user text so empty/negative/invalid inputs retract cleanly)
el('currentRent').oninput = e => updateAndRender({}, { currentRent: e.target.value });
el('marketIndexAvg').oninput = e => updateAndRender({}, { marketIndexAvg: e.target.value });
el('proposedRent').oninput = e => updateAndRender({}, { proposedRent: e.target.value });
el('leaseExpiry').oninput = e => updateAndRender({ leaseExpiry: e.target.value });
el('noticeSentDate').oninput = e => updateAndRender({ noticeSentDate: e.target.value });

el('clearNoticeBtn').onclick = () => {
  updateAndRender({ noticeSentDate: '' });
  el('noticeSentDate').value = '';
};

el('rentDown').onclick = () => {
  const parsed = parseRentInput(rawDraft.currentRent, { allowZero: false, required: true });
  const base = parsed.status === 'ok' ? parsed.value : state.currentRent;
  const next = Math.max(1, base - 5000);
  el('currentRent').value = String(next);
  updateAndRender({ currentRent: next }, { currentRent: String(next) });
};
el('rentUp').onclick = () => {
  const parsed = parseRentInput(rawDraft.currentRent, { allowZero: false, required: true });
  const base = parsed.status === 'ok' ? parsed.value : state.currentRent;
  const next = Math.min(MAX_AED, base + 5000);
  el('currentRent').value = String(next);
  updateAndRender({ currentRent: next }, { currentRent: String(next) });
};

for (const btn of document.querySelectorAll('[data-cur-preset]')) {
  btn.onclick = () => {
    const val = Number(btn.dataset.curPreset);
    el('currentRent').value = String(val);
    updateAndRender({ currentRent: val }, { currentRent: String(val) });
  };
}
for (const btn of document.querySelectorAll('[data-idx-preset]')) {
  btn.onclick = () => {
    const val = Number(btn.dataset.idxPreset);
    el('marketIndexAvg').value = String(val);
    updateAndRender({ marketIndexAvg: val }, { marketIndexAvg: String(val) });
  };
}
for (const btn of document.querySelectorAll('.chq-btn')) {
  btn.onclick = () => {
    const val = Number(btn.dataset.cheques);
    updateAndRender({ cheques: val });
    for (const b of document.querySelectorAll('.chq-btn')) {
      b.setAttribute('aria-pressed', String(Number(b.dataset.cheques) === state.cheques));
    }
  };
}

el('customNoticeEnabled').onchange = e => {
  const enabled = Boolean(e.target.checked);
  el('customDaysWrap').hidden = !enabled;
  updateAndRender({ customNoticeEnabled: enabled });
};
el('customNoticeDays').oninput = e => {
  updateAndRender({}, { customNoticeDays: e.target.value });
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
  const title = res.requiredNoticeDays !== 90
    ? t.noticeCardTitleDyn.replaceAll('{days}', String(res.requiredNoticeDays))
    : t.noticeCardTitle;
  const text = `${title}\n` +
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
  if (!res.actionsAllowed) {
    showToast(t.invalidRentSub);
    return;
  }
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

;(() => {
  const b = typeof document !== 'undefined' && document.getElementById('helpShareApp');
  if (!b || b.dataset.boundShareApp) return;
  b.dataset.boundShareApp = '1';
  b.addEventListener('click', async () => {
    const u = (location.protocol === 'http:' || location.protocol === 'https:') ? (location.origin + location.pathname) : location.href;
    const title = document.title || '';
    try {
      if (navigator.share) { await navigator.share({ title, url: u }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(u); } catch { window.prompt('URL', u); }
  });
})();
