'use strict';

// Dubai RERA Rent Increase Index (Decree No. 43 of 2013) &
// 90-Day Written Notice Engine (Law No. 26 of 2007 as amended by Law No. 33 of 2008, Art. 14).
// Deterministic core powered by self-contained calculator-kit (BigInt fils, exact cross-multiplication,
// zero IEEE-754 threshold drift). Date arithmetic uses Date.UTC() to avoid DST +/- 1 day drift.

const _kit = typeof CalculatorKit !== 'undefined'
  ? CalculatorKit
  : (typeof require === 'function' ? require('./calc-kit.js') : null);
const _descriptor = typeof CalculatorDescriptor !== 'undefined'
  ? CalculatorDescriptor
  : (typeof require === 'function' ? require('./calc-descriptor.js') : null);

if (!_kit || !_descriptor) {
  throw new Error('calculator-kit runtime or descriptor not loaded before calc.js');
}

const _engine = _kit.createCalculatorEngine(_descriptor);
const ENGINE_VERSION = _kit.ENGINE_VERSION;
const CALCULATOR_DESCRIPTOR = _descriptor;

const LAW_META = Object.freeze({
  region: _descriptor.LAW_META.region,
  taxYear: _descriptor.LAW_META.taxYear,
  effectiveFrom: _descriptor.LAW_META.effectiveFrom,
  reviewDue: _descriptor.LAW_META.reviewDue,
  authority: _descriptor.LAW_META.authority,
  officialUrl: _descriptor.LAW_META.officialUrl
});

const MAX_AED = 100_000_000;
const MAX_FILS = 10_000_000_000n;
const MS_PER_DAY = 86_400_000;
const DEFAULT_NOTICE_DAYS = 90;
const CHEQUE_OPTIONS = Object.freeze([1, 2, 4, 6, 12]);
const SHARE_KEYS = Object.freeze(['cur', 'idx', 'ask', 'chq', 'exp', 'ntc', 'cnd']);

const RENT_SLABS = Object.freeze([
  Object.freeze({ id: 'slab0', minBelowExclusive: -Infinity, maxBelowInclusive: 10, capPct: 0, labelKey: 'slab0Range' }),
  Object.freeze({ id: 'slab1', minBelowExclusive: 10, maxBelowInclusive: 20, capPct: 5, labelKey: 'slab1Range' }),
  Object.freeze({ id: 'slab2', minBelowExclusive: 20, maxBelowInclusive: 30, capPct: 10, labelKey: 'slab2Range' }),
  Object.freeze({ id: 'slab3', minBelowExclusive: 30, maxBelowInclusive: 40, capPct: 15, labelKey: 'slab3Range' }),
  Object.freeze({ id: 'slab4', minBelowExclusive: 40, maxBelowInclusive: Infinity, capPct: 20, labelKey: 'slab4Range' })
]);

function parseRentInput(raw, { allowZero = false, required = true } = {}) {
  if (raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === '')) {
    if (!required) {
      return { status: 'ok', value: 0, minor: 0n, text: '0', reason: null };
    }
    return { status: 'missing', value: null, minor: null, text: '', reason: 'empty' };
  }
  let str;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) {
      return { status: 'invalid', value: null, minor: null, text: String(raw), reason: 'non-finite' };
    }
    str = String(raw);
  } else if (typeof raw === 'bigint') {
    str = raw.toString();
  } else {
    str = String(raw);
  }
  const parsed = _kit.parseStrictInputNumber(str, {
    digits: 2,
    decimal: '.',
    group: ',',
    allowGrouping: true,
    signed: false,
    min: allowZero ? 0n : 1n,
    max: MAX_FILS
  });
  if (parsed.status !== 'ok') {
    return { status: parsed.status, value: null, minor: null, text: str.trim(), reason: parsed.reason };
  }
  return {
    status: 'ok',
    value: Number(parsed.value) / 100,
    minor: parsed.value,
    text: _kit.formatMinorToDecimalString(parsed.value, 2, '.'),
    reason: null
  };
}

function parseCustomDaysInput(raw) {
  const str = typeof raw === 'number' ? String(raw) : String(raw ?? '');
  return _kit.parseStrictInputNumber(str, {
    digits: 0,
    decimal: '.',
    group: ',',
    allowGrouping: false,
    signed: false,
    min: 1n,
    max: 365n
  });
}

function clampAed(value, fallback = 0) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  const clamped = Math.min(MAX_AED, Math.max(0, num));
  return Math.round(clamped * 100) / 100;
}

function toFils(aed, fallback = 0) {
  const clean = clampAed(aed, fallback);
  return Math.round(clean * 100);
}

function fromFils(fils) {
  return Math.round(Number(fils)) / 100;
}

function parseIsoUtc(dateStr) {
  const res = _kit.parseStrictIsoDate(typeof dateStr === 'string' ? dateStr.trim() : '');
  if (res.status !== 'ok') return null;
  return Date.UTC(res.value.year, res.value.month - 1, res.value.day);
}

function formatIsoUtc(utcMs) {
  if (!Number.isFinite(utcMs)) return '';
  const dt = new Date(utcMs);
  const y = String(dt.getUTCFullYear()).padStart(4, '0');
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function todayIsoUtc(now = new Date()) {
  if (typeof now === 'string' && parseIsoUtc(now) !== null) return now.trim();
  const dt = now instanceof Date && Number.isFinite(now.getTime()) ? now : new Date();
  return formatIsoUtc(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate()));
}

function isLawReviewDue(now = new Date()) {
  const today = todayIsoUtc(now);
  return today > LAW_META.reviewDue;
}

function defaultExpiryIso(now = new Date()) {
  const dt = now instanceof Date && Number.isFinite(now.getTime()) ? now : new Date();
  const targetMs = Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate()) + 150 * MS_PER_DAY;
  return formatIsoUtc(targetMs);
}

function normalizeCheques(val) {
  const n = Number(val);
  return CHEQUE_OPTIONS.includes(n) ? n : 4;
}

function normalizeNoticeDays(val, useCustom) {
  if (!useCustom) return DEFAULT_NOTICE_DAYS;
  const n = Math.round(Number(val));
  if (!Number.isFinite(n)) return DEFAULT_NOTICE_DAYS;
  return Math.min(365, Math.max(1, n));
}

function normalizeState(input = {}) {
  const currentRent = clampAed(input.currentRent, 90_000);
  const marketIndexAvg = clampAed(input.marketIndexAvg, 115_000);
  const proposedRent = clampAed(input.proposedRent, 110_000);
  const cheques = normalizeCheques(input.cheques);
  const customNoticeEnabled = Boolean(input.customNoticeEnabled);
  const customNoticeDays = normalizeNoticeDays(input.customNoticeDays, true);
  const leaseExpiry = parseIsoUtc(input.leaseExpiry) !== null ? input.leaseExpiry.trim() : defaultExpiryIso();
  const noticeSentDate = parseIsoUtc(input.noticeSentDate) !== null ? input.noticeSentDate.trim() : '';
  return {
    currentRent,
    marketIndexAvg,
    proposedRent,
    cheques,
    customNoticeEnabled,
    customNoticeDays,
    leaseExpiry,
    noticeSentDate
  };
}

function findSlab(belowPct) {
  if (!Number.isFinite(belowPct) || belowPct <= 10) return RENT_SLABS[0];
  if (belowPct <= 20) return RENT_SLABS[1];
  if (belowPct <= 30) return RENT_SLABS[2];
  if (belowPct <= 40) return RENT_SLABS[3];
  return RENT_SLABS[4];
}

function splitChequesFils(totalFils, count) {
  const n = normalizeCheques(count);
  const cleanTotal = Math.max(0, Math.round(Number(totalFils)));
  const base = Math.floor(cleanTotal / n);
  const rem = cleanTotal - base * n;
  const items = [];
  for (let i = 0; i < n; i++) {
    items.push(i < rem ? base + 1 : base);
  }
  return items;
}

function expandChequesFromBigInt(baseBig, remBig, count) {
  const base = Number(baseBig);
  const rem = Number(remBig);
  const items = [];
  for (let i = 0; i < count; i++) {
    items.push(i < rem ? base + 1 : base);
  }
  return items;
}

function calculateRentCap(rawInput = {}, now = new Date()) {
  const input = rawInput && typeof rawInput === 'object' ? rawInput : {};
  const customNoticeEnabled = Boolean(input.customNoticeEnabled);
  const cheques = normalizeCheques(input.cheques);
  const leaseExpiry = parseIsoUtc(input.leaseExpiry) !== null
    ? String(input.leaseExpiry).trim()
    : defaultExpiryIso(now);
  const rawNoticeSent = typeof input.noticeSentDate === 'string' ? input.noticeSentDate.trim() : '';
  const noticeSentValid = rawNoticeSent !== '' && parseIsoUtc(rawNoticeSent) !== null;
  const noticeSentDate = noticeSentValid ? rawNoticeSent : '';

  const curRaw = Object.hasOwn(input, 'currentRent') ? input.currentRent : 90_000;
  const idxRaw = Object.hasOwn(input, 'marketIndexAvg') ? input.marketIndexAvg : 115_000;
  const askRaw = Object.hasOwn(input, 'proposedRent') ? input.proposedRent : 0;
  const cndRaw = Object.hasOwn(input, 'customNoticeDays') ? input.customNoticeDays : DEFAULT_NOTICE_DAYS;

  const curParsed = parseRentInput(curRaw, { allowZero: false, required: true });
  const idxParsed = parseRentInput(idxRaw, { allowZero: false, required: true });
  const askParsed = parseRentInput(askRaw, { allowZero: true, required: false });
  const cndParsed = customNoticeEnabled ? parseCustomDaysInput(cndRaw) : { status: 'ok', value: 90n, reason: null };

  const requiredNoticeDays = customNoticeEnabled && cndParsed.status === 'ok'
    ? Number(cndParsed.value)
    : DEFAULT_NOTICE_DAYS;

  const expiryMs = parseIsoUtc(leaseExpiry);
  const noticeMs = parseIsoUtc(noticeSentDate);
  const todayMs = parseIsoUtc(todayIsoUtc(now));

  let deadlineIso = '';
  let daysToDeadline = null;
  let daysToExpiry = null;
  let noticeStatus = 'pending';
  let noticeDaysBeforeExpiry = null;

  if (expiryMs !== null) {
    const deadlineMs = expiryMs - requiredNoticeDays * MS_PER_DAY;
    deadlineIso = formatIsoUtc(deadlineMs);
    if (todayMs !== null) {
      daysToDeadline = Math.round((deadlineMs - todayMs) / MS_PER_DAY);
      daysToExpiry = Math.round((expiryMs - todayMs) / MS_PER_DAY);
    }
    if (noticeMs !== null) {
      noticeDaysBeforeExpiry = Math.round((expiryMs - noticeMs) / MS_PER_DAY);
      if (noticeDaysBeforeExpiry < 0) {
        noticeStatus = 'after-expiry';
      } else if (noticeDaysBeforeExpiry < requiredNoticeDays) {
        noticeStatus = 'late';
      } else {
        noticeStatus = 'timely';
      }
    } else if (daysToDeadline !== null && daysToDeadline < 0) {
      noticeStatus = 'window-closed';
    }
  }

  const safeConfig = {
    currentRent: curParsed.status === 'ok' ? curParsed.value : null,
    marketIndexAvg: idxParsed.status === 'ok' ? idxParsed.value : null,
    proposedRent: askParsed.status === 'ok' ? askParsed.value : null,
    cheques,
    customNoticeEnabled,
    customNoticeDays: cndParsed.status === 'ok' ? Number(cndParsed.value) : null,
    leaseExpiry,
    noticeSentDate
  };

  function makeRetracted(field, status, reason) {
    return {
      actionsAllowed: false,
      status,
      errorField: field,
      reason,
      config: safeConfig,
      currentFils: curParsed.status === 'ok' ? Number(curParsed.minor) : null,
      indexFils: idxParsed.status === 'ok' ? Number(idxParsed.minor) : null,
      proposedFils: askParsed.status === 'ok' ? Number(askParsed.minor) : null,
      gapFils: null,
      belowPct: null,
      belowPctBps: null,
      belowPctMilli: null,
      slab: null,
      indexCapPct: null,
      effectiveCapPct: null,
      noticeBlocksIncrease: false,
      indexMaxIncreaseFils: null,
      indexMaxAllowedFils: null,
      maxIncreaseFils: null,
      maxAllowedFils: null,
      monthlyFils: null,
      chequeScheduleFils: [],
      proposedIncreaseFils: null,
      proposedIncreasePct: null,
      overCapFils: null,
      proposedStatus: 'none',
      requiredNoticeDays,
      deadlineIso,
      daysToDeadline,
      daysToExpiry,
      noticeDaysBeforeExpiry,
      noticeStatus
    };
  }

  if (curParsed.status !== 'ok') {
    return makeRetracted('currentRent', curParsed.status, curParsed.reason);
  }
  if (idxParsed.status !== 'ok') {
    return makeRetracted('marketIndexAvg', idxParsed.status, idxParsed.reason);
  }
  if (askParsed.status !== 'ok') {
    return makeRetracted('proposedRent', askParsed.status, askParsed.reason);
  }
  if (customNoticeEnabled && cndParsed.status !== 'ok') {
    return makeRetracted('customNoticeDays', cndParsed.status, cndParsed.reason);
  }

  const engineRes = _engine.evaluate({
    currentAnnualRentAed: curParsed.text,
    reraAverageRentAed: idxParsed.text,
    proposedRentAed: askParsed.text,
    noticeCheckMode: noticeDaysBeforeExpiry !== null ? 'entered' : 'pending',
    noticeDaysBeforeExpiry: noticeDaysBeforeExpiry !== null ? String(noticeDaysBeforeExpiry) : '90',
    customNoticeEnabled,
    customNoticeDays: customNoticeEnabled ? String(cndParsed.value) : '90',
    cheques: String(cheques)
  }, {
    evaluationDate: _descriptor.LAW_META.effectiveFrom,
    now
  });

  if (!engineRes.actionsAllowed) {
    const fieldMap = {
      currentAnnualRentAed: 'currentRent',
      reraAverageRentAed: 'marketIndexAvg',
      proposedRentAed: 'proposedRent',
      customNoticeDays: 'customNoticeDays'
    };
    return makeRetracted(fieldMap[engineRes.errorField] || engineRes.errorField, engineRes.status, engineRes.reason);
  }

  const out = engineRes.snapshot.outputs;
  const currentFils = Number(out.currentFils);
  const indexFils = Number(out.indexFils);
  const proposedFils = Number(out.proposedFils);
  const gapFils = Number(out.gapFils);
  const belowPct = indexFils > 0 && gapFils > 0 ? (gapFils / indexFils) * 100 : 0;
  const belowPctBps = Number(out.belowPctBps);
  const belowPctMilli = Number(out.belowPctMilli);
  const slabIdx = Number(out.slabIndex);
  const slab = RENT_SLABS[slabIdx] || RENT_SLABS[0];
  const indexCapPct = Number(out.indexCapPct);
  const effectiveCapPct = Number(out.effectiveCapPct);
  const noticeBlocksIncrease = Boolean(out.noticeBlocksIncrease);
  const indexMaxIncreaseFils = Number(out.indexMaxIncreaseFils);
  const indexMaxAllowedFils = Number(out.indexMaxAllowedFils);
  const maxIncreaseFils = Number(out.maxIncreaseFils);
  const maxAllowedFils = Number(out.maxNewRentFils);
  const monthlyFils = Number(out.monthlyFils);
  const chequeCount = Number(out.chequeCount);
  const chequeScheduleFils = expandChequesFromBigInt(out.chequeBaseFils, out.chequeRemainderFils, chequeCount);
  const proposedIncreaseFils = Number(out.proposedIncreaseFils);
  const proposedIncreasePct = proposedFils > 0 && currentFils > 0 ? (proposedIncreaseFils / currentFils) * 100 : 0;
  const overCapFils = Number(out.overCapFils);

  let proposedStatus = 'none';
  if (proposedFils > 0) {
    if (out.isOverCap) proposedStatus = 'over';
    else if (out.isProposedDecrease) proposedStatus = 'decrease';
    else proposedStatus = 'within';
  }

  return {
    actionsAllowed: true,
    status: 'ok',
    errorField: null,
    reason: null,
    ruleSetId: engineRes.ruleSetId,
    engineVersion: ENGINE_VERSION,
    config: safeConfig,
    currentFils,
    indexFils,
    proposedFils,
    gapFils,
    belowPct,
    belowPctBps,
    belowPctMilli,
    slab,
    indexCapPct,
    effectiveCapPct,
    noticeBlocksIncrease,
    indexMaxIncreaseFils,
    indexMaxAllowedFils,
    maxIncreaseFils,
    maxAllowedFils,
    monthlyFils,
    chequeScheduleFils,
    proposedIncreaseFils,
    proposedIncreasePct,
    overCapFils,
    proposedStatus,
    requiredNoticeDays,
    deadlineIso,
    daysToDeadline,
    daysToExpiry,
    noticeDaysBeforeExpiry,
    noticeStatus
  };
}

function encodeHash(cfg) {
  const params = new URLSearchParams();
  const cur = parseRentInput(cfg.currentRent, { allowZero: false, required: true });
  const idx = parseRentInput(cfg.marketIndexAvg, { allowZero: false, required: true });
  const ask = parseRentInput(cfg.proposedRent, { allowZero: true, required: false });
  if (cur.status !== 'ok' || idx.status !== 'ok') return '';
  params.set('cur', String(cur.value));
  params.set('idx', String(idx.value));
  if (ask.status === 'ok' && ask.value > 0) params.set('ask', String(ask.value));
  params.set('chq', String(normalizeCheques(cfg.cheques)));
  if (cfg.leaseExpiry && parseIsoUtc(cfg.leaseExpiry) !== null) params.set('exp', cfg.leaseExpiry.trim());
  if (cfg.noticeSentDate && parseIsoUtc(cfg.noticeSentDate) !== null) params.set('ntc', cfg.noticeSentDate.trim());
  if (cfg.customNoticeEnabled) {
    params.set('cnd', String(normalizeNoticeDays(cfg.customNoticeDays, true)));
  }
  return '#' + params.toString();
}

function decodeHash(hashStr) {
  const parsed = _kit.parseStrictScenarioHash(hashStr, SHARE_KEYS);
  if (parsed.status !== 'valid') return null;
  const p = parsed.params;
  if (!Object.hasOwn(p, 'cur') && !Object.hasOwn(p, 'idx')) return null;

  const out = { proposedRent: 0 };
  if (Object.hasOwn(p, 'cur')) {
    const cur = parseRentInput(p.cur, { allowZero: false, required: true });
    if (cur.status !== 'ok') return null;
    out.currentRent = cur.value;
  }
  if (Object.hasOwn(p, 'idx')) {
    const idx = parseRentInput(p.idx, { allowZero: false, required: true });
    if (idx.status !== 'ok') return null;
    out.marketIndexAvg = idx.value;
  }
  if (Object.hasOwn(p, 'ask')) {
    const ask = parseRentInput(p.ask, { allowZero: true, required: false });
    if (ask.status !== 'ok') return null;
    out.proposedRent = ask.value;
  }
  if (Object.hasOwn(p, 'chq')) {
    const chqNum = Number(p.chq);
    if (!CHEQUE_OPTIONS.includes(chqNum)) return null;
    out.cheques = chqNum;
  }
  if (Object.hasOwn(p, 'exp')) {
    if (parseIsoUtc(p.exp) === null) return null;
    out.leaseExpiry = p.exp;
  }
  if (Object.hasOwn(p, 'ntc')) {
    if (parseIsoUtc(p.ntc) === null) return null;
    out.noticeSentDate = p.ntc;
  }
  if (Object.hasOwn(p, 'cnd')) {
    const cnd = parseCustomDaysInput(p.cnd);
    if (cnd.status !== 'ok') return null;
    out.customNoticeEnabled = true;
    out.customNoticeDays = Number(cnd.value);
  }
  return normalizeState(out);
}

function validateStateV2(s) {
  if (!s || typeof s !== 'object' || Array.isArray(s)) return false;
  if (s.schemaVersion !== 2) return false;
  if (parseRentInput(s.currentRent, { allowZero: false, required: true }).status !== 'ok') return false;
  if (parseRentInput(s.marketIndexAvg, { allowZero: false, required: true }).status !== 'ok') return false;
  if (parseRentInput(s.proposedRent, { allowZero: true, required: false }).status !== 'ok') return false;
  if (!CHEQUE_OPTIONS.includes(Number(s.cheques))) return false;
  if (typeof s.customNoticeEnabled !== 'boolean') return false;
  if (parseCustomDaysInput(s.customNoticeDays).status !== 'ok') return false;
  if (parseIsoUtc(s.leaseExpiry) === null) return false;
  if (typeof s.noticeSentDate !== 'string') return false;
  if (s.noticeSentDate !== '' && parseIsoUtc(s.noticeSentDate) === null) return false;
  return true;
}

function migrateStateV1ToV2(v1) {
  if (!v1 || typeof v1 !== 'object' || Array.isArray(v1)) return null;
  const cur = parseRentInput(v1.currentRent, { allowZero: false, required: true });
  const idx = parseRentInput(v1.marketIndexAvg, { allowZero: false, required: true });
  const ask = parseRentInput(v1.proposedRent, { allowZero: true, required: false });
  if (cur.status !== 'ok' || idx.status !== 'ok' || ask.status !== 'ok') return null;
  const cheques = CHEQUE_OPTIONS.includes(Number(v1.cheques)) ? Number(v1.cheques) : 4;
  const customNoticeEnabled = Boolean(v1.customNoticeEnabled);
  const cnd = parseCustomDaysInput(v1.customNoticeDays ?? DEFAULT_NOTICE_DAYS);
  const customNoticeDays = cnd.status === 'ok' ? Number(cnd.value) : DEFAULT_NOTICE_DAYS;
  const leaseExpiry = parseIsoUtc(v1.leaseExpiry) !== null ? String(v1.leaseExpiry).trim() : defaultExpiryIso();
  const noticeSentDate = typeof v1.noticeSentDate === 'string' && parseIsoUtc(v1.noticeSentDate) !== null
    ? v1.noticeSentDate.trim()
    : '';
  return {
    schemaVersion: 2,
    currentRent: cur.value,
    marketIndexAvg: idx.value,
    proposedRent: ask.value,
    cheques,
    customNoticeEnabled,
    customNoticeDays,
    leaseExpiry,
    noticeSentDate
  };
}

function projectStateV2ToV1(v2) {
  if (!validateStateV2(v2)) return { lossless: false, v1State: null };
  return {
    lossless: true,
    v1State: {
      schemaVersion: 1,
      currentRent: Number(v2.currentRent),
      marketIndexAvg: Number(v2.marketIndexAvg),
      proposedRent: Number(v2.proposedRent || 0),
      cheques: Number(v2.cheques),
      customNoticeEnabled: Boolean(v2.customNoticeEnabled),
      customNoticeDays: Number(v2.customNoticeDays),
      leaseExpiry: v2.leaseExpiry,
      noticeSentDate: v2.noticeSentDate
    }
  };
}

if (typeof module !== 'undefined') {
  module.exports = {
    ENGINE_VERSION,
    CALCULATOR_DESCRIPTOR,
    LAW_META,
    MAX_AED,
    DEFAULT_NOTICE_DAYS,
    CHEQUE_OPTIONS,
    RENT_SLABS,
    parseRentInput,
    parseCustomDaysInput,
    clampAed,
    toFils,
    fromFils,
    parseIsoUtc,
    formatIsoUtc,
    todayIsoUtc,
    isLawReviewDue,
    defaultExpiryIso,
    normalizeCheques,
    normalizeState,
    findSlab,
    splitChequesFils,
    calculateRentCap,
    encodeHash,
    decodeHash,
    validateStateV2,
    migrateStateV1ToV2,
    projectStateV2ToV1
  };
}
