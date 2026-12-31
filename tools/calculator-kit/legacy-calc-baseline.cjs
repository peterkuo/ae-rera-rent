'use strict';

// Dubai RERA Rent Increase Index (Decree No. 43 of 2013) &
// 90-Day Written Notice Engine (Law No. 26 of 2007 as amended by Law No. 33 of 2008, Art. 14).
// All monetary amounts computed in integer fils (1 AED = 100 fils) for zero-tail precision.
// All date arithmetic uses Date.UTC() to avoid DST +/- 1 day drift.

const LAW_META = Object.freeze({
  region: 'AE',
  taxYear: '2025-2026',
  effectiveFrom: '2013-12-21',
  reviewDue: '2027-06-30',
  authority: 'Dubai Land Department (DLD) / RERA',
  officialUrl: 'https://dubailand.gov.ae/en/eservices/rental-index/'
});

const MAX_AED = 100_000_000;
const MS_PER_DAY = 86_400_000;
const DEFAULT_NOTICE_DAYS = 90;
const CHEQUE_OPTIONS = Object.freeze([1, 2, 4, 6, 12]);

const RENT_SLABS = Object.freeze([
  Object.freeze({ id: 'slab0', minBelowExclusive: -Infinity, maxBelowInclusive: 10, capPct: 0, labelKey: 'slab0Range' }),
  Object.freeze({ id: 'slab1', minBelowExclusive: 10, maxBelowInclusive: 20, capPct: 5, labelKey: 'slab1Range' }),
  Object.freeze({ id: 'slab2', minBelowExclusive: 20, maxBelowInclusive: 30, capPct: 10, labelKey: 'slab2Range' }),
  Object.freeze({ id: 'slab3', minBelowExclusive: 30, maxBelowInclusive: 40, capPct: 15, labelKey: 'slab3Range' }),
  Object.freeze({ id: 'slab4', minBelowExclusive: 40, maxBelowInclusive: Infinity, capPct: 20, labelKey: 'slab4Range' })
]);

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
  return Math.round(fils) / 100;
}

function parseIsoUtc(dateStr) {
  if (typeof dateStr !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const ms = Date.UTC(y, mo - 1, d);
  const dt = new Date(ms);
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() + 1 !== mo || dt.getUTCDate() !== d) {
    return null;
  }
  return ms;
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
  const cleanTotal = Math.max(0, Math.round(totalFils));
  const base = Math.floor(cleanTotal / n);
  const rem = cleanTotal - base * n;
  const items = [];
  for (let i = 0; i < n; i++) {
    items.push(i < rem ? base + 1 : base);
  }
  return items;
}

function calculateRentCap(rawInput = {}, now = new Date()) {
  const cfg = normalizeState(rawInput);
  const currentFils = toFils(cfg.currentRent, 0);
  const indexFils = toFils(cfg.marketIndexAvg, 0);
  const proposedFils = toFils(cfg.proposedRent, 0);

  let belowPct = 0;
  let gapFils = 0;
  if (indexFils > 0 && currentFils < indexFils) {
    gapFils = indexFils - currentFils;
    belowPct = (gapFils / indexFils) * 100;
  }

  const slab = findSlab(belowPct);
  const indexCapPct = slab.capPct;

  // 90-day statutory written notice (Law 33/2008 Art. 14) via Date.UTC
  const requiredNoticeDays = normalizeNoticeDays(cfg.customNoticeDays, cfg.customNoticeEnabled);
  const expiryMs = parseIsoUtc(cfg.leaseExpiry);
  const noticeMs = parseIsoUtc(cfg.noticeSentDate);
  const todayMs = parseIsoUtc(todayIsoUtc(now));

  let deadlineIso = '';
  let daysToDeadline = null;
  let daysToExpiry = null;
  let noticeStatus = 'pending'; // 'pending' | 'timely' | 'late' | 'after-expiry'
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

  const noticeBlocksIncrease = noticeStatus === 'late' || noticeStatus === 'after-expiry';
  const effectiveCapPct = noticeBlocksIncrease ? 0 : indexCapPct;

  const indexMaxIncreaseFils = Math.round((currentFils * indexCapPct) / 100);
  const indexMaxAllowedFils = currentFils + indexMaxIncreaseFils;

  const maxIncreaseFils = Math.round((currentFils * effectiveCapPct) / 100);
  const maxAllowedFils = currentFils + maxIncreaseFils;
  const monthlyFils = Math.round(maxAllowedFils / 12);

  const chequeScheduleFils = splitChequesFils(maxAllowedFils, cfg.cheques);

  let proposedIncreaseFils = 0;
  let proposedIncreasePct = 0;
  let overCapFils = 0;
  let proposedStatus = 'none'; // 'none' | 'within' | 'over' | 'decrease'
  if (proposedFils > 0) {
    proposedIncreaseFils = proposedFils - currentFils;
    proposedIncreasePct = currentFils > 0 ? (proposedIncreaseFils / currentFils) * 100 : 0;
    overCapFils = proposedFils - maxAllowedFils;
    if (overCapFils > 0) proposedStatus = 'over';
    else if (proposedFils < currentFils) proposedStatus = 'decrease';
    else proposedStatus = 'within';
  }

  return {
    config: cfg,
    currentFils,
    indexFils,
    proposedFils,
    gapFils,
    belowPct,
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
  params.set('cur', String(clampAed(cfg.currentRent, 90_000)));
  params.set('idx', String(clampAed(cfg.marketIndexAvg, 115_000)));
  if (clampAed(cfg.proposedRent, 0) > 0) params.set('ask', String(clampAed(cfg.proposedRent, 0)));
  params.set('chq', String(normalizeCheques(cfg.cheques)));
  if (cfg.leaseExpiry) params.set('exp', cfg.leaseExpiry);
  if (cfg.noticeSentDate) params.set('ntc', cfg.noticeSentDate);
  if (cfg.customNoticeEnabled) {
    params.set('cnd', String(normalizeNoticeDays(cfg.customNoticeDays, true)));
  }
  return '#' + params.toString();
}

function decodeHash(hashStr) {
  if (typeof hashStr !== 'string' || !hashStr.startsWith('#') || hashStr.length < 2) return null;
  const params = new URLSearchParams(hashStr.slice(1));
  if (!params.has('cur') && !params.has('idx')) return null;
  const out = {};
  if (params.has('cur')) out.currentRent = clampAed(params.get('cur'), 90_000);
  if (params.has('idx')) out.marketIndexAvg = clampAed(params.get('idx'), 115_000);
  if (params.has('ask')) out.proposedRent = clampAed(params.get('ask'), 0);
  else out.proposedRent = 0;
  if (params.has('chq')) out.cheques = normalizeCheques(params.get('chq'));
  if (params.has('exp') && parseIsoUtc(params.get('exp')) !== null) out.leaseExpiry = params.get('exp');
  if (params.has('ntc') && parseIsoUtc(params.get('ntc')) !== null) out.noticeSentDate = params.get('ntc');
  if (params.has('cnd')) {
    out.customNoticeEnabled = true;
    out.customNoticeDays = normalizeNoticeDays(params.get('cnd'), true);
  }
  return normalizeState(out);
}

if (typeof module !== 'undefined') {
  module.exports = {
    LAW_META,
    MAX_AED,
    DEFAULT_NOTICE_DAYS,
    CHEQUE_OPTIONS,
    RENT_SLABS,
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
    decodeHash
  };
}
