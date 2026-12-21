// Zero-dependency Node 22 + Chromium CDP Dynamic E2E & Visual Verification Suite (Round 3).
// Decoupled from fixed company names / fixed counts / fixed direction on live snapshots!
// Fixed company & P0-3 direction-flip assertions run ONLY against the frozen 2026-12-19 historical demo.
// Run with: npm run test:e2e
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  join(
    homedir(),
    'Library/Caches/ms-playwright/chromium-1208/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'
  ),
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
].filter(Boolean);

const CHROME_BIN = CHROME_CANDIDATES.find((p) => existsSync(p));
if (!CHROME_BIN) {
  console.error('No local Chromium/Chrome/Edge binary found; skipping E2E browser checks.');
  process.exit(2);
}

const OUT_DIR = 'docs/release/screenshots/after';
mkdirSync(OUT_DIR, { recursive: true });

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function startPreviewServer(port = 4179) {
  const proc = spawn(
    process.execPath,
    ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    { stdio: ['ignore', 'pipe', 'pipe'] }
  );
  const url = `http://127.0.0.1:${port}/`;
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return { proc, url };
    } catch {
      // wait
    }
    await sleep(150);
  }
  proc.kill();
  throw new Error('Failed to start vite preview server');
}

class CdpSession {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    this.handlers = new Map();
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method && this.handlers.has(msg.method)) {
        for (const fn of this.handlers.get(msg.method)) fn(msg.params);
      }
    });
  }
  on(method, fn) {
    if (!this.handlers.has(method)) this.handlers.set(method, []);
    this.handlers.get(method).push(fn);
  }
  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(`Page eval error: ${res.exceptionDetails.text}`);
    }
    return res.result?.value;
  }
  async screenshot(filePath) {
    await this.eval('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))');
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(filePath, Buffer.from(data, 'base64'));
  }
}

async function launchChrome(extraArgs = []) {
  const debugPort = 9225 + Math.floor(Math.random() * 400);
  const proc = spawn(
    CHROME_BIN,
    [
      '--headless=new',
      '--no-sandbox',
      '--disable-background-networking',
      '--disable-default-apps',
      `--remote-debugging-port=${debugPort}`,
      '--window-size=1440,900',
      ...extraArgs,
      'about:blank',
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] }
  );

  let targetWs = null;
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
      const targets = await res.json();
      const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) {
        targetWs = page.webSocketDebuggerUrl;
        break;
      }
    } catch {
      // wait
    }
    await sleep(150);
  }
  if (!targetWs) {
    proc.kill();
    throw new Error('Failed to connect to Chromium CDP');
  }

  const ws = new WebSocket(targetWs);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });

  const cdp = new CdpSession(ws);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Network.enable');

  const pageErrors = [];
  cdp.on('Runtime.exceptionThrown', (params) => {
    pageErrors.push(params.exceptionDetails?.text || 'Runtime exception');
  });

  return {
    cdp,
    pageErrors,
    async close() {
      try { ws.close(); } catch {}
      proc.kill();
    },
  };
}

async function setViewport(cdp, width, height, mobile = false) {
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: mobile ? 2 : 1,
    mobile,
  });
}

async function waitForSelectorText(cdp, jsCondition, timeoutMs = 8000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const ok = await cdp.eval(jsCondition);
    if (ok) return true;
    await sleep(120);
  }
  return false;
}

function buildFreshPositiveSnapshot(nowUtc) {
  const obsUtc = new Date(Date.parse(nowUtc) - 3600_000).toISOString().replace(/\.\d+Z$/, 'Z');
  const fxObsUtc = new Date(Date.parse(nowUtc) - 1800_000).toISOString().replace(/\.\d+Z$/, 'Z');
  const day = nowUtc.slice(0, 10);
  return {
    schemaVersion: '2.0',
    snapshotDate: day,
    snapshotAtUtc: nowUtc,
    liveQuoteCount: 4,
    totalTrackedListed: 4,
    fx: { USD: 1.0, USDCNY: 7.0, USDHKD: 7.8 },
    fxMeta: {
      USD: { rate: 1.0, status: 'fixed_base', observedAtUtc: nowUtc, fetchedAtUtc: nowUtc, sourceId: 'numeraire_usd' },
      USDCNY: { rate: 7.0, status: 'observed', observedAtUtc: fxObsUtc, fetchedAtUtc: nowUtc, sourceId: 'yahoo:USDCNY=X' },
      USDHKD: { rate: 7.8, status: 'observed', observedAtUtc: fxObsUtc, fetchedAtUtc: nowUtc, sourceId: 'yahoo:USDHKD=X' },
    },
    benchmarks: {
      spotGoldUsdOz: 3700.0,
      spotSilverUsdOz: 42.5,
      goldSilverRatio: 87.1,
      spotCopperUsdLb: 5.44,
      spotCopperUsdTon: 12000.0,
      copperGoldRatio: 3.24,
      brentOilUsdBbl: 82.0,
      sgeAu9999RmbG: 835.0,
      parityGoldRmbG: 832.7,
      sgeSpreadUsdOz: 10.2,
      sgeSpreadRmbG: 2.3,
      tips10yYieldPct: 2.1,
      tips10yDate: day,
      breakeven10yPct: 2.3,
      broadUsdIndex: 121.0,
      macroDate: day,
      goldObservedAtUtc: fxObsUtc,
      goldStatus: 'observed',
      copperObservedAtUtc: fxObsUtc,
      copperStatus: 'observed',
      sgeObservedAtUtc: fxObsUtc,
      sgeStatus: 'observed',
    },
    equities: [
      // Intentionally omits Barrick Gold to prove E2E never depends on hardcoded Barrick!
      {
        companyGroup: '紫金矿业',
        companyId: 'zijin',
        yahooSymbol: '601899.SS',
        currency: 'CNY',
        sharePrice: 25.07,
        change1mPct: 1.5,
        sharesM: 26578,
        marketCapUsdM: Number(((25.07 * 26578) / 7.0).toFixed(2)),
        netDebtUsdM: 15800,
        evUsdM: Number(((25.07 * 26578) / 7.0 + 15800).toFixed(2)),
        quoteStatus: 'live',
        securityState: 'listed',
        observedAtUtc: obsUtc,
        sharesPeriod: '2026 Q3',
        sharesSource: '紫金矿业 2026 Q3 季报（测试正例）',
        sharesAvailableAt: '2026-10-25',
        sharesReviewStatus: 'verified_filing',
        netDebtPeriod: '2026 Q3',
        netDebtSource: '紫金矿业 2026 Q3 资产负债表（测试正例）',
        netDebtAvailableAt: '2026-10-25',
        netDebtReviewStatus: 'verified_filing',
      },
      {
        companyGroup: '赤峰黄金',
        companyId: 'chifeng',
        yahooSymbol: '600988.SS',
        currency: 'CNY',
        sharePrice: 29.06,
        change1mPct: 0.4,
        sharesM: 1900.411178,
        marketCapUsdM: Number(((29.06 * 1900.411178) / 7.0).toFixed(2)),
        netDebtUsdM: 210,
        evUsdM: Number(((29.06 * 1900.411178) / 7.0 + 210).toFixed(2)),
        quoteStatus: 'live',
        securityState: 'listed',
        observedAtUtc: obsUtc,
        sharesPeriod: '2026 Q3 p.9',
        sharesSource: '赤峰黄金 2026 Q3 p.9',
        sharesAvailableAt: '2026-10-24',
        sharesReviewStatus: 'verified_filing',
        netDebtPeriod: '2026 Q3 p.9',
        netDebtSource: '赤峰黄金 2026 Q3（测试正例）',
        netDebtAvailableAt: '2026-10-24',
        netDebtReviewStatus: 'verified_filing',
      },
      {
        companyGroup: 'Newmont',
        companyId: 'newmont',
        yahooSymbol: 'NEM',
        currency: 'USD',
        sharePrice: 95.74,
        change1mPct: 2.1,
        sharesM: 1138,
        marketCapUsdM: Number((95.74 * 1138).toFixed(2)),
        netDebtUsdM: 5300,
        evUsdM: Number((95.74 * 1138 + 5300).toFixed(2)),
        quoteStatus: 'live',
        securityState: 'listed',
        observedAtUtc: obsUtc,
        sharesPeriod: '2026 Q3 10-Q',
        sharesSource: 'Newmont 2026 Q3 10-Q',
        sharesAvailableAt: '2026-10-30',
        sharesReviewStatus: 'verified_filing',
        netDebtPeriod: '2026 Q3 10-Q',
        netDebtSource: 'Newmont 2026 Q3 10-Q',
        netDebtAvailableAt: '2026-10-30',
        netDebtReviewStatus: 'verified_filing',
      },
      {
        companyGroup: 'Freeport-McMoRan',
        companyId: 'freeport',
        yahooSymbol: 'FCX',
        currency: 'USD',
        sharePrice: 48.2,
        change1mPct: 3.0,
        sharesM: 1437,
        marketCapUsdM: Number((48.2 * 1437).toFixed(2)),
        netDebtUsdM: 4700,
        evUsdM: Number((48.2 * 1437 + 4700).toFixed(2)),
        quoteStatus: 'live',
        securityState: 'listed',
        observedAtUtc: obsUtc,
        sharesPeriod: '2026 Q3 10-Q',
        sharesSource: 'Freeport 2026 Q3 10-Q',
        sharesAvailableAt: '2026-10-28',
        sharesReviewStatus: 'verified_filing',
        netDebtPeriod: '2026 Q3 10-Q',
        netDebtSource: 'Freeport 2026 Q3 10-Q',
        netDebtAvailableAt: '2026-10-28',
        netDebtReviewStatus: 'verified_filing',
      },
    ],
  };
}

const preview = await startPreviewServer(4179);
const baseUrl = preview.url;

try {
  // =========================================================================
  // 1. Live Served Snapshot Session (Dynamic, ZERO hardcoded 37/27 or Barrick!)
  //    Verifies Round 3 Fix 1 (Gold refresh/copy/legacy-ref/back-forward consistency)
  //    & Fix 2 (Copper benchmark freshness gate) & Fix 6 (Real JV dedup UI).
  // =========================================================================
  const browser = await launchChrome(['--use-gl=angle', '--use-angle=swiftshader']);
  const { cdp, pageErrors } = browser;
  try {
    await setViewport(cdp, 1440, 900, false);
    await cdp.send('Page.navigate', { url: baseUrl });
    const landingReady = await waitForSelectorText(
      cdp,
      `document.body.innerText.includes('矿企股价隐含了多高的长期金价') && (document.body.innerText.includes('展开研究样本层') || Array.from(document.querySelectorAll('tbody tr')).filter(r => !r.closest('details')).length >= 1)`
    );
    assert(landingReady, 'U01: Default route must land cleanly on Gold Company Comparison');

    const hasEmptyFormalGate = await cdp.eval(`document.body.innerText.includes('展开研究样本层')`);
    if (hasEmptyFormalGate) {
      await cdp.screenshot(join(OUT_DIR, '00_honest_empty_formal_gate_1440x900.png'));
      await cdp.eval(`Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('展开研究样本层'))?.click()`);
      await waitForSelectorText(
        cdp,
        `Array.from(document.querySelectorAll('tbody tr')).filter(r => !r.closest('details')).length >= 1`
      );
    }

    const goldBlockedBeforeReload = await cdp.eval(`document.querySelector('[data-testid="gold-benchmark-blocked-banner"]') !== null`);
    const urlBeforeReload = await cdp.eval(`window.location.href`);
    if (goldBlockedBeforeReload) {
      // Round 3 Fix 1 — Path A: Reload exact same URL MUST keep benchmark blocked (NEVER flip to +16.8%!)
      assert(!urlBeforeReload.includes('ref='), `Snapshot mode URL must NOT leak bare ref=: ${urlBeforeReload}`);
      const devCellExpr = `(Array.from(document.querySelectorAll('tbody tr')).filter(r => !r.closest('details'))[0]?.querySelectorAll('td')[5]?.innerText || '').trim()`;
      const devBefore = await cdp.eval(devCellExpr);
      assert.equal(devBefore, '—', `Blocked benchmark must render — in deviation column before reload, got: ${devBefore}`);

      await cdp.send('Page.reload', { ignoreCache: true });
      await waitForSelectorText(cdp, `document.querySelector('[data-testid="gold-benchmark-blocked-banner"]') !== null`);
      const devAfter = await cdp.eval(devCellExpr);
      assert.equal(devAfter, '—', `Round 3 Fix 1: Page.reload MUST keep deviation column —! Got: ${devAfter}`);

      // Round 3 Fix 1 — Path B: Copy URL to fresh navigation preserves exact blocked state
      await cdp.send('Page.navigate', { url: 'about:blank' });
      await sleep(100);
      await cdp.send('Page.navigate', { url: urlBeforeReload });
      const copiedStillBlocked = await waitForSelectorText(
        cdp,
        `document.querySelector('[data-testid="gold-benchmark-blocked-banner"]') !== null && ${devCellExpr} === '—'`
      );
      assert(copiedStillBlocked, 'Round 3 Fix 1: Copied URL opened fresh must keep benchmark blocked');

      // Round 3 Fix 1 — Path C: Legacy URL carrying bare ?ref=3699.4 WITHOUT refMode=manual MUST stay blocked + show confirmation!
      await cdp.send('Page.navigate', { url: `${baseUrl}#/au/valuation?issuer=zijin&ref=3699.4&samples=1` });
      const legacyPendingOk = await waitForSelectorText(
        cdp,
        `document.body.innerText.includes('未自动升级为手动基准') && document.querySelector('[data-testid="gold-benchmark-blocked-banner"]') !== null && ${devCellExpr} === '—'`
      );
      assert(legacyPendingOk, 'Round 3 Fix 1: Legacy bare ?ref=3699.4 link must NOT auto-upgrade to manual mode');

      // Capture Gold CSV in blocked snapshot mode
      const goldCsvBlocked = await cdp.eval(`(async () => {
        const orig = URL.createObjectURL;
        let captured = '';
        URL.createObjectURL = (blob) => { blob.text().then(t => { captured = t; }); return orig.call(URL, blob); };
        Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('导出 CSV'))?.click();
        await new Promise(r => setTimeout(r, 150));
        URL.createObjectURL = orig;
        return captured;
      })()`);
      const parseFirstCsvRow = (text) => {
        const lines = text.replace(/^\uFEFF/, '').trim().split(/\r?\n/);
        const headers = lines[0].split(',');
        const values = (lines[1] || '').split(',');
        return Object.fromEntries(headers.map((h, i) => [h, values[i] ?? '']));
      };
      const goldBlockedRow = parseFirstCsvRow(goldCsvBlocked);
      assert.equal(goldBlockedRow['基准来源模式'], '快照基准(未核已暂停)', `Gold blocked CSV mode mismatch: ${JSON.stringify(goldBlockedRow)}`);
      assert.equal(goldBlockedRow['比较基准(USD/oz)'], '', `Gold blocked CSV reference col must be empty, got: ${goldBlockedRow['比较基准(USD/oz)']}`);
      assert.equal(goldBlockedRow['相对基准偏离(%)'], '', `Gold blocked CSV deviation col must be empty, got: ${goldBlockedRow['相对基准偏离(%)']}`);

      // Round 3 Fix 1 — Path D: Explicitly click manual scenario button -> enables deviation -> CSV matches -> Reload stays manual -> Back restores snapshot blocked!
      await cdp.eval(`Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('设为手动情景基准'))?.click()`);
      const manualEnabled = await waitForSelectorText(
        cdp,
        `window.location.hash.includes('refMode=manual') && document.querySelector('[data-testid="gold-benchmark-manual-banner"]') !== null && /^[+-]?\\d+\\.\\d+%$/.test(${devCellExpr})`
      );
      assert(manualEnabled, 'Round 3 Fix 1: Explicit manual mode must write refMode=manual and enable deviation');

      const goldCsvManual = await cdp.eval(`(async () => {
        const orig = URL.createObjectURL;
        let captured = '';
        URL.createObjectURL = (blob) => { blob.text().then(t => { captured = t; }); return orig.call(URL, blob); };
        Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('导出 CSV'))?.click();
        await new Promise(r => setTimeout(r, 150));
        URL.createObjectURL = orig;
        return captured;
      })()`);
      const goldManualRow = parseFirstCsvRow(goldCsvManual);
      assert.equal(goldManualRow['基准来源模式'], '手动情景基准', 'Gold manual CSV must record manual mode');
      assert(/^\d+(\.\d+)?$/.test(goldManualRow['比较基准(USD/oz)']), `Gold manual CSV reference col must be numeric, got: ${goldManualRow['比较基准(USD/oz)']}`);
      assert(/^-?\d+(\.\d+)?$/.test(goldManualRow['相对基准偏离(%)']), `Gold manual CSV deviation col must be numeric, got: ${goldManualRow['相对基准偏离(%)']}`);

      await cdp.send('Page.reload', { ignoreCache: true });
      const manualPersisted = await waitForSelectorText(
        cdp,
        `document.querySelector('[data-testid="gold-benchmark-manual-banner"]') !== null && /^[+-]?\\d+\\.\\d+%$/.test(${devCellExpr})`
      );
      assert(manualPersisted, 'Round 3 Fix 1: Reloading refMode=manual URL must preserve manual mode');

      // Browser Back must restore snapshot (blocked) mode!
      await cdp.eval(`window.history.back()`);
      const backRestoredBlocked = await waitForSelectorText(
        cdp,
        `document.querySelector('[data-testid="gold-benchmark-blocked-banner"]') !== null && ${devCellExpr} === '—'`
      );
      assert(backRestoredBlocked, 'Round 3 Fix 1: Browser Back must cleanly restore blocked snapshot benchmark mode');
    }

    const rowCountMain = await cdp.eval(`Array.from(document.querySelectorAll('tbody tr')).filter(r => !r.closest('details')).length`);
    assert(rowCountMain >= 1, 'Must have visible table rows');
    const hasYulong = await cdp.eval(`Array.from(document.querySelectorAll('tbody tr')).filter(r => !r.closest('details')).some(r => r.innerText.includes('玉龙股份'))`);
    assert.equal(hasYulong, false, 'D01: 玉龙股份 must NEVER appear in main table');
    await cdp.screenshot(join(OUT_DIR, '01_gold_comparison_1440x900.png'));

    // --- SourceDrawer (if 紫金矿业 visible) ---
    const hasZijin = await cdp.eval(`Array.from(document.querySelectorAll('tbody tr')).some(r => r.innerText.includes('紫金矿业'))`);
    if (hasZijin) {
      await cdp.eval(`Array.from(document.querySelectorAll('tbody tr')).find(r => r.innerText.includes('紫金矿业'))?.click()`);
      await sleep(150);
      await cdp.eval(`Array.from(document.querySelectorAll('aside button')).find(b => b.innerText.includes('72.938'))?.click()`);
      await waitForSelectorText(cdp, `document.body.innerText.includes('印刷页 36')`);
      await cdp.screenshot(join(OUT_DIR, '05_source_drawer_1440x900.png'));
      await cdp.eval(`document.querySelector('[aria-label="关闭来源抽屉"]')?.click()`);
      await sleep(150);
    }

    // --- U03: Filter to empty -> reset -> recover exact same count ---
    await cdp.eval(`(() => {
      const input = document.querySelector('input[type="search"]');
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(input, '不存在的公司XYZ');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    assert(await waitForSelectorText(cdp, `document.body.innerText.includes('清空全部筛选条件')`), 'U03 empty filter');
    await cdp.eval(`Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('清空全部筛选条件'))?.click()`);
    assert(
      await waitForSelectorText(cdp, `Array.from(document.querySelectorAll('tbody tr')).filter(r => !r.closest('details')).length === ${rowCountMain}`),
      'U03 reset recovers exact row count'
    );

    // --- Responsive 1280x800 & 390x844 ---
    await setViewport(cdp, 1280, 800, false);
    await sleep(150);
    assert(await cdp.eval(`document.documentElement.scrollWidth <= window.innerWidth + 1`), 'U01 1280 overflow');
    await cdp.screenshot(join(OUT_DIR, '02_gold_comparison_1280x800.png'));

    await setViewport(cdp, 390, 844, true);
    await sleep(200);
    assert(await cdp.eval(`document.documentElement.scrollWidth <= window.innerWidth + 1`), 'U01 390 overflow');
    await cdp.screenshot(join(OUT_DIR, '03_gold_comparison_390x844.png'));

    await cdp.eval(`Array.from(document.querySelectorAll('tbody tr')).filter(r => !r.closest('details'))[0]?.click()`);
    assert(await waitForSelectorText(cdp, `document.body.innerText.includes('回到表格')`), 'U01 mobile detail');
    await cdp.screenshot(join(OUT_DIR, '04_phone_detail_390x844.png'));
    await cdp.eval(`Array.from(document.querySelectorAll('button')).find(b => b.innerText.trim() === '回到表格')?.click()`);
    await sleep(150);

    // --- Round 3 Fix 2: Copper Valuation Page Benchmark Gate (NO -54.1% bypass!) ---
    await setViewport(cdp, 1440, 900, false);
    await cdp.send('Page.navigate', { url: `${baseUrl}#/cu/valuation` });
    assert(await waitForSelectorText(cdp, `document.body.innerText.includes('COMEX 铜代理 HG=F')`), 'Copper page loads');
    const cuHasExpand = await cdp.eval(`document.body.innerText.includes('展开研究样本层')`);
    if (cuHasExpand) {
      await cdp.eval(`Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('展开研究样本层'))?.click()`);
      await waitForSelectorText(cdp, `Array.from(document.querySelectorAll('tbody tr')).filter(r => !r.closest('details')).length >= 1`);
    }
    const cuBlocked = await cdp.eval(`document.querySelector('[data-testid="copper-benchmark-blocked-banner"]') !== null`);
    if (cuBlocked) {
      const cuDevCellExpr = `(Array.from(document.querySelectorAll('tbody tr')).filter(r => !r.closest('details'))[0]?.querySelectorAll('td')[9]?.innerText || '').trim()`;
      const cuDevVal = await cdp.eval(cuDevCellExpr);
      assert.equal(cuDevVal, '—', `Round 3 Fix 2: Copper page deviation column must render — when HG=F is unverified! Got: ${cuDevVal}`);
      const cuCsvBlocked = await cdp.eval(`(async () => {
        const orig = URL.createObjectURL;
        let captured = '';
        URL.createObjectURL = (blob) => { blob.text().then(t => { captured = t; }); return orig.call(URL, blob); };
        Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('导出 CSV'))?.click();
        await new Promise(r => setTimeout(r, 150));
        URL.createObjectURL = orig;
        return captured;
      })()`);
      const parseCuCsvRow = (text) => {
        const lines = text.replace(/^\uFEFF/, '').trim().split(/\r?\n/);
        const headers = lines[0].split(',');
        const values = (lines[1] || '').split(',');
        return Object.fromEntries(headers.map((h, i) => [h, values[i] ?? '']));
      };
      const cuBlockedRow = parseCuCsvRow(cuCsvBlocked);
      assert.equal(cuBlockedRow['基准来源模式'], '快照基准(未核已暂停)', `Copper blocked CSV mode mismatch: ${JSON.stringify(cuBlockedRow)}`);
      assert.equal(cuBlockedRow['比较基准铜价(USD/t)'], '', `Copper blocked CSV reference col must be empty, got: ${cuBlockedRow['比较基准铜价(USD/t)']}`);
      assert.equal(cuBlockedRow['相对基准偏离(%)'], '', `Copper blocked CSV deviation col must be empty, got: ${cuBlockedRow['相对基准偏离(%)']}`);
      // Opt into manual scenario copper benchmark -> deviation appears
      await cdp.eval(`Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('设为手动情景基准'))?.click()`);
      assert(
        await waitForSelectorText(cdp, `/^[+-]?\\d+\\.\\d+%$/.test(${cuDevCellExpr})`),
        'Round 3 Fix 2: Copper manual mode restores deviation'
      );
      const cuCsvManual = await cdp.eval(`(async () => {
        const orig = URL.createObjectURL;
        let captured = '';
        URL.createObjectURL = (blob) => { blob.text().then(t => { captured = t; }); return orig.call(URL, blob); };
        Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('导出 CSV'))?.click();
        await new Promise(r => setTimeout(r, 150));
        URL.createObjectURL = orig;
        return captured;
      })()`);
      const cuManualRow = parseCuCsvRow(cuCsvManual);
      assert.equal(cuManualRow['基准来源模式'], '手动情景基准', 'Copper manual CSV must record manual mode');
      assert(/^\d+(\.\d+)?$/.test(cuManualRow['比较基准铜价(USD/t)']), `Copper manual CSV reference col must be numeric, got: ${cuManualRow['比较基准铜价(USD/t)']}`);
      assert(/^-?\d+(\.\d+)?$/.test(cuManualRow['相对基准偏离(%)']), `Copper manual CSV deviation col must be numeric, got: ${cuManualRow['相对基准偏离(%)']}`);
    }
    await cdp.screenshot(join(OUT_DIR, '08_copper_valuation_1440x900.png'));

    // --- Supply Disruption Page: Real JV Dedup + Dual CSV Buttons + 4000t Waterfall Sync ---
    await cdp.send('Page.navigate', { url: `${baseUrl}#/au/disruptions` });
    assert(
      await waitForSelectorText(cdp, `document.querySelector('[data-testid="deduplicated-supply-panel"]') !== null`),
      'Supply dedup panel renders'
    );
    const dedupText = await cdp.eval(`document.querySelector('[data-testid="deduplicated-supply-panel"]')?.innerText || ''`);
    assert(dedupText.includes('39.58 t') && dedupText.includes('79.15 t'), 'Real JV dedup totals');
    assert(dedupText.includes('20.54 t') && dedupText.includes('7.29 t') && dedupText.includes('9.61 t'), 'Real JV owner equity totals');
    assert(dedupText.includes('未披露') && !dedupText.includes('0.00 t'), 'Missing stays 未披露, zero fake 0.00 t');
    assert(dedupText.includes('导出物理资产去重表 CSV') && dedupText.includes('导出股东权益明细 CSV'), 'Dual CSV export buttons');
    const physAssetCsv = await cdp.eval(`(async () => {
      const orig = URL.createObjectURL;
      let captured = '';
      URL.createObjectURL = (blob) => { blob.text().then(t => { captured = t; }); return orig.call(URL, blob); };
      Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('导出物理资产去重表 CSV'))?.click();
      await new Promise(r => setTimeout(r, 150));
      URL.createObjectURL = orig;
      return captured;
    })()`);
    const parseCsvLine = (line) => {
      const cells = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') {
            cur += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (ch === ',' && !inQuotes) {
          cells.push(cur);
          cur = '';
        } else {
          cur += ch;
        }
      }
      cells.push(cur);
      return cells;
    };
    const physLines = physAssetCsv.replace(/^\uFEFF/, '').trim().split(/\r?\n/);
    const physHeaders = parseCsvLine(physLines[0]);
    const physObjects = physLines.slice(1).map((line) => {
      const cols = parseCsvLine(line);
      return Object.fromEntries(physHeaders.map((h, i) => [h, cols[i] ?? '']));
    });
    assert(physObjects.length >= 2, `Physical asset CSV must have physical asset rows, got ${physObjects.length}`);
    const kibaliRow = physObjects.find((r) => (r['资产名称'] || '').includes('Kibali'));
    const pvRow = physObjects.find((r) => (r['资产名称'] || '').includes('Pueblo Viejo'));
    assert(kibaliRow && pvRow, 'Physical asset CSV must contain 1 row each for Pueblo Viejo and Kibali');
    assert.equal(kibaliRow['试点已覆盖权益合计(%)'], '90', `Kibali covered pct mismatch: ${JSON.stringify(kibaliRow)}`);
    assert.equal(kibaliRow['期末已覆盖权益(%)'], '90', `Kibali period-end pct mismatch: ${JSON.stringify(kibaliRow)}`);
    assert.equal(kibaliRow['同时有效峰值权益(%)'], '90', `Kibali peak pct mismatch: ${JSON.stringify(kibaliRow)}`);
    assert.equal(kibaliRow['未纳入试点少数权益(%)'], '10', `Kibali uncovered minority pct mismatch: ${JSON.stringify(kibaliRow)}`);
    assert.equal(kibaliRow['持股缺口天数'], '0', `Kibali gap days mismatch: ${JSON.stringify(kibaliRow)}`);
    const sumPhysical = physObjects.reduce((acc, r) => acc + (Number(r['100%物理产量(可加总,t)']) || 0), 0);
    assert(Math.abs(sumPhysical - 39.58) < 0.05, `Physical asset CSV sum must equal ~39.58 t (no double-counting), got ${sumPhysical}`);
    const ownerDetailCsv = await cdp.eval(`(async () => {
      const orig = URL.createObjectURL;
      let captured = '';
      URL.createObjectURL = (blob) => { blob.text().then(t => { captured = t; }); return orig.call(URL, blob); };
      Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('导出股东权益明细 CSV'))?.click();
      await new Promise(r => setTimeout(r, 150));
      URL.createObjectURL = orig;
      return captured;
    })()`);
    assert(ownerDetailCsv.includes('100%物理产量参考(不可跨股东加总,t)'), 'Owner detail CSV labels 100% column non-summable');
    // Round 4 Fix 2: Parse EVERY segment row from browser-generated CSV and reconcile per-owner totals with DOM!
    const ownerLines = ownerDetailCsv.replace(/^\uFEFF/, '').trim().split(/\r?\n/);
    const ownerHeaders = parseCsvLine(ownerLines[0]);
    for (const reqCol of ['持股生效起日', '持股生效止日', '有效天数', '期间总天数', '分段100%产量(t)', '按权益折算产量(t)', '未舍入权益产量(t)', '计算方法']) {
      assert(ownerHeaders.includes(reqCol), `Owner detail CSV missing required Round 4 column: ${reqCol}`);
    }
    const ownerRows = ownerLines.slice(1).map((line) => {
      const cols = parseCsvLine(line);
      return Object.fromEntries(ownerHeaders.map((h, i) => [h, cols[i] ?? '']));
    });
    const csvEquityByOwner = new Map();
    for (const row of ownerRows) {
      const owner = row['股东主体'];
      const rawUnrounded = row['未舍入权益产量(t)'];
      if (rawUnrounded !== '') {
        const val = Number(rawUnrounded);
        assert(Number.isFinite(val), `Invalid unrounded equity in CSV: ${JSON.stringify(row)}`);
        csvEquityByOwner.set(owner, (csvEquityByOwner.get(owner) ?? 0) + val);
      } else {
        if (!csvEquityByOwner.has(owner)) csvEquityByOwner.set(owner, null);
      }
    }
    for (const [owner, expectedText] of [
      ['Barrick Gold', '20.54 t'],
      ['Newmont', '7.29 t'],
      ['AngloGold Ashanti', '9.61 t'],
    ]) {
      const csvSum = csvEquityByOwner.get(owner);
      assert(typeof csvSum === 'number', `CSV missing equity sum for ${owner}`);
      assert.equal(`${csvSum.toFixed(2)} t`, expectedText, `Round 4 CSV vs Page reconciliation mismatch for ${owner}: CSV=${csvSum.toFixed(2)} t vs DOM=${expectedText}`);
      assert(dedupText.includes(expectedText), `DOM must display ${expectedText} for ${owner}`);
    }
    assert.equal(csvEquityByOwner.get('紫金矿业'), null, 'Missing-output owner must stay null/empty in CSV, never 0');
    await cdp.eval(`(() => {
      const input = document.querySelector('input[aria-label="基准供给(t)"]');
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(input, '4000');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
    assert(
      await waitForSelectorText(cdp, `document.querySelector('[data-testid="supply-baseline-card"]')?.innerText.includes('4,000') && document.querySelector('[data-testid="supply-waterfall-svg"]')?.textContent.includes('4000t')`),
      'P1-3 4000t baseline sync'
    );

    assert.equal(pageErrors.length, 0, `Session 1 runtime errors: ${pageErrors.join('; ')}`);
  } finally {
    await browser.close();
  }

  // =========================================================================
  // 2. Round 3 Fix 4: Dynamic Multi-Scenario Matrix via CDP Fetch Interception
  //    2A: All-Fresh Verified (3 Gold + 2 Copper, NO Barrick!)
  //    2B: Mixed Partial Formal (2) + Partial Scenario (1)
  //    2C: All-Empty / All-Excluded (0 Formal + 0 Scenario)
  // =========================================================================
  const nowIso = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  const freshPayload = buildFreshPositiveSnapshot(nowIso);

  const mixedPayload = structuredClone(freshPayload);
  // Make 赤峰黄金 stale FX/missing reviewStatus -> 2 formal + 1 scenarioOnly for Gold!
  mixedPayload.equities = mixedPayload.equities.map((q) =>
    q.companyGroup === '赤峰黄金' ? { ...q, sharesReviewStatus: null } : q
  );

  const emptyPayload = {
    ...freshPayload,
    liveQuoteCount: 0,
    totalTrackedListed: 0,
    equities: [
      {
        companyGroup: '玉龙股份',
        companyId: 'yulong',
        yahooSymbol: '601028.SS',
        currency: 'CNY',
        sharePrice: null,
        change1mPct: null,
        sharesM: 783,
        marketCapUsdM: null,
        netDebtUsdM: 140,
        evUsdM: null,
        quoteStatus: 'delisted',
        securityState: 'delisted',
      },
    ],
  };

  for (const scenario of [
    { name: '2A_all_fresh_no_barrick', payload: freshPayload, expectGoldFormal: 4, expectGoldExpanded: 4, expectCuFormal: 2 },
    { name: '2B_mixed_formal_and_scenario', payload: mixedPayload, expectGoldFormal: 3, expectGoldExpanded: 4, expectCuFormal: 2 },
    { name: '2C_all_empty_excluded', payload: emptyPayload, expectGoldFormal: 0, expectGoldExpanded: 0, expectCuFormal: 0 },
  ]) {
    const sb = await launchChrome(['--disable-gpu']);
    try {
      await setViewport(sb.cdp, 1440, 900, false);
      await sb.cdp.send('Fetch.enable', { patterns: [{ urlPattern: '*market_snapshot.json*' }] });
      const bodyB64 = Buffer.from(JSON.stringify(scenario.payload)).toString('base64');
      sb.cdp.on('Fetch.requestPaused', async (params) => {
        await sb.cdp.send('Fetch.fulfillRequest', {
          requestId: params.requestId,
          responseCode: 200,
          responseHeaders: [{ name: 'content-type', value: 'application/json' }],
          body: bodyB64,
        });
      });

      await sb.cdp.send('Page.navigate', { url: baseUrl });
      await waitForSelectorText(sb.cdp, `document.body.innerText.includes('矿企股价隐含了多高的长期金价')`);
      await sleep(300);

      const goldFormalRows = await sb.cdp.eval(`Array.from(document.querySelectorAll('tbody tr')).filter(r => !r.closest('details')).length`);
      assert.equal(goldFormalRows, scenario.expectGoldFormal, `${scenario.name}: Gold formal rows expected ${scenario.expectGoldFormal}, got ${goldFormalRows}`);

      if (scenario.expectGoldExpanded > scenario.expectGoldFormal) {
        await sb.cdp.eval(`Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('含研究样本'))?.click()`);
        const expandedOk = await waitForSelectorText(
          sb.cdp,
          `Array.from(document.querySelectorAll('tbody tr')).filter(r => !r.closest('details')).length === ${scenario.expectGoldExpanded}`
        );
        assert(expandedOk, `${scenario.name}: Expanding mixed research sample must reach ${scenario.expectGoldExpanded} rows`);
      }

      if (scenario.expectGoldFormal > 0) {
        // Fresh benchmark -> NO blocked banner & deviations active!
        const isBlocked = await sb.cdp.eval(`document.querySelector('[data-testid="gold-benchmark-blocked-banner"]') !== null`);
        assert.equal(isBlocked, false, `${scenario.name}: Fresh benchmark must NOT be blocked`);
      }

      // Check Copper page formal count dynamically
      await sb.cdp.send('Page.navigate', { url: `${baseUrl}#/cu/valuation` });
      await waitForSelectorText(sb.cdp, `document.body.innerText.includes('铜企股价隐含了多高的长期铜价')`);
      await sleep(300);
      const cuFormalRows = await sb.cdp.eval(`Array.from(document.querySelectorAll('tbody tr')).filter(r => !r.closest('details')).length`);
      assert.equal(cuFormalRows, scenario.expectCuFormal, `${scenario.name}: Copper formal rows expected ${scenario.expectCuFormal}, got ${cuFormalRows}`);
      assert.equal(sb.pageErrors.length, 0, `${scenario.name} runtime errors: ${sb.pageErrors.join('; ')}`);
    } finally {
      await sb.close();
    }
  }

  // =========================================================================
  // 3. Frozen 2026-12-19 Demo (via Market 404 -> "查看历史样例")
  //    Fixed-company P0-3 direction assertions (Barrick/Kinross/Evolution) run ONLY here!
  // =========================================================================
  const errBrowser = await launchChrome(['--disable-gpu']);
  try {
    await setViewport(errBrowser.cdp, 1440, 900, false);
    await errBrowser.cdp.send('Fetch.enable', { patterns: [{ urlPattern: '*market_snapshot.json*' }] });
    errBrowser.cdp.on('Fetch.requestPaused', async (params) => {
      await errBrowser.cdp.send('Fetch.fulfillRequest', {
        requestId: params.requestId,
        responseCode: 404,
        responseHeaders: [{ name: 'content-type', value: 'text/plain' }],
        body: Buffer.from('Not Found').toString('base64'),
      });
    });

    await errBrowser.cdp.send('Page.navigate', { url: baseUrl });
    assert(
      await waitForSelectorText(errBrowser.cdp, `document.body.innerText.includes('行情快照加载失败') && document.body.innerText.includes('查看历史样例')`),
      'D03 404 failure banner'
    );
    await errBrowser.cdp.screenshot(join(OUT_DIR, '07_market_error_state_1440x900.png'));

    await errBrowser.cdp.eval(`Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('查看历史样例'))?.click()`);
    assert(
      await waitForSelectorText(errBrowser.cdp, `document.body.innerText.includes('历史样例模式') && Array.from(document.querySelectorAll('tbody tr')).filter(r => !r.closest('details')).length >= 36`),
      'D03/P1-1 frozen demo loads'
    );
    // P0-3 direction checks strictly on frozen 2026-12-19 demo
    const demoDir = await errBrowser.cdp.eval(`(() => {
      const rows = Array.from(document.querySelectorAll('tbody tr')).filter(r => !r.closest('details'));
      return {
        barrick: rows.find(r => r.innerText.includes('Barrick Gold'))?.innerText || '',
        kinross: rows.find(r => r.innerText.includes('Kinross Gold'))?.innerText || '',
        evo: rows.find(r => r.innerText.includes('Evolution Mining'))?.innerText || '',
      };
    })()`);
    assert(demoDir.barrick.includes('-') || demoDir.barrick.includes('−'), `Frozen demo Barrick default negative: ${demoDir.barrick}`);
    assert(demoDir.kinross.includes('-') || demoDir.kinross.includes('−'), `Frozen demo Kinross default negative: ${demoDir.kinross}`);
    assert(demoDir.evo.includes('-') || demoDir.evo.includes('−'), `Frozen demo Evolution default negative: ${demoDir.evo}`);

    await errBrowser.cdp.eval(`Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('旧版统一 7% 情景'))?.click()`);
    assert(
      await waitForSelectorText(errBrowser.cdp, `window.location.hash.includes('gaPolicy=uniform') && (Array.from(document.querySelectorAll('tbody tr')).find(r => r.innerText.includes('Barrick Gold'))?.innerText || '').includes('+')`),
      'Frozen demo switching to uniform 7% flips Barrick positive'
    );
    assert.equal(errBrowser.pageErrors.length, 0);
  } finally {
    await errBrowser.close();
  }

  // =========================================================================
  // 4. Macro Alpha 404 Independence Test (ZERO fabricated 132.8 / 257.2 / 261.6!)
  // =========================================================================
  const macroErrBrowser = await launchChrome(['--disable-gpu']);
  try {
    await setViewport(macroErrBrowser.cdp, 1440, 900, false);
    await macroErrBrowser.cdp.send('Fetch.enable', { patterns: [{ urlPattern: '*macro_alpha.json*' }] });
    macroErrBrowser.cdp.on('Fetch.requestPaused', async (params) => {
      await macroErrBrowser.cdp.send('Fetch.fulfillRequest', {
        requestId: params.requestId,
        responseCode: 404,
        responseHeaders: [{ name: 'content-type', value: 'text/plain' }],
        body: Buffer.from('Not Found').toString('base64'),
      });
    });

    await macroErrBrowser.cdp.send('Page.navigate', { url: `${baseUrl}#/au/valuation?samples=1` });
    await waitForSelectorText(macroErrBrowser.cdp, `document.body.innerText.includes('按当前产量可开采年数与金属流')`);
    await macroErrBrowser.cdp.eval(`Array.from(document.querySelectorAll('button')).find(b => b.innerText.includes('按当前产量可开采年数与金属流'))?.click()`);
    assert(
      await waitForSelectorText(
        macroErrBrowser.cdp,
        `document.body.innerText.includes('未获取到金属流公司行情数据（已阻断硬编码替代股价）') && !document.body.innerText.includes('$132.8') && !document.body.innerText.includes('$257.2') && !document.body.innerText.includes('$261.6')`
      ),
      'P0-4 zero fabricated royalty prices on macro 404'
    );
    assert.equal(macroErrBrowser.pageErrors.length, 0);
  } finally {
    await macroErrBrowser.close();
  }

  // =========================================================================
  // 5. WebGL-Disabled Map + Separate Tile/Font Blocked Map Isolation
  // =========================================================================
  const noGlBrowser = await launchChrome(['--disable-gpu', '--disable-webgl', '--disable-webgl2']);
  try {
    await setViewport(noGlBrowser.cdp, 1440, 900, false);
    await noGlBrowser.cdp.send('Page.navigate', { url: `${baseUrl}#/au/map` });
    assert(
      await waitForSelectorText(noGlBrowser.cdp, `document.body.innerText.includes('此设备暂时无法显示地图，可继续查阅矿山列表') && document.body.innerText.includes('重试地图')`),
      'U02 WebGL fallback'
    );
    await noGlBrowser.cdp.screenshot(join(OUT_DIR, '06_map_webgl_fallback_1440x900.png'));
    assert.equal(noGlBrowser.pageErrors.length, 0);
  } finally {
    await noGlBrowser.close();
  }

  const blockedNetBrowser = await launchChrome(['--use-gl=angle', '--use-angle=swiftshader']);
  try {
    await setViewport(blockedNetBrowser.cdp, 1440, 900, false);
    await blockedNetBrowser.cdp.send('Fetch.enable', {
      patterns: [
        { urlPattern: '*arcgisonline.com*' },
        { urlPattern: '*fonts.googleapis.com*' },
        { urlPattern: '*fonts.gstatic.com*' },
      ],
    });
    blockedNetBrowser.cdp.on('Fetch.requestPaused', async (params) => {
      await blockedNetBrowser.cdp.send('Fetch.failRequest', {
        requestId: params.requestId,
        errorReason: 'BlockedByClient',
      });
    });
    await blockedNetBrowser.cdp.send('Page.navigate', { url: `${baseUrl}#/au/map` });
    assert(
      await waitForSelectorText(blockedNetBrowser.cdp, `document.body.innerText.includes('紫金矿业') && document.querySelectorAll('aside button').length > 5`),
      'Tile & font blocked map keeps list usable'
    );
    assert.equal(blockedNetBrowser.pageErrors.length, 0);
  } finally {
    await blockedNetBrowser.close();
  }

  console.log('PASS e2e_verify (Round 3 dynamic matrix: live reload/copy/legacy/back-forward, copper benchmark gate, all-fresh/mixed/empty/frozen-demo, macro 404, WebGL & tile/font isolation).');
} finally {
  preview.proc.kill();
}
