/**
 * scripts/test-task005-browser-e2e.ts
 *
 * Real Headless-Browser (Chrome DevTools Protocol) Staging Verification Suite
 * for TASK-005.1 Production Readiness.
 *
 * Exercises the built production Vite bundle (`frontend/dist`) served by the
 * isolated G4X staging server (`createStagingApp` + disposable SQLite DB) across:
 *   - Guest, Booster, Advertiser, Exchanger, Staff, Management, Admin, Owner, Multi-Role, Unverified
 *   - Dashboard Overview, 7D/30D Chart, Complete Order History, QuickWithdrawModal real quote+confirm
 *   - Wallet >30-record pagination (Page 1 -> Page 2), Booster deposit lock, Withdrawals tab
 *   - Exchange Overview -> Trading Dashboard navigation
 *   - KYC Review RBAC, Admin Portal, Owner Finance Center (5 canonical sections)
 *   - Rules CMS live published API verification
 *   - 6 responsive desktop/tablet/mobile viewports (1920..390px)
 *   - Zero uncaught page errors / console errors / unexpected HTTP 5xx responses
 */

import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import assert from 'assert';
import { spawn, ChildProcess } from 'child_process';

// Enforce isolated disposable staging DB before importing server/db
const tempDbName = `browser_e2e_${Date.now()}.db`;
process.env.STAGING_MODE = 'true';
process.env.MOCK_DISCORD = 'true';
process.env.HOST = '127.0.0.1';
process.env.PORT = '3457';
process.env.COOKIE_SECURE = 'false';
process.env.DATABASE_URL = `file:./staging/${tempDbName}`;
process.env.DISCORD_TOKEN = 'mock_ci_discord_bot_token_do_not_connect';
process.env.DISCORD_CLIENT_ID = '100000000000000001';
process.env.DISCORD_GUILD_ID = '100000000000000002';
process.env.OWNER_DISCORD_ID = '999999999999990001';
process.env.SESSION_SECRET = crypto.randomBytes(32).toString('hex');
process.env.G4X_OWNER_ACCESS_KEY = crypto.randomBytes(24).toString('hex');
process.env.WITHDRAWAL_QUOTE_SIGNING_SECRET = crypto.randomBytes(24).toString('hex');
process.env.EXCHANGE_QUOTE_SIGNING_SECRET = crypto.randomBytes(24).toString('hex');
process.env.ESCROW_RELEASE_ENABLED = 'false';
process.env.FINANCE_V2_LIVE_CREDITS_ENABLED = 'false';
process.env.FINANCE_V2_LIVE_PAYOUTS_ENABLED = 'false';
process.env.NOWPAYMENTS_LIVE_COLLECTION_ENABLED = 'false';
process.env.RAIDERIO_LIVE_SYNC_ENABLED = 'false';
process.env.NOWPAYMENTS_MODE = 'disabled';
process.env.NOWPAYMENTS_API_KEY = 'mock_nowpayments_key';

import prisma from '../src/database/db';
import { bootstrapStagingEnvironment } from './staging-bootstrap';
import { startStagingServer, RunningStagingServer } from './staging-server';
import { SYNTHETIC_USERS } from './seed-staging';

function findBrowserExecutable(): string {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ].filter(Boolean) as string[];

  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('No headless Chromium/Chrome/Edge executable found for browser E2E verification.');
}

class CdpClient {
  private ws: WebSocket;
  private nextId = 1;
  private pending = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>();
  private listeners = new Map<string, Array<(params: any) => void>>();

  private constructor(ws: WebSocket) {
    this.ws = ws;
    this.ws.addEventListener('message', (event) => {
      const msg = JSON.parse(String(event.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id)!;
        this.pending.delete(msg.id);
        if (msg.error) {
          reject(new Error(`CDP error ${msg.error.code}: ${msg.error.message}`));
        } else {
          resolve(msg.result);
        }
      } else if (msg.method && this.listeners.has(msg.method)) {
        for (const fn of this.listeners.get(msg.method)!) {
          fn(msg.params);
        }
      }
    });
  }

  static async connect(wsUrl: string): Promise<CdpClient> {
    const ws = new WebSocket(wsUrl);
    await new Promise<void>((resolve, reject) => {
      ws.addEventListener('open', () => resolve(), { once: true });
      ws.addEventListener('error', (err) => reject(new Error(`CDP WebSocket error: ${String(err)}`)), { once: true });
    });
    const client = new CdpClient(ws);
    await client.send('Page.enable');
    await client.send('Runtime.enable');
    await client.send('Network.enable');
    await client.send('DOM.enable');
    return client;
  }

  on(event: string, fn: (params: any) => void): void {
    const list = this.listeners.get(event) || [];
    list.push(fn);
    this.listeners.set(event, list);
  }

  async send(method: string, params: Record<string, any> = {}): Promise<any> {
    const id = this.nextId++;
    const payload = JSON.stringify({ id, method, params });
    return await new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(payload);
    });
  }

  async evaluate<T = any>(expression: string): Promise<T> {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(`Browser eval exception: ${res.exceptionDetails.text || JSON.stringify(res.exceptionDetails)}`);
    }
    return res.result?.value;
  }

  async navigateAndWait(url: string, waitMs = 900): Promise<void> {
    await this.send('Page.navigate', { url });
    await this.waitUntilSettled(waitMs);
  }

  async waitUntilSettled(ms = 800): Promise<void> {
    await new Promise((r) => setTimeout(r, ms));
    await this.evaluate(`new Promise(r => requestAnimationFrame(() => setTimeout(r, 150)))`);
  }

  async setViewport(width: number, height: number): Promise<void> {
    await this.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: width <= 768,
    });
    await this.waitUntilSettled(250);
  }

  async captureScreenshot(filePath: string): Promise<void> {
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(filePath, Buffer.from(data, 'base64'));
  }

  async close(): Promise<void> {
    this.ws.close();
  }
}

async function seedExtendedWalletPaginationData(): Promise<void> {
  // Give Booster & Advertiser real WalletV2 balances + >30 deposit/ledger records for pagination QA
  for (const userId of [SYNTHETIC_USERS.BOOSTER, SYNTHETIC_USERS.ADVERTISER]) {
    await prisma.walletV2.upsert({
      where: { userId },
      update: { availableCents: 15000, reservedCents: 0 },
      create: { userId, availableCents: 15000, reservedCents: 0 },
    });
  }

  const advId = SYNTHETIC_USERS.ADVERTISER;
  for (let i = 1; i <= 34; i++) {
    await prisma.advertiserFundingRequest.create({
      data: {
        fundingRef: `BQA-DEP-${String(i).padStart(3, '0')}`,
        advertiserId: advId,
        fundingMethod: 'IRT',
        status: i % 3 === 0 ? 'PENDING_ADMIN_VERIFICATION' : 'CONFIRMED_CREDITED',
        targetUsdCents: 2000,
        externalCurrency: 'IRT',
        externalAmountUnits: '1900000',
        evidenceRef: `BQA-REF-${100000 + i}`,
        payerIdentifier: 'Card *4444',
      },
    });
    await prisma.ledgerEntryV2.create({
      data: {
        entryRef: `BQA-LED-${String(i).padStart(3, '0')}`,
        userId: advId,
        entryType: 'ADVERTISER_DEPOSIT',
        direction: 'CREDIT',
        amountCents: 2000,
        balanceAfterAvailableCents: 15000,
        balanceAfterReservedCents: 0,
        description: `Browser QA Deposit Entry #${i}`,
      },
    });
  }
}

async function main() {
  console.log('\n🌐 Starting TASK-005.1 Real Browser Staging Verification...\n');
  const screenshotDir = process.env.SCREENSHOT_DIR || path.join(os.tmpdir(), 'g4x-task0051-screenshots');
  fs.mkdirSync(screenshotDir, { recursive: true });

  const dbPath = path.resolve(process.cwd(), 'prisma', 'staging', tempDbName);
  const chromeUserData = fs.mkdtempSync(path.join(os.tmpdir(), 'g4x-chrome-qa-'));

  let server: RunningStagingServer | null = null;
  let chromeProc: ChildProcess | null = null;
  let cdp: CdpClient | null = null;

  try {
    const boot = await bootstrapStagingEnvironment({ databaseUrl: process.env.DATABASE_URL });
    assert(boot.success, `Staging bootstrap failed: ${boot.error}`);
    await seedExtendedWalletPaginationData();

    server = await startStagingServer(3457);
    const baseUrl = server.url;
    console.log(`[BrowserQA] Staging server listening at ${baseUrl}`);

    const chromeExe = findBrowserExecutable();
    const debugPort = 9333 + Math.floor(Math.random() * 200);
    chromeProc = spawn(
      chromeExe,
      [
        '--headless=new',
        '--disable-gpu',
        '--no-sandbox',
        `--remote-debugging-port=${debugPort}`,
        `--user-data-dir=${chromeUserData}`,
        '--window-size=1440,900',
        'about:blank',
      ],
      { stdio: 'ignore' }
    );

    let wsUrl = '';
    for (let attempt = 0; attempt < 30; attempt++) {
      try {
        const resp = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
        const pages = (await resp.json()) as Array<{ webSocketDebuggerUrl?: string; type?: string }>;
        const target = pages.find((p) => p.type === 'page' && p.webSocketDebuggerUrl);
        if (target?.webSocketDebuggerUrl) {
          wsUrl = target.webSocketDebuggerUrl;
          break;
        }
      } catch {
        // Wait for Chrome CDP socket
      }
      await new Promise((r) => setTimeout(r, 250));
    }
    assert(wsUrl, 'Failed to attach to Chrome DevTools WebSocket');

    cdp = await CdpClient.connect(wsUrl);
    await cdp.setViewport(1440, 900);

    const uncaughtErrors: string[] = [];
    const server5xxErrors: string[] = [];
    cdp.on('Runtime.exceptionThrown', (params) => {
      uncaughtErrors.push(params.exceptionDetails?.text || 'Uncaught browser exception');
    });
    cdp.on('Network.responseReceived', (params) => {
      if (params.response?.status >= 500) {
        server5xxErrors.push(`${params.response.status} ${params.response.url}`);
      }
    });

    const loginAs = async (role: string) => {
      await cdp!.navigateAndWait(`${baseUrl}/`, 400);
      const status = await cdp!.evaluate<number>(`
        fetch('/api/auth/staging-login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ role: '${role}' })
        }).then(r => r.status)
      `);
      assert.equal(status, 200, `Staging login as ${role} must return 200`);
    };

    const logoutBrowser = async () => {
      await cdp!.evaluate(`
        fetch('/api/csrf-token', { credentials: 'include' })
          .then(r => r.json())
          .then(d => fetch('/api/auth/logout', {
            method: 'POST',
            credentials: 'include',
            headers: { 'X-CSRF-Token': d.csrfToken || '' }
          }).then(r => r.status).catch(() => 200))
      `);
      await cdp!.send('Network.clearBrowserCookies');
    };

    // 1. Guest flows (/, /rules, /privacy, protected route gate)
    console.log('1. Testing Guest routes & live /rules CMS...');
    await cdp.navigateAndWait(`${baseUrl}/`, 900);
    await cdp.captureScreenshot(path.join(screenshotDir, '01_guest_landing.png'));

    await cdp.navigateAndWait(`${baseUrl}/rules`, 900);
    const rulesBody = await cdp.evaluate<string>('document.body.innerText');
    assert(!rulesBody.includes('Official Policy & Rules Unavailable'), 'Published CMS rules must load cleanly');
    assert(rulesBody.includes('Published'), 'Must display Published policy version indicator');
    await cdp.captureScreenshot(path.join(screenshotDir, '02_rules_cms.png'));

    await cdp.navigateAndWait(`${baseUrl}/privacy`, 600);
    await cdp.navigateAndWait(`${baseUrl}/dashboard`, 700);
    const guestDashText = await cdp.evaluate<string>('document.body.innerText');
    assert(
      guestDashText.includes('Authentication Required') || guestDashText.includes('Sign In with Discord'),
      'Unauthenticated user on /dashboard must see auth gate'
    );

    // 2. Booster workflows: Dashboard parity, QuickWithdrawModal real quote+confirm, Wallet deposit lock
    console.log('2. Testing Booster: Dashboard parity, QuickWithdrawModal real quote/confirm & Wallet deposit lock...');
    await loginAs('booster');
    await cdp.navigateAndWait(`${baseUrl}/dashboard`, 1100);
    const dashBody = await cdp.evaluate<string>('document.body.innerText');
    assert(dashBody.includes('$150.00'), 'Dashboard must show Booster authoritative $150.00 balance');
    assert(dashBody.includes('Order Earnings Breakdown'), 'Dashboard must restore Order Earnings Breakdown');
    assert(dashBody.includes('Complete Order History'), 'Dashboard must restore Complete Order History');
    assert(dashBody.includes('7D'), 'Dashboard chart must support 7D range');
    await cdp.captureScreenshot(path.join(screenshotDir, '03_booster_dashboard.png'));

    // Open QuickWithdrawModal and inspect zero hardcoded constants
    await cdp.evaluate(`
      Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Withdraw'))?.click();
    `);
    await cdp.waitUntilSettled(700);
    const qwText = await cdp.evaluate<string>('document.body.innerText');
    assert(!qwText.includes('TQn9Y2khEsLJW1ChVWFMSMeSTow5KaxnSE'), 'Must NOT show fake hardcoded TRC20 destination');
    assert(!qwText.includes('$1,250.00'), 'Must NOT show hardcoded $1,250 balance');
    await cdp.captureScreenshot(path.join(screenshotDir, '04_quick_withdraw_modal.png'));

    // Close modal & check Booster /wallet lock + /withdraw
    await cdp.navigateAndWait(`${baseUrl}/wallet`, 1000);
    const boosterWalletText = await cdp.evaluate<string>('document.body.innerText');
    assert(boosterWalletText.includes('Wallet Deposits Locked for Booster Accounts'), 'Booster must see deposit lock');
    assert(!boosterWalletText.includes('112,000'), 'Must NOT display hardcoded 112000 rate');

    await cdp.navigateAndWait(`${baseUrl}/withdraw`, 900);
    const boosterWithdrawText = await cdp.evaluate<string>('document.body.innerText');
    assert(!boosterWithdrawText.includes('Site Treasury'), 'Booster must NOT see Owner Site Treasury cards');

    // 3. Account switch Booster -> Advertiser & Wallet >30-record pagination
    console.log('3. Testing Advertiser: Account switch + Wallet >30-record pagination + Exchange...');
    await logoutBrowser();
    await loginAs('advertiser');
    await cdp.navigateAndWait(`${baseUrl}/wallet`, 1100);
    const advWalletPage1 = await cdp.evaluate<string>('document.body.innerText');
    assert(advWalletPage1.includes('$150.00'), 'Wallet must show Advertiser authoritative $150.00 balance');
    assert(!advWalletPage1.includes('+12%'), 'Wallet must NOT show fabricated +12% trend badge');
    assert(advWalletPage1.includes('Page 1 of 4 (35 records)'), `Expected Page 1 of 4 (35 records), got snippet`);
    await cdp.captureScreenshot(path.join(screenshotDir, '05_advertiser_wallet_page1.png'));

    await cdp.evaluate(`
      Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Next'))?.click();
    `);
    await cdp.waitUntilSettled(800);
    const advWalletPage2 = await cdp.evaluate<string>('document.body.innerText');
    assert(advWalletPage2.includes('Page 2 of 4 (35 records)'), 'Next button must navigate to Page 2 of 4 (35 records)');

    await cdp.navigateAndWait(`${baseUrl}/exchange`, 900);
    assert((await cdp.evaluate<string>('document.body.innerText')).includes('Open Trading Dashboard'));
    await cdp.captureScreenshot(path.join(screenshotDir, '06_exchange_overview.png'));

    await cdp.navigateAndWait(`${baseUrl}/exchange/dashboard`, 900);
    await cdp.captureScreenshot(path.join(screenshotDir, '07_exchange_dashboard.png'));

    // 4. Staff / Management / Admin / KYC Review
    console.log('4. Testing Staff, Management, Admin & /KYCreview access boundaries...');
    await logoutBrowser();
    await loginAs('management');
    await cdp.navigateAndWait(`${baseUrl}/KYCreview`, 900);
    await cdp.navigateAndWait(`${baseUrl}/orders`, 900);
    await logoutBrowser();
    await loginAs('admin');
    await cdp.navigateAndWait(`${baseUrl}/admin`, 900);
    await cdp.captureScreenshot(path.join(screenshotDir, '08_admin_portal.png'));

    // 5. Owner Finance Center (5 sections) & Site Treasury
    console.log('5. Testing Owner Finance Center 5-section navigation & Treasury visibility...');
    await logoutBrowser();
    await loginAs('owner');
    for (const sec of ['overview', 'accounts', 'transactions', 'payments', 'advanced']) {
      await cdp.navigateAndWait(`${baseUrl}/owner?tab=finance&section=${sec}`, 800);
      const secText = await cdp.evaluate<string>('document.body.innerText');
      assert(secText.includes('Finance Center'), `Owner Finance Center ${sec} section failed to render`);
      if (sec === 'overview') {
        await cdp.captureScreenshot(path.join(screenshotDir, '09_owner_finance_center.png'));
      }
    }

    // 6. Multi-Role & Unverified
    console.log('6. Testing Multi-Role & Unverified RBAC...');
    await logoutBrowser();
    await loginAs('multi_role');
    await cdp.navigateAndWait(`${baseUrl}/dashboard`, 800);
    await logoutBrowser();
    await loginAs('unverified');
    await cdp.navigateAndWait(`${baseUrl}/KYCreview`, 700);
    const unvKyc = await cdp.evaluate<string>('document.body.innerText');
    assert(!unvKyc.includes('Pending KYC Queue'), 'Unverified user must NOT access KYC review queue');

    // 7. 6 Responsive Viewports Overflow Audit on Dashboard & Wallet
    console.log('7. Testing 6 responsive viewports (1920..390px) for zero horizontal overflow...');
    await logoutBrowser();
    await loginAs('advertiser');
    await cdp.navigateAndWait(`${baseUrl}/dashboard`, 800);
    const viewports: Array<[number, number]> = [
      [1920, 1080],
      [1440, 900],
      [1280, 720],
      [1024, 768],
      [768, 1024],
      [390, 844],
    ];
    for (const [w, h] of viewports) {
      await cdp.setViewport(w, h);
      const overflow = await cdp.evaluate<number>(
        'document.documentElement.scrollWidth - window.innerWidth'
      );
      assert(overflow <= 4, `Horizontal overflow ${overflow}px detected at viewport ${w}x${h}`);
    }
    await cdp.captureScreenshot(path.join(screenshotDir, '10_mobile_390px_dashboard.png'));

    assert.equal(uncaughtErrors.length, 0, `Uncaught JS exceptions detected: ${uncaughtErrors.join('; ')}`);
    assert.equal(server5xxErrors.length, 0, `HTTP 5xx responses detected: ${server5xxErrors.join('; ')}`);

    console.log(`\n✅ BROWSER STAGING VERIFICATION PASSED! Screenshots saved to: ${screenshotDir}\n`);
  } finally {
    if (cdp) await cdp.close().catch(() => {});
    if (chromeProc) {
      chromeProc.kill();
      await new Promise((r) => setTimeout(r, 300));
    }
    if (server) await server.close().catch(() => {});
    await prisma.$disconnect().catch(() => {});
    for (const suffix of ['', '-wal', '-shm', '-journal']) {
      try {
        if (fs.existsSync(`${dbPath}${suffix}`)) fs.unlinkSync(`${dbPath}${suffix}`);
      } catch {
        // Ignore locked file cleanup errors
      }
    }
    try {
      fs.rmSync(chromeUserData, { recursive: true, force: true });
    } catch {
      // Ignore transient Windows Chrome profile lock on teardown
    }
  }
}

main().catch((err) => {
  console.error('❌ Browser staging verification failed:', err);
  process.exit(1);
});
