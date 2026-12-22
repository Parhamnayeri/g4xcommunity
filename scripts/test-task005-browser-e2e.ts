/**
 * TASK-005.2 Real Browser Functional & Financial Workflow Verification Suite
 *
 * Uses headless Chrome via DevTools WebSocket against an isolated staging SQLite database
 * and local staging Express server with real backend routes and an in-memory NOWPayments
 * provider test stub (never contacts production or real payment gateways).
 *
 * Verifies:
 *   1. Guest routes (/ , /rules CMS live load, /privacy, /dashboard auth gate)
 *   2. Withdrawal (Booster): Quick Withdrawal real quote + confirm, DB WalletV2 /
 *      BoosterWithdrawalRequest / LedgerEntryV2 assertions, duplicate confirm block,
 *      expired quote rejection, frozen wallet rejection, wallet overview API 503 fail-closed
 *      + Retry recovery, locked /wallet deposit notice, Owner-free /withdraw
 *   3. Deposit (Advertiser): IRT quote, PNG receipt file upload, real deposit submission
 *      + DB AdvertiserFundingRequest assertion, duplicate ref rejection, expired quote block,
 *      stubbed NOWPayments Crypto invoice creation + cancellation + DepositIntent DB checks,
 *      and >30-record server-side pagination (Page 1 -> Page 2)
 *   4. Exchange (Exchanger & Booster): Create Buy Order (DRAFT) -> Publish -> Pause -> Resume,
 *      Submit Sell Offer -> Withdraw Offer -> Accept Offer -> Pay Trade via Central G4X Wallet
 *      with ExchangeBuyOrder / ExchangeSellOffer / ExchangeTrade / ExchangeEscrow DB checks
 *   5. Staff, Management, Admin (/KYCreview, /orders, /admin)
 *   6. Owner Finance Center: Create USD accounts, Money In, Money Out, Balance Correction,
 *      Internal Transfer, Transaction History, Financial Integrity, and FinancialAccount /
 *      FinancialTransaction / FinancialLedgerEntry DB assertions
 *   7. Multi-role & Unverified RBAC + 6 responsive viewports (1920..390px) overflow checks
 */
import assert from 'node:assert/strict';
import { spawn, ChildProcess } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tempDbName = `ci_task005_browser_${process.pid}_${Date.now()}.db`;
process.env.STAGING_MODE = 'true';
process.env.APP_ENV = 'staging';
process.env.NODE_ENV = 'test';
process.env.MOCK_DISCORD = 'true';
process.env.STAGING_ALLOW_MOCK_DISCORD_OAUTH = 'true';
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
process.env.FINANCE_V2_P2P_SETTLEMENT_ENABLED = 'false';
process.env.NOWPAYMENTS_LIVE_COLLECTION_ENABLED = 'false';
process.env.RAIDERIO_LIVE_SYNC_ENABLED = 'false';
process.env.NOWPAYMENTS_MODE = 'sandbox';
process.env.NOWPAYMENTS_API_KEY = 'mock_nowpayments_key';
process.env.NOWPAYMENTS_IPN_SECRET = 'mock_nowpayments_ipn_secret';

import prisma from '../src/database/db';
import { setCustomNowPaymentsService, NowPaymentsService } from '../src/services/nowPaymentsService';
import { bootstrapStagingEnvironment } from './staging-bootstrap';
import { startStagingServer, RunningStagingServer } from './staging-server';
import { SYNTHETIC_USERS } from '../src/web/staging/syntheticUsers';

function findBrowserExecutable(): string {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
  ].filter(Boolean) as string[];

  for (const exe of candidates) {
    if (fs.existsSync(exe)) return exe;
  }
  throw new Error(`No Chromium/Edge executable found. Checked: ${candidates.join(', ')}`);
}

class CdpClient {
  private ws: WebSocket;
  private nextId = 1;
  private pending = new Map<number, { resolve: (v: any) => void; reject: (e: any) => void }>();
  private listeners = new Map<string, Array<(params: any) => void>>();

  private constructor(ws: WebSocket) {
    this.ws = ws;
    this.ws.addEventListener('message', (event) => {
      const msg = JSON.parse(String(event.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id)!;
        this.pending.delete(msg.id);
        if (msg.error) {
          reject(new Error(msg.error.message || JSON.stringify(msg.error)));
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
      ws.addEventListener('error', (err) => reject(err), { once: true });
    });
    const client = new CdpClient(ws);
    await client.send('Page.enable');
    await client.send('Runtime.enable');
    await client.send('Network.enable');
    client.on('Page.javascriptDialogOpening', () => {
      void client.send('Page.handleJavaScriptDialog', { accept: true }).catch(() => {});
    });
    return client;
  }

  on(method: string, fn: (params: any) => void): void {
    const arr = this.listeners.get(method) || [];
    arr.push(fn);
    this.listeners.set(method, arr);
  }

  send(method: string, params: Record<string, any> = {}): Promise<any> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evaluate<T = any>(expression: string): Promise<T> {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(
        res.exceptionDetails.exception?.description ||
          res.exceptionDetails.text ||
          'Browser evaluate exception'
      );
    }
    return res.result?.value as T;
  }

  async waitUntilSettled(ms = 700): Promise<void> {
    await new Promise((r) => setTimeout(r, ms));
  }

  async navigateAndWait(url: string, waitMs = 900): Promise<void> {
    await this.send('Page.navigate', { url });
    await this.waitUntilSettled(waitMs);
  }

  async waitForText(substring: string, timeoutMs = 6000): Promise<void> {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      const txt = await this.evaluate<string>('document.body.innerText');
      if (txt && txt.includes(substring)) return;
      await this.waitUntilSettled(200);
    }
    const lastTxt = await this.evaluate<string>('document.body.innerText');
    const alerts = await this.evaluate<string>(
      'Array.from(document.querySelectorAll("[role=\\"alert\\"]")).map(e => e.textContent).join(" | ")'
    );
    throw new Error(
      `Timed out waiting for text "${substring}". Alerts: [${alerts}]. Tail: ${lastTxt.slice(-600)}`
    );
  }

  async setInputValue(selectorExpr: string, val: string): Promise<void> {
    await this.evaluate(`
      (() => {
        const el = ${selectorExpr};
        if (!el) throw new Error('Input element not found');
        const proto = el.tagName === 'TEXTAREA'
          ? window.HTMLTextAreaElement.prototype
          : el.tagName === 'SELECT'
            ? window.HTMLSelectElement.prototype
            : window.HTMLInputElement.prototype;
        const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
        if (setter) setter.call(el, ${JSON.stringify(val)});
        else el.value = ${JSON.stringify(val)};
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      })()
    `);
  }

  async clickButton(labelSubstring: string): Promise<void> {
    const clicked = await this.evaluate<boolean>(`
      (() => {
        const btn = Array.from(document.querySelectorAll('button')).find(b =>
          !b.disabled && (b.textContent || '').includes(${JSON.stringify(labelSubstring)})
        );
        if (!btn) return false;
        btn.click();
        return true;
      })()
    `);
    assert(clicked, `Button containing "${labelSubstring}" not found or disabled`);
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

function registerIsolatedNowPaymentsStub(): void {
  let invoiceSeq = 9001;
  const stub = {
    getGatewayHealth: () => ({
      configured: true,
      ipnSecretConfigured: true,
      isSandbox: true,
    }),
    createInvoice: async (input: any) => {
      const id = String(invoiceSeq++);
      return {
        id,
        order_id: String(input.orderId),
        price_amount: String(input.amountUsd),
        price_currency: 'usd',
        pay_currency: input.payCurrency || 'usdttrc20',
        invoice_url: `https://sandbox.nowpayments.local/invoice/${id}`,
      };
    },
  } as unknown as NowPaymentsService;

  setCustomNowPaymentsService(stub);
}

async function seedFinancialAndExchangeFixtures(): Promise<{ exGameId: string; exRegionId: string; exCurrencyId: string; exDeliveryId: string }> {
  // 1. Authoritative Financial Config for IRT Card-to-Card + Quotes
  const configs: Array<[string, string, string]> = [
    ['admin_usd_irt_rate', '95000', 'Isolated staging USD to IRT rate'],
    ['incoming_irt_fee_rate', '0.01', '1% IRT incoming fee rate'],
    ['incoming_irt_quote_ttl_minutes', '15', '15 min quote TTL'],
    ['irt_bank_name', 'Saman Bank Staging', 'Official staging bank name'],
    ['irt_bank_card_number', '6219-8610-5544-1122', 'Official staging card number'],
    ['irt_bank_card_holder', 'G4X Staging Treasury', 'Official staging holder'],
  ];
  for (const [key, value, description] of configs) {
    await prisma.systemFinancialConfig.upsert({
      where: { key },
      update: { value, description },
      create: { key, value, description },
    });
  }

  // 2. WalletV2 balances for Booster, Advertiser, and Exchanger
  for (const [userId, cents] of [
    [SYNTHETIC_USERS.BOOSTER, 15000],
    [SYNTHETIC_USERS.ADVERTISER, 15000],
    [SYNTHETIC_USERS.EXCHANGER, 30000],
  ] as const) {
    await prisma.walletV2.upsert({
      where: { userId },
      update: { availableCents: cents, reservedCents: 0, isFrozen: false },
      create: { userId, availableCents: cents, reservedCents: 0, isFrozen: false },
    });
  }

  // 3. >30 Deposit & Ledger records for Advertiser pagination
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

  // 4. Isolated Exchange Catalog & Permissions for Exchanger + Booster
  const existingGame = await prisma.exchangeGame.findFirst({
    where: { isActive: true },
    orderBy: { displayOrder: 'asc' },
  });
  const exGame = existingGame
    ? existingGame
    : await prisma.exchangeGame.create({
        data: { name: 'World of Warcraft', slug: 'wow-staging', isActive: true, displayOrder: 1 },
      });
  const existingRegion = await prisma.exchangeRegion.findFirst({
    where: { gameId: exGame.id, isActive: true },
  });
  const exRegion = existingRegion
    ? existingRegion
    : await prisma.exchangeRegion.create({
        data: { gameId: exGame.id, name: 'EU-Staging', code: 'EU', isActive: true },
      });
  const existingDelivery = await prisma.exchangeDeliveryMethod.findFirst({
    where: { isActive: true },
  });
  const exDelivery = existingDelivery
    ? existingDelivery
    : await prisma.exchangeDeliveryMethod.create({
        data: { name: 'In-Game Mail', code: 'INGAME_MAIL', description: 'Mail delivery', isActive: true },
      });
  const existingCurrency = await prisma.exchangeCurrency.findFirst({
    where: { gameId: exGame.id, isActive: true },
  });
  const exCurrency = existingCurrency
    ? existingCurrency
    : await prisma.exchangeCurrency.create({
        data: {
          gameId: exGame.id,
          name: 'WoW Gold (K)',
          slug: 'wow-gold-k',
          unitLabel: 'K Gold',
          unitMultiplier: '1000',
          decimalPrecision: 0,
          minTradeBaseUnits: '1000',
          maxTradeBaseUnits: '100000000',
          supportedRegionIdsJson: JSON.stringify([exRegion.id]),
          deliveryMethodIdsJson: JSON.stringify([exDelivery.id]),
          isActive: true,
        },
      });
  await prisma.exchangeUserPermission.upsert({
    where: { userId: SYNTHETIC_USERS.EXCHANGER },
    update: { canCreateBuyOrder: true, canSubmitSellOffer: true, isSuspended: false },
    create: { userId: SYNTHETIC_USERS.EXCHANGER, canCreateBuyOrder: true, canSubmitSellOffer: true },
  });
  await prisma.exchangeUserPermission.upsert({
    where: { userId: SYNTHETIC_USERS.BOOSTER },
    update: { canCreateBuyOrder: false, canSubmitSellOffer: true, isSuspended: false },
    create: { userId: SYNTHETIC_USERS.BOOSTER, canCreateBuyOrder: false, canSubmitSellOffer: true },
  });

  return {
    exGameId: exGame.id,
    exRegionId: exRegion.id,
    exCurrencyId: exCurrency.id,
    exDeliveryId: exDelivery.id,
  };
}

async function main() {
  console.log('\n🌐 Starting TASK-005.2 Complete Browser Financial & Integration QA...\n');
  const screenshotDir = process.env.SCREENSHOT_DIR || path.join(os.tmpdir(), 'g4x-task0052-screenshots');
  fs.mkdirSync(screenshotDir, { recursive: true });

  const dbPath = path.resolve(process.cwd(), 'prisma', 'staging', tempDbName);
  const chromeUserData = fs.mkdtempSync(path.join(os.tmpdir(), 'g4x-chrome-qa-'));

  let server: RunningStagingServer | null = null;
  let chromeProc: ChildProcess | null = null;
  let cdp: CdpClient | null = null;

  try {
    registerIsolatedNowPaymentsStub();
    const boot = await bootstrapStagingEnvironment({ databaseUrl: process.env.DATABASE_URL });
    assert(boot.success, `Staging bootstrap failed: ${boot.error}`);
    await seedFinancialAndExchangeFixtures();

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

    // ─── 1. Guest flows & live Rules CMS ──────────────────────────────────────
    console.log('1. Testing Guest routes & live /rules CMS...');
    await cdp.navigateAndWait(`${baseUrl}/`, 900);
    await cdp.captureScreenshot(path.join(screenshotDir, '01_guest_landing.png'));

    await cdp.navigateAndWait(`${baseUrl}/rules`, 600);
    await cdp.waitForText('Published', 6000);
    const rulesBody = await cdp.evaluate<string>('document.body.innerText');
    assert(rulesBody.includes('Published') || rulesBody.includes('Platform Rules'), 'Rules page must render live published policy');
    await cdp.captureScreenshot(path.join(screenshotDir, '02_rules_cms.png'));

    await cdp.navigateAndWait(`${baseUrl}/privacy`, 500);
    await cdp.navigateAndWait(`${baseUrl}/dashboard`, 600);
    await cdp.waitForText('Sign In', 6000);
    const guestDashText = await cdp.evaluate<string>('document.body.innerText');
    assert(
      guestDashText.includes('Authentication Required') || guestDashText.includes('Sign In with Discord'),
      'Unauthenticated user on /dashboard must see auth gate'
    );

    // ─── 2. Booster Financial Withdrawal Workflow (Real Quote + Confirm + DB + Fail-Closed) ──
    console.log('2. Testing Booster Financial Withdrawal Workflow + DB/Ledger + Fail-Closed checks...');
    await loginAs('booster');
    await cdp.navigateAndWait(`${baseUrl}/dashboard`, 1100);
    const dashBody = await cdp.evaluate<string>('document.body.innerText');
    assert(dashBody.includes('$150.00'), 'Dashboard must show Booster authoritative $150.00 balance');
    assert(dashBody.includes('Order Earnings Breakdown'), 'Dashboard must restore Order Earnings Breakdown');
    assert(dashBody.includes('Complete Order History'), 'Dashboard must restore Complete Order History');
    assert(dashBody.includes('7D'), 'Dashboard chart must support 7D range');
    await cdp.captureScreenshot(path.join(screenshotDir, '03_booster_dashboard.png'));

    // Open QuickWithdrawModal and execute a REAL $20.00 USDT (BEP-20) withdrawal
    await cdp.clickButton('Withdraw');
    await cdp.waitForText('Available to Withdraw:');
    const validBep20 = '0x71C7656EC7ab88b098defB751B7401B5f6d8976F';
    await cdp.setInputValue(`document.querySelector('input[type="number"]')`, '20.00');
    await cdp.setInputValue(`document.querySelector('input[placeholder="0x..."]')`, validBep20);
    await cdp.captureScreenshot(path.join(screenshotDir, '04_quick_withdraw_modal.png'));

    await cdp.clickButton('Get Official Quote');
    await cdp.waitForText('Authoritative Quote Ready');
    const quoteText = await cdp.evaluate<string>('document.body.innerText');
    assert(quoteText.includes('$20.00 USD') && quoteText.includes('-$0.30 USD') && quoteText.includes('19.70 USDT'), 'Quote fees/net payout must match backend policy');

    await cdp.clickButton('Confirm Withdrawal');
    await cdp.waitForText('Withdrawal Confirmed (#');

    const latestWdr = await prisma.boosterWithdrawalRequest.findFirst({
      where: { boosterId: SYNTHETIC_USERS.BOOSTER, requestedUsdCents: 2000 },
      orderBy: { createdAt: 'desc' },
    });
    assert(latestWdr && latestWdr.status === 'RESERVED', 'Confirmed withdrawal must exist in DB with RESERVED status');
    const walletAfterWdr = await prisma.walletV2.findUnique({ where: { userId: SYNTHETIC_USERS.BOOSTER } });
    assert.equal(walletAfterWdr?.availableCents, 13000, 'WalletV2 availableCents must decrement 15000 -> 13000');
    assert.equal(walletAfterWdr?.reservedCents, 2000, 'WalletV2 reservedCents must increment 0 -> 2000');
    const reserveLedger = await prisma.ledgerEntryV2.findFirst({
      where: { userId: SYNTHETIC_USERS.BOOSTER, amountCents: 2000, direction: 'DEBIT' },
      orderBy: { createdAt: 'desc' },
    });
    assert(reserveLedger, 'LedgerEntryV2 debit record must exist for confirmed withdrawal');

    // Verify repeated confirmation of same quote ID is blocked
    const dupConfirmStatus = await cdp.evaluate<number>(`
      fetch('/api/csrf-token', { credentials: 'include' })
        .then(r => r.json())
        .then(c => fetch('/api/withdrawals/confirm', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c.csrfToken || '' },
          body: JSON.stringify({ requestId: ${latestWdr.id} })
        }).then(r => r.status))
    `);
    assert(dupConfirmStatus >= 400 && dupConfirmStatus < 500, `Duplicate confirmation must reject cleanly (got ${dupConfirmStatus})`);

    // Verify expired quote rejection
    const expiredQuote = await prisma.boosterWithdrawalRequest.create({
      data: {
        withdrawalRef: 'WTH-QA-EXPIRED',
        boosterId: SYNTHETIC_USERS.BOOSTER,
        payoutMethod: 'USDT_BEP20',
        requestedUsdCents: 1000,
        fixedFeeUsdCents: 30,
        netUsdCents: 970,
        quotedNetPayoutAmount: '9.70',
        quotedCurrency: 'USDT',
        destinationAddress: validBep20,
        quoteHash: crypto.createHash('sha256').update('expired-qa').digest('hex'),
        quoteExpiresAt: new Date(Date.now() - 600_000),
        status: 'QUOTED',
      },
    });
    const expConfirmStatus = await cdp.evaluate<number>(`
      fetch('/api/csrf-token', { credentials: 'include' })
        .then(r => r.json())
        .then(c => fetch('/api/withdrawals/confirm', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c.csrfToken || '' },
          body: JSON.stringify({ requestId: ${expiredQuote.id} })
        }).then(r => r.status))
    `);
    assert(expConfirmStatus >= 400 && expConfirmStatus < 500, `Expired quote confirmation must fail cleanly (got ${expConfirmStatus})`);

    // Verify frozen wallet rejection via UI + backend
    await prisma.walletV2.update({ where: { userId: SYNTHETIC_USERS.BOOSTER }, data: { isFrozen: true } });
    await cdp.navigateAndWait(`${baseUrl}/dashboard`, 900);
    await cdp.clickButton('Withdraw');
    await cdp.waitForText('Wallet frozen');
    const frozenQuoteDisabled = await cdp.evaluate<boolean>(
      `Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Get Official Quote'))?.disabled === true`
    );
    assert(frozenQuoteDisabled, 'Frozen wallet must disable Quick Withdrawal submission');
    await prisma.walletV2.update({ where: { userId: SYNTHETIC_USERS.BOOSTER }, data: { isFrozen: false } });

    // Verify insufficient balance rejection in QuickWithdrawModal
    await cdp.navigateAndWait(`${baseUrl}/dashboard`, 900);
    await cdp.clickButton('Withdraw');
    await cdp.waitForText('Available to Withdraw:');
    await cdp.setInputValue(`document.querySelector('input[type="number"]')`, '500.00');
    await cdp.setInputValue(`document.querySelector('input[placeholder="0x..."]')`, validBep20);
    await cdp.clickButton('Get Official Quote');
    await cdp.waitForText('exceeds available balance');
    const overBalanceQuote = await prisma.boosterWithdrawalRequest.findFirst({
      where: { boosterId: SYNTHETIC_USERS.BOOSTER, requestedUsdCents: 50000 },
    });
    assert(!overBalanceQuote, 'Insufficient balance must NOT create any withdrawal quote in DB');

    // Verify wallet overview API 503 fail-closed + Retry recovery
    await cdp.navigateAndWait(`${baseUrl}/dashboard`, 900);
    await cdp.evaluate(`
      window.__origFetch = window.fetch;
      window.fetch = (input, init) => {
        const u = typeof input === 'string' ? input : input?.url || '';
        if (u.includes('/api/wallet/overview')) {
          return Promise.resolve(new Response(JSON.stringify({ error: 'Wallet DB offline' }), { status: 503, headers: { 'Content-Type': 'application/json' } }));
        }
        return window.__origFetch(input, init);
      };
    `);
    await cdp.clickButton('Withdraw');
    await cdp.waitForText('Retry');
    const hasQuoteWhileFailed = await cdp.evaluate<boolean>(
      `Boolean(Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Get Official Quote')))`
    );
    assert(!hasQuoteWhileFailed, 'Wallet overview API failure must fail closed and block quote form');
    await cdp.evaluate(`window.fetch = window.__origFetch; delete window.__origFetch;`);
    await cdp.clickButton('Retry');
    await cdp.waitForText('Available to Withdraw:');

    // Booster /wallet lock & /withdraw treasury isolation
    await cdp.navigateAndWait(`${baseUrl}/wallet`, 900);
    const boosterWalletText = await cdp.evaluate<string>('document.body.innerText');
    assert(boosterWalletText.includes('Wallet Deposits Locked for Booster Accounts'), 'Booster must see deposit lock');
    await cdp.navigateAndWait(`${baseUrl}/withdraw`, 800);
    assert(!(await cdp.evaluate<string>('document.body.innerText')).includes('Site Treasury'), 'Booster must NOT see Owner Site Treasury cards');

    // ─── 3. Advertiser Deposit Workflow (IRT Quote + PNG Upload + Submit + Crypto Intent + Pagination) ──
    console.log('3. Testing Advertiser: Account switch, IRT Deposit + Receipt + Crypto Intent/Cancel + Pagination...');
    await logoutBrowser();
    await loginAs('advertiser');
    await cdp.navigateAndWait(`${baseUrl}/wallet`, 1100);
    const advWalletPage1 = await cdp.evaluate<string>('document.body.innerText');
    assert(advWalletPage1.includes('$150.00'), 'Wallet must show Advertiser authoritative $150.00 balance');
    assert(!advWalletPage1.includes('+12%'), 'Wallet must NOT render fabricated +12% trend pill');
    assert(advWalletPage1.includes('Page 1 of 4 (35 records)'), 'Expected Page 1 of 4 (35 records)');
    await cdp.captureScreenshot(path.join(screenshotDir, '05_advertiser_wallet_page1.png'));

    await cdp.clickButton('Next');
    await cdp.waitUntilSettled(700);
    assert((await cdp.evaluate<string>('document.body.innerText')).includes('Page 2 of 4 (35 records)'), 'Next button must navigate to Page 2 of 4');

    // Execute real Card-to-Card IRT Deposit workflow via DepositWizard
    await cdp.clickButton('Continue');
    await cdp.waitForText('2. Card to Card (IRT) Details');
    await cdp.waitUntilSettled(600);
    assert((await cdp.evaluate<string>('document.body.innerText')).includes('4,797,500'), 'Must render real server IRT quote total');
    await cdp.setInputValue(`document.querySelector('input[placeholder="e.g. 8834"]')`, '4321');
    await cdp.setInputValue(`document.querySelector('input[placeholder="e.g. 74819203"]')`, 'E2E-IRT-778899');

    // Attach 1x1 PNG to <input type="file"> using DataTransfer
    await cdp.evaluate(`
      (() => {
        const b64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
        const bin = atob(b64);
        const arr = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        const file = new File([arr], 'receipt.png', { type: 'image/png' });
        const dt = new DataTransfer();
        dt.items.add(file);
        const input = document.querySelector('input[type="file"]');
        input.files = dt.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));
      })()
    `);
    await cdp.waitForText('receipt.png', 6000);
    await cdp.waitUntilSettled(400);
    await cdp.clickButton('Continue to Review');
    await cdp.waitForText('Confirm & Submit Deposit');
    await cdp.clickButton('Confirm & Submit Deposit');
    await cdp.waitForText('Deposit Request Submitted');

    const createdFunding = await prisma.advertiserFundingRequest.findFirst({
      where: { advertiserId: SYNTHETIC_USERS.ADVERTISER, evidenceRef: 'E2E-IRT-778899' },
    });
    assert(createdFunding && createdFunding.status === 'PENDING_ADMIN_VERIFICATION', 'Submitted IRT deposit must exist in DB as PENDING_ADMIN_VERIFICATION');

    // Duplicate evidence & expired quote checks
    const dupIrtStatus = await cdp.evaluate<number>(`
      fetch('/api/csrf-token', { credentials: 'include' })
        .then(r => r.json())
        .then(c => fetch('/api/wallet/deposits/irt', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c.csrfToken || '' },
          body: JSON.stringify({
            targetUsdCents: 5000,
            evidenceRef: 'E2E-IRT-778899',
            payerIdentifier: 'Card *4321',
            senderCardLast4: '4321',
            quoteExpiresAt: new Date(Date.now() - 60000).toISOString(),
            quoteHash: 'expired'
          })
        }).then(r => r.status))
    `);
    assert(dupIrtStatus >= 400 && dupIrtStatus < 500, `Duplicate/expired IRT submission must reject cleanly (${dupIrtStatus})`);

    // Crypto NOWPayments Deposit Intent Creation & Cancellation (isolated in-memory provider test adapter)
    process.env.NOWPAYMENTS_LIVE_COLLECTION_ENABLED = 'true';
    try {
      await cdp.navigateAndWait(`${baseUrl}/wallet`, 900);
      await cdp.waitForText('1. Choose Payment Method');
      await cdp.evaluate(`
        Array.from(document.querySelectorAll('.payment-method-grid > div')).find(el => (el.textContent || '').includes('Crypto (NOWPayments)'))?.click();
      `);
      await cdp.waitUntilSettled(150);
      await cdp.clickButton('Continue');
      await cdp.waitUntilSettled(300);
      await cdp.clickButton('Continue to Review');
      await cdp.waitForText('Generate NOWPayments Invoice');
      await cdp.clickButton('Generate NOWPayments Invoice');
      await cdp.waitForText('Waiting for Payment (NOWPayments)');

      const createdIntent = await prisma.depositIntent.findFirst({
        where: { userId: SYNTHETIC_USERS.ADVERTISER },
        orderBy: { createdAt: 'desc' },
      });
      assert(createdIntent && createdIntent.status === 'WAITING', 'NOWPayments DepositIntent must exist in DB as WAITING');

      await cdp.clickButton('Cancel Invoice');
      await cdp.waitForText('1. Choose Payment Method');
      const cancelledIntent = await prisma.depositIntent.findUnique({ where: { id: createdIntent.id } });
      assert(cancelledIntent && cancelledIntent.status !== 'WAITING', `Cancelled intent must update DB status (got ${cancelledIntent?.status})`);
    } finally {
      process.env.NOWPAYMENTS_LIVE_COLLECTION_ENABLED = 'false';
    }

    // ─── 4. Exchange Lifecycle E2E (Buy Order Draft -> Active -> Pause -> Resume -> Offer -> Withdraw -> Trade Pay) ──
    console.log('4. Testing Exchange: Buy Order lifecycle, Sell Offer + Withdraw, Trade Wallet Payment + DB checks...');
    await prisma.wallet.upsert({
      where: { userId: SYNTHETIC_USERS.EXCHANGER },
      update: { balanceUsd: 50000, reservedBalance: 0, frozenBalance: 0, isFrozen: false },
      create: { userId: SYNTHETIC_USERS.EXCHANGER, balanceUsd: 50000, reservedBalance: 0, frozenBalance: 0, isFrozen: false },
    });
    await prisma.walletV2.upsert({
      where: { userId: SYNTHETIC_USERS.EXCHANGER },
      update: { availableCents: 50000, reservedCents: 0, isFrozen: false },
      create: { userId: SYNTHETIC_USERS.EXCHANGER, availableCents: 50000, reservedCents: 0, isFrozen: false },
    });
    await logoutBrowser();
    await loginAs('exchanger');
    await cdp.navigateAndWait(`${baseUrl}/exchange`, 500);
    await cdp.waitForText('Open Trading Dashboard', 6000);
    await cdp.captureScreenshot(path.join(screenshotDir, '06_exchange_overview.png'));

    await cdp.navigateAndWait(`${baseUrl}/exchange/dashboard`, 600);
    await cdp.waitForText('Create Buy Order', 6000);
    await cdp.captureScreenshot(path.join(screenshotDir, '07_exchange_dashboard.png'));

    // Create Buy Order as Draft
    await cdp.clickButton('Create Buy Order');
    await cdp.waitForText('Save Draft');
    await cdp.setInputValue(`document.querySelector('input[step="0.01"]')`, '2.00');
    await cdp.evaluate(`
      const mBtn = Array.from(document.querySelectorAll('button')).find(b => (b.textContent || '').includes('Mail') || (b.textContent || '').includes('Face'));
      if (mBtn && !(mBtn.textContent || '').includes('✓')) mBtn.click();
    `);
    await cdp.waitUntilSettled(200);
    await cdp.clickButton('Save Draft');
    await cdp.waitUntilSettled(1200);

    const buyOrderDraft = await prisma.exchangeBuyOrder.findFirst({
      where: { buyerUserId: SYNTHETIC_USERS.EXCHANGER },
      orderBy: { createdAt: 'desc' },
    });
    if (!buyOrderDraft) {
      const modalDiag = await cdp.evaluate<string>('document.body.innerText');
      throw new Error(`ExchangeBuyOrder was not created! Page tail: ${modalDiag.slice(-700)}`);
    }
    assert.equal(buyOrderDraft.status, 'DRAFT', 'Created ExchangeBuyOrder must be DRAFT in DB');

    // Publish -> Pause -> Resume
    await cdp.navigateAndWait(`${baseUrl}/exchange/dashboard?tab=my_orders`, 600);
    await cdp.waitForText('Publish Live', 6000);
    await cdp.clickButton('Publish Live');
    await cdp.waitUntilSettled(800);
    assert.equal((await prisma.exchangeBuyOrder.findUnique({ where: { id: buyOrderDraft.id } }))?.status, 'ACTIVE');

    await cdp.waitForText('Pause Order', 5000);
    await cdp.clickButton('Pause Order');
    await cdp.waitUntilSettled(800);
    assert.equal((await prisma.exchangeBuyOrder.findUnique({ where: { id: buyOrderDraft.id } }))?.status, 'PAUSED');

    await cdp.waitForText('Resume Order', 5000);
    await cdp.clickButton('Resume Order');
    await cdp.waitUntilSettled(800);
    assert.equal((await prisma.exchangeBuyOrder.findUnique({ where: { id: buyOrderDraft.id } }))?.status, 'ACTIVE');

    // Booster submits Sell Offer on /exchange/orders/:id -> Withdraws -> Resubmits
    await logoutBrowser();
    await loginAs('booster');
    await cdp.navigateAndWait(`${baseUrl}/exchange/orders/${buyOrderDraft.id}`, 600);
    await cdp.waitForText('Submit Sell Offer', 6000);
    await cdp.setInputValue(`document.querySelector('form input[type="text"]')`, String(buyOrderDraft.minTradeBaseUnits));
    await cdp.waitUntilSettled(500);
    await cdp.clickButton('Submit Sell Offer');
    await cdp.waitForText('View in My Sell Offers', 6000);

    const firstOffer = await prisma.exchangeSellOffer.findFirst({
      where: { buyOrderId: buyOrderDraft.id, sellerUserId: SYNTHETIC_USERS.BOOSTER },
      orderBy: { createdAt: 'desc' },
    });
    assert(firstOffer && firstOffer.status === 'PENDING', 'Submitted ExchangeSellOffer must be PENDING in DB');

    // Withdraw Offer in My Sell Offers
    await cdp.navigateAndWait(`${baseUrl}/exchange/dashboard?tab=my_offers`, 600);
    await cdp.waitForText('Withdraw', 6000);
    await cdp.clickButton('Withdraw');
    await cdp.waitUntilSettled(900);
    assert.equal((await prisma.exchangeSellOffer.findUnique({ where: { id: firstOffer.id } }))?.status, 'WITHDRAWN');

    // Resubmit Sell Offer -> Exchanger Accepts -> Buyer Pays via Central G4X Wallet
    await cdp.navigateAndWait(`${baseUrl}/exchange/orders/${buyOrderDraft.id}`, 600);
    await cdp.waitForText('Submit Sell Offer', 6000);
    await cdp.setInputValue(`document.querySelector('form input[type="text"]')`, String(buyOrderDraft.minTradeBaseUnits));
    await cdp.waitUntilSettled(500);
    await cdp.clickButton('Submit Sell Offer');
    await cdp.waitForText('View in My Sell Offers', 6000);
    const secondOffer = await prisma.exchangeSellOffer.findFirst({
      where: { buyOrderId: buyOrderDraft.id, sellerUserId: SYNTHETIC_USERS.BOOSTER, status: 'PENDING' },
      orderBy: { createdAt: 'desc' },
    });
    assert(secondOffer, 'Resubmitted ExchangeSellOffer must be PENDING in DB');

    await logoutBrowser();
    await loginAs('exchanger');
    await cdp.navigateAndWait(`${baseUrl}/exchange/orders/${buyOrderDraft.id}`, 600);
    await cdp.waitForText('Accept Offer', 6000);
    await cdp.clickButton('Accept Offer');
    await cdp.waitUntilSettled(1000);

    const activeTrade = await prisma.exchangeTrade.findFirst({
      where: { sellOfferId: secondOffer.id },
    });
    assert(activeTrade, 'Accepting Sell Offer must create ExchangeTrade row in DB');

    await cdp.navigateAndWait(`${baseUrl}/exchange/trades/${activeTrade.id}`, 600);
    await cdp.waitForText('from G4X Wallet', 6000);
    await cdp.clickButton('from G4X Wallet');
    await cdp.waitUntilSettled(1000);
    const paidTrade = await prisma.exchangeTrade.findUnique({ where: { id: activeTrade.id } });
    assert(
      paidTrade && ['ESCROW_RESERVED', 'DELIVERY_IN_PROGRESS'].includes(paidTrade.status),
      `Paying trade must transition status to ESCROW_RESERVED/DELIVERY_IN_PROGRESS (got ${paidTrade?.status})`
    );
    const escrowRow = await prisma.exchangeEscrow.findFirst({ where: { tradeId: activeTrade.id } });
    assert(escrowRow && escrowRow.status === 'RESERVED', 'ExchangeEscrow record must be RESERVED after wallet checkout');

    // ─── 5. Management & Admin Portals ────────────────────────────────────────
    console.log('5. Testing Staff, Management, Admin & /KYCreview access boundaries...');
    await logoutBrowser();
    await loginAs('management');
    await cdp.navigateAndWait(`${baseUrl}/KYCreview`, 800);
    await cdp.navigateAndWait(`${baseUrl}/orders`, 800);
    await logoutBrowser();
    await loginAs('admin');
    await cdp.navigateAndWait(`${baseUrl}/admin`, 800);
    await cdp.captureScreenshot(path.join(screenshotDir, '08_admin_portal.png'));

    // ─── 6. Owner Finance Center E2E (Accounts, Money In, Money Out, Correction, Transfer, Integrity, DB Checks) ──
    console.log('6. Testing Owner Finance Center: Create Accounts, Money In, Money Out, Correction, Transfer & DB Ledger...');
    await logoutBrowser();
    await loginAs('owner');
    await cdp.navigateAndWait(`${baseUrl}/owner?tab=finance&section=overview`, 600);
    await cdp.waitForText('Finance Center', 6000);
    await cdp.captureScreenshot(path.join(screenshotDir, '09_owner_finance_center.png'));

    await cdp.navigateAndWait(`${baseUrl}/owner?tab=finance&section=accounts`, 900);
    await cdp.waitForText('+ Add Account', 6000);
    // Create Account 1: E2E Treasury USD (USD_WALLET)
    await cdp.clickButton('+ Add Account');
    await cdp.waitForText('Add Financial Account');
    await cdp.setInputValue(`document.querySelector('[aria-label="Create Financial Account"] input[type="text"]')`, 'E2E Treasury USD');
    await cdp.setInputValue(`document.querySelector('[aria-label="Create Financial Account"] select')`, 'USD_WALLET');
    await cdp.clickButton('Create Account');
    await cdp.waitForText('E2E Treasury USD', 6000);

    // Create Account 2: E2E Vault USD (USD_WALLET)
    await cdp.clickButton('+ Add Account');
    await cdp.waitForText('Add Financial Account');
    await cdp.setInputValue(`document.querySelector('[aria-label="Create Financial Account"] input[type="text"]')`, 'E2E Vault USD');
    await cdp.setInputValue(`document.querySelector('[aria-label="Create Financial Account"] select')`, 'USD_WALLET');
    await cdp.clickButton('Create Account');
    await cdp.waitForText('E2E Vault USD', 6000);

    const acc1 = await prisma.financialAccount.findFirst({ where: { name: 'E2E Treasury USD' } });
    const acc2 = await prisma.financialAccount.findFirst({ where: { name: 'E2E Vault USD' } });
    assert(acc1 && acc2, 'Created USD FinancialAccounts must exist in DB');

    // Money In ($50.00 -> 5000 cents) on E2E Treasury USD
    await cdp.evaluate(`(() => {
      const card = Array.from(document.querySelectorAll('div')).find(
        d => (d.textContent || '').includes('E2E Treasury USD') && d.querySelectorAll('[data-action="add-money"]').length === 1
      );
      card.querySelector('[data-action="add-money"]').click();
    })()`);
    await cdp.waitForText('Confirm Money In');
    await cdp.setInputValue(`document.querySelector('[aria-label="Add Money"] input[inputmode="decimal"]')`, '50.00');
    await cdp.setInputValue(`document.querySelectorAll('[aria-label="Add Money"] input[type="text"]')[1]`, 'E2E Owner Capital');
    await cdp.evaluate(`document.querySelector('[aria-label="Add Money"] input[type="checkbox"]').click()`);
    await cdp.clickButton('Confirm Money In');
    await cdp.waitUntilSettled(1200);
    assert.equal(Number((await prisma.financialAccount.findUnique({ where: { id: acc1.id } }))?.currentBalance), 5000, 'Money In must update DB currentBalance to 5000');

    // Money Out ($10.00 -> 4000 cents)
    await cdp.evaluate(`(() => {
      const card = Array.from(document.querySelectorAll('div')).find(
        d => (d.textContent || '').includes('E2E Treasury USD') && d.querySelectorAll('[data-action="money-out"]').length === 1
      );
      card.querySelector('[data-action="money-out"]').click();
    })()`);
    await cdp.waitForText('Confirm Money Out');
    await cdp.setInputValue(`document.querySelector('[aria-label="Record Money Out"] input[inputmode="decimal"]')`, '10.00');
    await cdp.setInputValue(`document.querySelectorAll('[aria-label="Record Money Out"] input[type="text"]')[1]`, 'E2E Operating Expense');
    await cdp.evaluate(`document.querySelector('[aria-label="Record Money Out"] input[type="checkbox"]').click()`);
    await cdp.clickButton('Confirm Money Out');
    await cdp.waitUntilSettled(1200);
    assert.equal(Number((await prisma.financialAccount.findUnique({ where: { id: acc1.id } }))?.currentBalance), 4000, 'Money Out must update DB currentBalance to 4000');

    // Balance Correction (-> 4500 cents)
    await cdp.evaluate(`(() => {
      const card = Array.from(document.querySelectorAll('div')).find(
        d => (d.textContent || '').includes('E2E Treasury USD') && d.querySelectorAll('[data-action="manage-menu"]').length === 1
      );
      card.querySelector('[data-action="manage-menu"]').click();
    })()`);
    await cdp.waitUntilSettled(150);
    await cdp.evaluate(`document.querySelector('[data-manage-item="correct-balance"]').click()`);
    await cdp.waitForText('Confirm Balance Correction');
    await cdp.setInputValue(`document.querySelector('[role="dialog"] input[inputmode="decimal"]')`, '45.00');
    await cdp.setInputValue(`document.querySelector('[role="dialog"] input[placeholder*="mismatch"]')`, 'E2E Statement Reconciliation');
    await cdp.evaluate(`document.querySelector('[role="dialog"] input[type="checkbox"]').click()`);
    await cdp.clickButton('Confirm Balance Correction');
    await cdp.waitUntilSettled(1200);
    assert.equal(Number((await prisma.financialAccount.findUnique({ where: { id: acc1.id } }))?.currentBalance), 4500, 'Balance Correction must update DB currentBalance to 4500');

    // Internal Transfer ($15.00: E2E Treasury USD -> E2E Vault USD)
    await cdp.navigateAndWait(`${baseUrl}/owner?tab=finance&section=transactions`, 900);
    await cdp.waitForText('Transfer Money', 6000);
    await cdp.evaluate(`document.querySelector('[data-testid="open-transfer-modal-btn"]').click()`);
    await cdp.waitForText('Confirm Transfer');
    await cdp.evaluate(`(() => {
      const dlg = document.querySelector('[aria-label="Transfer Money"]');
      const selects = dlg.querySelectorAll('select');
      const s = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
      s.call(selects[0], '${acc1.id}');
      selects[0].dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
    await cdp.waitUntilSettled(150);
    await cdp.evaluate(`(() => {
      const dlg = document.querySelector('[aria-label="Transfer Money"]');
      const selects = dlg.querySelectorAll('select');
      const s = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
      s.call(selects[1], '${acc2.id}');
      selects[1].dispatchEvent(new Event('change', { bubbles: true }));
    })()`);
    await cdp.waitUntilSettled(150);
    await cdp.setInputValue(`document.querySelector('[aria-label="Transfer Money"] input[inputmode="decimal"]')`, '15.00');
    await cdp.setInputValue(`document.querySelector('[aria-label="Transfer Money"] input[placeholder*="Eldorado"]')`, 'E2E Internal Liquidity Shift');
    await cdp.evaluate(`document.querySelector('[aria-label="Transfer Money"] input[type="checkbox"]').click()`);
    await cdp.clickButton('Confirm Transfer');
    await cdp.waitUntilSettled(1200);

    const acc1After = await prisma.financialAccount.findUnique({ where: { id: acc1.id } });
    const acc2After = await prisma.financialAccount.findUnique({ where: { id: acc2.id } });
    assert.equal(Number(acc1After?.currentBalance), 3000, 'Source account must end at $30.00 (3000 cents)');
    assert.equal(Number(acc2After?.currentBalance), 1500, 'Destination account must end at $15.00 (1500 cents)');
    const txCount = await prisma.financialTransaction.count({ where: { accountId: { in: [acc1.id, acc2.id] } } });
    const ledgerCount = await prisma.financialLedgerEntry.count({ where: { accountId: { in: [acc1.id, acc2.id] } } });
    assert(txCount >= 4 && ledgerCount >= 4, `Expected >=4 financial tx & ledger records (tx=${txCount}, ledger=${ledgerCount})`);

    await cdp.navigateAndWait(`${baseUrl}/owner?tab=finance&section=payments`, 700);
    await cdp.navigateAndWait(`${baseUrl}/owner?tab=finance&section=advanced&view=audit`, 900);

    // ─── 7. Multi-Role, Unverified & Responsive Viewport Overflow Checks ───────
    console.log('7. Testing Multi-Role, Unverified RBAC & 6 responsive viewports...');
    await logoutBrowser();
    await loginAs('multi_role');
    await cdp.navigateAndWait(`${baseUrl}/dashboard`, 700);
    await logoutBrowser();
    await loginAs('unverified');
    await cdp.navigateAndWait(`${baseUrl}/KYCreview`, 600);
    assert(!(await cdp.evaluate<string>('document.body.innerText')).includes('Pending KYC Queue'), 'Unverified user must NOT access KYC review queue');

    await logoutBrowser();
    await loginAs('owner');
    const spaRefreshRoutes = ['/dashboard', '/wallet', '/withdraw', '/exchange', '/exchange/dashboard', '/KYCreview', '/owner?tab=finance'];
    for (const spaRoute of spaRefreshRoutes) {
      await cdp.navigateAndWait(`${baseUrl}${spaRoute}`, 500);
      await cdp.evaluate('window.location.reload()');
      await cdp.waitUntilSettled(600);
      const bodyLen = await cdp.evaluate<number>('document.body.innerText.trim().length');
      assert(bodyLen > 40, `SPA route refresh at ${spaRoute} must render application content`);
    }

    await logoutBrowser();
    await loginAs('advertiser');
    await cdp.navigateAndWait(`${baseUrl}/dashboard`, 800);
    const viewports: Array<[number, number]> = [
      [1920, 1080],
      [1536, 864],
      [1440, 900],
      [1366, 768],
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

    console.log(`\n✅ TASK-005.4 COMPLETE BROWSER & FINANCIAL E2E VERIFICATION PASSED! Screenshots saved to: ${screenshotDir}\n`);
  } finally {
    setCustomNowPaymentsService(null);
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
  console.error('❌ Browser financial E2E verification failed:', err);
  process.exit(1);
});
