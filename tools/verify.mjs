import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { fixedHTML } from './history.mjs';
import { offlineHTML } from './offline.mjs';
import { isAllowedPreviewFile } from './preview.mjs';
import { validateDirectoryNames } from './directory-names.mjs';

const { messages, detectLanguage } = createRequire(import.meta.url)('../locales.js');
const calc = createRequire(import.meta.url)('../calc.js');
const read = file => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');

test('manual update instructions require a visible update control', () => {
  const page = read('index.html');
  assert.match(page, /id="update"[^>]*hidden[^>]*>[^<]*<\/button>\s*<p data-text="browserUpdates"/);
  assert.match(read('style.css'), /#update\[hidden\]\s*\{\s*display:\s*none/);
  assert.match(page, /id="offline"[\s\S]*?<\/a>\s*<p data-text="downloadHelp"/);
  assert.doesNotMatch(read('offline.html'), /data-text="(?:updates|browserUpdates|downloadHelp)"/);
});

test('(A)-class AE-only ar + en languages, complete labels and primary language fallback', () => {
  assert.deepEqual(Object.keys(messages).sort(), ['ar', 'en']);
  for (const [lang, t] of Object.entries(messages)) {
    assert.equal(detectLanguage([lang]), lang);
    for (const field of Object.keys(messages.en)) assert.ok(t[field]?.trim(), lang + ' ' + field);
    for (const [, field] of read('index.html').matchAll(/data-text="([^"]+)"/g)) assert.ok(t[field], lang + ' ' + field);
  }
  assert.equal(detectLanguage(['ar-AE', 'en-US']), 'ar');
  assert.equal(detectLanguage(['en-GB', 'ar']), 'en');
  assert.equal(detectLanguage(['zh-TW', 'ar']), 'en');
  assert.equal(detectLanguage(['pl-PL', 'ar']), 'en');
  assert.equal(detectLanguage([], 'ar-AE'), 'ar');
});

test('R127/R130: data-region="AE", #language inside dialog, LAW_META and disclaimer 3 elements', () => {
  const page = read('index.html');
  assert.match(page, /<html[^>]*data-region="AE"/);
  const headerHtml = page.match(/<header\b[\s\S]*?<\/header>/)?.[0] || '';
  assert.doesNotMatch(headerHtml, /id="language"/, '#language must not be inside <header>');
  assert.match(page, /<dialog\b[\s\S]*?id="language"[\s\S]*?<\/dialog>/);

  assert.equal(calc.LAW_META.region, 'AE');
  assert.ok(calc.LAW_META.taxYear);
  assert.ok(calc.LAW_META.effectiveFrom);
  assert.ok(calc.LAW_META.reviewDue);
  assert.ok(calc.LAW_META.authority);
  assert.match(calc.LAW_META.officialUrl, /^https:\/\//);
  assert.equal(calc.isLawReviewDue('2026-12-28'), false);
  assert.equal(calc.isLawReviewDue('2028-01-01'), true);
});

test('Dubai Decree 43/2013 5-slab rent cap, zero-fils cheque split, and Date.UTC 90-day notice', () => {
  // Slab 0: <= 10% below avg -> 0%
  const s0 = calc.calculateRentCap({ currentRent: 90_000, marketIndexAvg: 100_000, cheques: 4 });
  assert.equal(s0.belowPct, 10);
  assert.equal(s0.indexCapPct, 0);
  assert.equal(s0.maxAllowedFils, 9_000_000);

  // Slab 1: >10% to 20% below avg -> 5%
  const s1Boundary = calc.calculateRentCap({ currentRent: 89_990, marketIndexAvg: 100_000 });
  assert.equal(s1Boundary.indexCapPct, 5);
  const s1Top = calc.calculateRentCap({ currentRent: 80_000, marketIndexAvg: 100_000 });
  assert.equal(s1Top.belowPct, 20);
  assert.equal(s1Top.indexCapPct, 5);
  assert.equal(s1Top.maxAllowedFils, 8_400_000);

  // Slab 2: 21% to 30% below avg -> 10%
  const s2 = calc.calculateRentCap({ currentRent: 75_000, marketIndexAvg: 100_000, proposedRent: 90_000 });
  assert.equal(s2.indexCapPct, 10);
  assert.equal(s2.maxAllowedFils, 8_250_000);
  assert.equal(s2.proposedStatus, 'over');
  assert.equal(s2.overCapFils, 750_000);

  // Slab 3: 31% to 40% below avg -> 15%
  const s3 = calc.calculateRentCap({ currentRent: 65_000, marketIndexAvg: 100_000 });
  assert.equal(s3.indexCapPct, 15);
  assert.equal(s3.maxAllowedFils, 7_475_000);

  // Slab 4: > 40% below avg -> 20%
  const s4 = calc.calculateRentCap({ currentRent: 55_000, marketIndexAvg: 100_000 });
  assert.equal(s4.indexCapPct, 20);
  assert.equal(s4.maxAllowedFils, 6_600_000);

  // Zero-fils cheque split conservation across odd totals & all cheque counts
  for (const chq of [1, 2, 4, 6, 12]) {
    const res = calc.calculateRentCap({ currentRent: 100_000.01, marketIndexAvg: 100_000, cheques: chq });
    const sum = res.chequeScheduleFils.reduce((a, b) => a + b, 0);
    assert.equal(sum, res.maxAllowedFils);
    assert.equal(res.chequeScheduleFils.length, chq);
  }

  // Date.UTC 90-day written notice across leap year (2028-03-01 minus 90 days = 2027-12-02)
  const timely = calc.calculateRentCap({
    currentRent: 75_000,
    marketIndexAvg: 100_000,
    leaseExpiry: '2028-03-01',
    noticeSentDate: '2027-12-02'
  }, new Date('2027-10-01T00:00:00Z'));
  assert.equal(timely.deadlineIso, '2027-12-02');
  assert.equal(timely.noticeStatus, 'timely');
  assert.equal(timely.effectiveCapPct, 10);

  // Late notice (<90d) blocks enforceable increase to 0%
  const late = calc.calculateRentCap({
    currentRent: 75_000,
    marketIndexAvg: 100_000,
    leaseExpiry: '2028-03-01',
    noticeSentDate: '2027-12-10'
  }, new Date('2027-12-15T00:00:00Z'));
  assert.equal(late.noticeStatus, 'late');
  assert.equal(late.noticeBlocksIncrease, true);
  assert.equal(late.effectiveCapPct, 0);
  assert.equal(late.maxAllowedFils, 7_500_000);

  // Hash round-trip
  const sample = {
    currentRent: 90_000,
    marketIndexAvg: 120_000,
    proposedRent: 105_000,
    cheques: 6,
    leaseExpiry: '2027-08-15',
    noticeSentDate: '2027-05-10',
    customNoticeEnabled: true,
    customNoticeDays: 60
  };
  const decoded = calc.decodeHash(calc.encodeHash(sample));
  assert.deepEqual(decoded, sample);

  // Strict hash rejection (no leading ?, empty segments, duplicates, unknown keys, non-positive rents)
  for (const bad of ['#?cur=90000&idx=100000', '#cur=90000&&idx=100000', '#cur=90000&cur=80000', '#cur=90000&evil=1', '#cur=0&idx=100000', '#cur=90000&idx=-100000']) {
    assert.equal(calc.decodeHash(bad), null, 'Should reject malformed hash: ' + bad);
  }
});

test('calculator-kit adapter: AE-RERA-RENT-P1-001 invalid input retraction, exact boundaries & v1<->v2 migration', () => {
  // Retract on empty, 0, negative, excess decimals, malformed grouping
  for (const bad of ['', '0', 0, -100_000, '-100000', '100000.123', '100,00', '100000001']) {
    const rIdx = calc.calculateRentCap({ currentRent: 90_000, marketIndexAvg: bad, proposedRent: 110_000 });
    assert.equal(rIdx.actionsAllowed, false, 'marketIndexAvg=' + JSON.stringify(bad));
    assert.equal(rIdx.maxAllowedFils, null);
    assert.equal(rIdx.effectiveCapPct, null);
    assert.deepEqual(rIdx.chequeScheduleFils, []);

    const rCur = calc.calculateRentCap({ currentRent: bad, marketIndexAvg: 100_000 });
    assert.equal(rCur.actionsAllowed, false, 'currentRent=' + JSON.stringify(bad));
    assert.equal(rCur.maxAllowedFils, null);
  }

  // Invalid proposed rent retracts safely
  const badAsk = calc.calculateRentCap({ currentRent: 90_000, marketIndexAvg: 100_000, proposedRent: '-5000' });
  assert.equal(badAsk.actionsAllowed, false);
  assert.equal(badAsk.errorField, 'proposedRent');

  // Exact 1-AED Decree 43/2013 slab transitions
  assert.equal(calc.calculateRentCap({ currentRent: 90_000, marketIndexAvg: 100_000 }).indexCapPct, 0);
  assert.equal(calc.calculateRentCap({ currentRent: 90_000, marketIndexAvg: 100_001 }).indexCapPct, 5);
  assert.equal(calc.calculateRentCap({ currentRent: 80_000, marketIndexAvg: 100_000 }).indexCapPct, 5);
  assert.equal(calc.calculateRentCap({ currentRent: 80_000, marketIndexAvg: 100_001 }).indexCapPct, 10);
  assert.equal(calc.calculateRentCap({ currentRent: 70_000, marketIndexAvg: 100_000 }).indexCapPct, 10);
  assert.equal(calc.calculateRentCap({ currentRent: 70_000, marketIndexAvg: 100_001 }).indexCapPct, 15);
  assert.equal(calc.calculateRentCap({ currentRent: 60_000, marketIndexAvg: 100_000 }).indexCapPct, 15);
  assert.equal(calc.calculateRentCap({ currentRent: 60_000, marketIndexAvg: 100_001 }).indexCapPct, 20);

  // Law 33/2008 reviewDue synced to R0 LAW-SPEC.md (2027-01-15)
  assert.equal(calc.LAW_META.reviewDue, '2027-01-15');
  assert.equal(calc.isLawReviewDue('2027-01-15'), false);
  assert.equal(calc.isLawReviewDue('2027-01-16'), true);

  // Lossless v1 -> v2 -> v1 migration round-trip
  const v1 = {
    schemaVersion: 1,
    currentRent: 75_000,
    marketIndexAvg: 100_000,
    proposedRent: 90_000,
    cheques: 6,
    customNoticeEnabled: true,
    customNoticeDays: 60,
    leaseExpiry: '2027-08-15',
    noticeSentDate: '2027-06-16'
  };
  const v2 = calc.migrateStateV1ToV2(v1);
  assert.equal(calc.validateStateV2(v2), true);
  const back = calc.projectStateV2ToV1(v2);
  assert.equal(back.lossless, true);
  assert.deepEqual(back.v1State, v1);
  assert.equal(calc.migrateStateV1ToV2({ ...v1, marketIndexAvg: 0 }), null);
});

test('one portable file with same version and full license', () => {
  const html = read('offline.html');
  assert.equal(html, offlineHTML(), 'Rebuild with node tools/offline.mjs');
  assert.ok(html.includes(read('LICENSE').trimEnd()));
  const release = read('version.js').trim().match(/^const RELEASE = '(v(?:\d{3}|[1-9]\d{3,}))';$/)?.[1];
  assert.ok(release, 'Unrecognized version.js');
  assert.ok(html.includes(read('version.js').trim()));
  const homeUrlRe = /^https:\/\/peterkuo\.github\.io\/webApps\/?$/;
  const feedbackUrlRe = /^https:\/\/peterkuo\.github\.io\/webApps\/feedback\/\?/;
  const staticHtml = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, m => m.slice(0, m.indexOf('>') + 1))
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');
  const badRefs = [];
  for (const m of staticHtml.matchAll(/<([a-zA-Z][\w:-]*)\b([^>]*)>/g)) {
    const tag = m[1].toLowerCase();
    for (const am of m[2].matchAll(/\b(href|src)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gi)) {
      const val = (am[2] ?? am[3] ?? am[4] ?? '').trim();
      if (!val || val.startsWith('#') || val.startsWith('data:') || val.startsWith('blob:')) continue;
      if (tag === 'a' && am[1].toLowerCase() === 'href' && (homeUrlRe.test(val) || feedbackUrlRe.test(val))) continue;
      badRefs.push(`${tag}[${am[1]}=${val}]`);
    }
  }
  assert.deepEqual(badRefs, [], 'Unexpected external/local href or src in offline.html');
  assert.doesNotMatch(staticHtml, /google-site-verification/i);
  assert.doesNotMatch(html, /goatcounter/i);
  assert.match(html, /id="moreApps" href="https:\/\/peterkuo\.github\.io\/webApps\/" target="_blank" rel="noopener noreferrer"/);
  assert.match(html, /id="feedback" href="https:\/\/peterkuo\.github\.io\/webApps\/feedback\/\?app=[^"&]+&amp;lang=en"/);
  const indexHtml = read('index.html');
  const fbVerMatch = /https:\/\/peterkuo\.github\.io\/webApps\/feedback\/\?[^"'<>]*?(?:\?|&amp;|&)v=(v\d{3,})/.exec(indexHtml);
  if (fbVerMatch) assert.equal(fbVerMatch[1], release, 'feedback ?v= must match version.js (R142)');
  assert.match(indexHtml, /<dialog\b[^>]*aria-labelledby="guide"[\s\S]*?id="moreApps"[\s\S]*?<\/dialog>/);
  assert.doesNotMatch(indexHtml.replace(/<dialog\b[\s\S]*?<\/dialog>/, ''), /id="moreApps"|https:\/\/peterkuo\.github\.io\/webApps\//);
  assert.doesNotMatch(read('style.css'), /@import\b|url\(/i);
  assert.match(indexHtml, /href="\.\/offline\.html" download=/);
});

test('keyboard shortcuts trigger the download link', () => {
  let keydown, calls = 0;
  runInNewContext(read('download.js'), { document: {
    addEventListener(type, fn) { if (type === 'keydown') keydown = fn; },
    getElementById(id) { assert.equal(id, 'offline'); return { click() { calls++; } }; }
  } });
  for (const [ctrlKey, metaKey] of [[false, true], [true, false], [false, false]]) {
    keydown({ ctrlKey, metaKey, key: 's', cancelable: true, preventDefault() {} });
  }
  assert.equal(calls, 2);
});

test('cache and home screen assets are local', () => {
  const files = new Set();
  const self = { registration: { scope: 'https://example.org/project/' }, addEventListener() {} };
  runInNewContext(read('sw.js') + '\nfor (const f of files) seen.add(f);',
    { self, seen: files, importScripts() {}, RELEASE: 'test' });
  for (const f of files) assert.ok(f.startsWith('./') && existsSync(f), f);
  for (const [, url] of read('index.html').matchAll(/(?:href|src)="(\.\/[^"]+)"/g)) assert.ok(files.has(url), url);
  const manifest = JSON.parse(read('manifest.webmanifest'));
  assert.equal(manifest.scope, './');
  assert.equal(manifest.start_url, './');
  for (const icon of manifest.icons) assert.ok(files.has(icon.src), icon.src);
});

test('Help distinguishes browser and installed updates from fixed offline files', () => {
  const page = read('index.html');
  const file = read('offline.html');
  assert.match(page, /id="update".*data-text="checkUpdate"/);
  assert.match(page, /id="update"[\s\S]*?data-text="browserUpdates"[\s\S]*?id="offline"[\s\S]*?data-text="downloadHelp"/);
  assert.match(file, /data-text="fixedVersion"/);
  assert.doesNotMatch(file, /data-text="updates"|serviceWorker|location\.reload|id="offline"|id="update"|\bfetch\(/);
  for (const t of Object.values(messages)) {
    for (const key of ['checking', 'latest', 'updated', 'updateFailed', 'checkUpdate']) assert.ok(t[key]?.trim());
    assert.ok(t.updates.includes(t.checkUpdate) && t.downloadHelp.includes('HTML'));
    assert.ok(t.updates && t.browserUpdates && t.updates !== t.browserUpdates && t.fixedVersion.includes('HTML'));
  }
  assert.match(page, /<dialog\b(?:(?!<\/dialog>)[\s\S])*id="update"/);
});

test('a download keeps the blank HTML for the displayed release', async () => {
  const file = read('offline.html');
  for (const match of [true, false]) {
    const link = { href: './offline.html' };
    const urls = [];
    runInNewContext(read('version.js') + '\n' + read('download.js'), {
      document: { getElementById: () => link, addEventListener() {} },
      installedMode: true, window: { caches: {} }, navigator: { serviceWorker: { ready: Promise.resolve({ scope: 'https://example.org/app/' }) } },
      caches: { match: async (url, options) => {
        assert.equal(options.cacheName, 'webapp:https://example.org/app/:manual');
        return new Response(match ? file : file.replace(read('version.js').trim(), "const RELEASE = 'other';"));
      } },
      URL: { createObjectURL(blob) { urls.push(blob); return 'blob:snapshot'; } }
    });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(link.href, match ? 'blob:snapshot' : './offline.html');
    if (match) assert.equal(await urls[0].text(), file);
  }
});

test('opening and worker replacement keep the installed release until a manual request', async () => {
  const events = {}, calls = [], replies = [];
  let online = 2, installed = 2;
  const version = n => new Response("const RELEASE = 'v00" + n + "';");
  const cache = {
    match: async () => version(installed),
    addAll: async requests => {
      calls.push('install');
      assert.ok(requests.length > 5);
      if (online === 4) throw Error('incomplete download');
      installed = online;
    }
  };
  const self = { registration: { scope: 'https://example.org/app/' },
    addEventListener(type, fn) { events[type] = fn; }, skipWaiting() {}, clients: { claim() {} } };
  runInNewContext(read('sw.js'), { self, Request: class {},
    caches: { open: async () => cache, keys: async () => ['webapp:https://example.org/other/:manual'] },
    fetch: async url => { calls.push(url); return version(online); } });
  let ready;
  const event = { waitUntil(p) { ready = p; }, ports: [{ postMessage: n => replies.push(n) }] };
  for (const stage of ['install', 'activate']) {
    events[stage](event);
    await ready;
  }
  assert.deepEqual(calls, []);
  for (online of [2, 3, 4]) {
    events.message({ ...event, data: 'check-and-update' });
    await ready;
  }
  assert.deepEqual(calls, ['./version.js', './version.js', 'install', './version.js', 'install']);
  assert.deepEqual(replies, [2, 3, null]);
  assert.equal(installed, 3);
});

test('only a click checks for updates and work in progress prevents a reload', async () => {
  for (const busy of [false, true]) {
    let checks = 0, reloads = 0;
    const hint = { dataset: { text: "browserUpdates" } };
    const elements = { update: {}, updateStatus: { dataset: {} }, language: { addEventListener() {} },
      trash: { disabled: !busy }, undo: { disabled: true } };
    const document = { documentElement: { lang: 'en' }, visibilityState: 'visible',
      getElementById: id => elements[id], querySelector: q => q === '[data-text="browserUpdates"]' ? hint : q === 'dialog' ? { open: true } : null };
    const active = { postMessage(message, [port]) {
      assert.equal(message, 'check-and-update');
      checks++;
      port.postMessage(10);
    } };
    const navigator = { standalone: true, serviceWorker: { controller: active, register: async () => ({}), ready: Promise.resolve({ active }) } };
    runInNewContext(read('site.js'), { document, navigator, messages, RELEASE: 'v009', count: busy ? 1 : 0,
      matchLanguage: () => null, URLSearchParams, MessageChannel, setTimeout, clearTimeout,
      location: { protocol: 'https:', search: '', reload: () => reloads++ } });
    assert.equal(hint.dataset.text, 'updates');
    assert.equal(hint.textContent, messages.en.updates);
    assert.equal(checks, 0);
    await elements.update.onclick();
    assert.equal(checks, 1);
    assert.equal(reloads, busy ? 0 : 1);
    assert.equal(elements.updateStatus.textContent, messages.en.updated);
  }
});

test('reserve extra space below the top inset', () => {
  assert.match(read('index.html'), /viewport-fit=cover/);
  const css = read('style.css');
  assert.match(css, /calc\(env\(safe-area-inset-top,\s*0px\) \+ var\(--top-gap\)\)/);
  assert.match(css, /--top-gap:\s*[1-9]\d*px/);
});

test('localized public directory names', () => {
  const names = JSON.parse(read('tools/directory-names.json'));
  assert.equal(Object.keys(names).length, 18);
  validateDirectoryNames(names);
});

test('browser launches advance independently from installed windows, including offline retries', async () => {
  const scope = 'https://example.org/app/';
  const events = {}, state = { manual: 1, browser: 1 };
  let online = 2, checks = 0, broken = false;
  const version = n => new Response("const RELEASE = 'v00" + n + "';");
  const mode = key => key.split(':').at(-1);
  const caches = {
    open: async key => ({
      match: async () => version(state[mode(key)]),
      addAll: async () => { if (broken) throw Error('offline'); state[mode(key)] = online; }
    }),
    match: async (file, { cacheName }) => new Response('<head></head><script src="./app.js"></script>' + state[mode(cacheName)])
  };
  const self = { registration: { scope }, addEventListener(k, fn) { events[k] = fn; } };
  runInNewContext(read('sw.js'), { self, caches, Request: class {}, Response, URL, setTimeout, clearTimeout,
    fetch: async () => { checks++; return version(online); } });
  async function open(search) {
    let result;
    events.fetch({ request: { url: scope + search, mode: 'navigate', method: 'GET' }, respondWith(p) { result = p; } });
    return (await result).text();
  }
  assert.match(await open('?lang=ar'), /navigator.standalone/);
  assert.match(await open('?__launch=installed'), /__assets=installed.*1$/);
  assert.equal(checks, 0);
  assert.match(await open('?__launch=browser'), /__assets=browser.*2$/);
  assert.equal(checks, 1);
  online = 3; broken = true;
  assert.match(await open('?__launch=browser'), /__assets=browser.*2$/);
  assert.equal(checks, 2);
  broken = false;
  assert.match(await open('?__launch=installed'), /__assets=installed.*1$/);
  assert.equal(checks, 2);
  assert.match(await open('?__launch=browser'), /__assets=browser.*3$/);
  assert.deepEqual(state, { manual: 1, browser: 3 });
});

test('one public GoatCounter visit, isolated from private URLs and offline use', () => {
  const entry = 'https://peterkuo.github.io/ae-rera-rent/';
  const code = read('site.js').split('// Count public page visits only.')[1].split('// End page count.')[0];
  function simulate(url, online = true, frame = false) {
    const hits = [], handlers = new Set();
    const document = {
      visibilityState: 'hidden', title: 'private',
      addEventListener: (_, fn) => handlers.add(fn),
      removeEventListener: (_, fn) => handlers.delete(fn)
    };
    const self = {};
    runInNewContext(code.slice(code.indexOf('\n')), {
      location: new URL(url), navigator: { onLine: online }, window: { self, top: frame ? {} : self },
      document, fetch: (u, options) => { hits.push([new URL(u), options]); return Promise.reject(Error('blocked')); }
    });
    assert.equal(hits.length, 0);
    document.visibilityState = 'visible';
    for (let i = 0; i < 2; i++) for (const fn of handlers) fn();
    return hits;
  }
  for (const suffix of ['?lang=ar&room=private#private', 'index.html']) {
    const hits = simulate(entry + suffix);
    assert.equal(hits.length, 1);
    const [[u, options]] = hits;
    assert.equal(u.origin + u.pathname, 'https://taione.goatcounter.com/count');
    assert.deepEqual([...u.searchParams.keys()], ['p', 't', 'rnd']);
    assert.equal(u.searchParams.get('p'), '/ae-rera-rent/');
    assert.equal(u.searchParams.get('t'), 'ae-rera-rent');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.referrerPolicy, 'origin');
  }
  for (const addr of ['file:///ae-rera-rent/index.html', 'http://localhost/ae-rera-rent/',
    'https://example.org/ae-rera-rent/', entry + 'other.html', entry + 'offline.html', entry + 'nested/']) {
    assert.equal(simulate(addr).length, 0);
  }
  assert.equal(simulate(entry, false).length, 0);
  assert.equal(simulate(entry, true, true).length, 0);
});

test('history stays on demand, separate from offline files and automatic upgrades', () => {
  const page = read('index.html'), worker = read('sw.js');
  assert.match(page, /<dialog\b[^>]*aria-labelledby="guide"[\s\S]*?id="versions"[\s\S]*?<\/dialog>/);
  assert.match(page, /src="\.\/versions\.js"/);
  assert.ok(worker.includes("'./versions.js'"));
  assert.doesNotMatch(worker, /\.\/history\//);
  assert.doesNotMatch(read('offline.html'), /id="versions"|\.\/history\/|src="\.\/versions\.js"/);
  for (const t of Object.values(messages)) {
    for (const key of ['pastTitle', 'pastCurrent', 'pastHint', 'openPast', 'savePast', 'pastAll',
      'pastLoading', 'pastEmpty', 'pastUnavailable']) assert.ok(t[key]?.trim(), key);
  }
});

test('archive index is complete, newest first, with isolated, fixed, licensed copies', () => {
  const rows = JSON.parse(read('history/index.json'));
  const blocked = JSON.parse(read('tools/blocked-versions.json'));
  assert.ok(Array.isArray(rows) && Array.isArray(blocked));
  const files = ['index.json'];
  let previous = Infinity;
  for (const version of blocked) assert.match(version, /^v\d{3,}$/);
  for (const { version, date, commit } of rows) {
    assert.match(version, /^v\d{3,}$/);
    assert.ok(!blocked.includes(version), version + ' is blocked');
    assert.match(date, /^\d{4}-\d{2}-\d{2}$/);
    assert.match(commit, /^[0-9a-f]{40}$/);
    const number = Number(version.slice(1));
    assert.ok(number > 0 && number < previous);
    previous = number;
    const file = version + '.html';
    files.push(file);
    const html = read('history/' + file);
    assert.ok(html.includes("const RELEASE = '" + version + "';"));
    assert.match(html, /Content-Security-Policy.*default-src 'none'/);
    assert.match(html, /MIT License/);
    assert.doesNotMatch(html, /serviceWorker|goatcounter|sessionStorage|\bfetch\s*\(/i);
    for (const call of html.matchAll(/(?:localStorage\.\w+|indexedDB\.open)\((.*)/g)) {
      assert.ok(call[1].startsWith("'archive:ae-rera-rent:" + version + ":' + "), file);
    }
  }
  assert.deepEqual(readdirSync('history').sort(), files.sort());
});

test('archive builder refuses networked, unlicensed or unsupported storage copies', () => {
  const html = read('offline.html'), license = read('LICENSE');
  const version = html.match(/const RELEASE = '(v\d+)';/)[1];
  assert.match(fixedHTML(html, version, license), /Content-Security-Policy/);
  assert.throws(() => fixedHTML(html.replace('</body>', '<script>fetch(url)</script></body>'), version, license));
  assert.throws(() => fixedHTML(html, version, ''));
  assert.throws(() => fixedHTML(html.replace('</body>', '<script>localStorage.clear()</script></body>'), version, license));
});

test('preview server allows every local asset referenced by index.html and sw.js', () => {
  const files = new Set();
  const self = { registration: { scope: 'https://example.org/project/' }, addEventListener() {} };
  runInNewContext(read('sw.js') + '\nfor (const f of files) seen.add(f);',
    { self, seen: files, importScripts() {}, RELEASE: 'test' });
  for (const [, url] of read('index.html').matchAll(/(?:href|src)="(\.\/[^"]+)"/g)) files.add(url);
  for (const f of files) {
    if (f === './') continue;
    const rel = f.replace(/^\.\//, '');
    assert.ok(isAllowedPreviewFile(rel), 'preview.mjs must allow ' + rel);
  }
});

test('qr.js helper must be called directly instead of QrEncode.encodeQR', () => {
  if (!existsSync('qr.js')) return;
  const targets = ['index.html', ...readdirSync('.').filter(f => f.endsWith('.js') && f !== 'qr.js')];
  for (const file of targets) {
    assert.doesNotMatch(read(file), /\bQrEncode\.encodeQR\b/, file + ' must call QrEncode(url, ...) directly');
  }
});

test('interactive controls with ids in index.html are wired in scripts', () => {
  const html = read('index.html');
  const scripts = readdirSync('.').filter(f => f.endsWith('.js') && f !== 'sw.js').map(read).join('\n');
  const dialogFormCloseIds = new Set(
    [...html.matchAll(/<form[^>]*method="dialog"[^>]*>[\s\S]*?<\/form>/gi)]
      .flatMap(m => [...m[0].matchAll(/<button\b[^>]*\bid="([^"]+)"/gi)].map(b => b[1]))
  );
  for (const [, tag, id] of html.matchAll(/<(button|select|input)\b[^>]*\bid="([^"]+)"/gi)) {
    if (dialogFormCloseIds.has(id)) continue;
    const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const wired = new RegExp(`(['"\`#])${escaped}\\b`).test(scripts);
    assert.ok(wired, `Orphan <${tag} id="${id}"> in index.html is never referenced by any script`);
  }
});
