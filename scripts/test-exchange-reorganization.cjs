/**
 * scripts/test-exchange-reorganization.cjs
 *
 * Runs src/test/exchange_reorganization_suite.ts against an isolated disposable
 * SQLite database under prisma/staging/ so dev/production balances and records
 * are never touched.
 */

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const stagingDir = path.join(root, 'prisma', 'staging');
fs.mkdirSync(stagingDir, { recursive: true });

const dbFileName = `ci_exchange_reorg_${process.pid}_${Date.now()}.db`;
const dbPath = path.join(stagingDir, dbFileName);
const dbUrl = `file:./staging/${dbFileName}`;

const env = {
  ...process.env,
  NODE_ENV: 'test',
  COOKIE_SECURE: 'false',
  DATABASE_URL: dbUrl,
  OWNER_DISCORD_ID: '999999999999990001',
  SESSION_SECRET: process.env.SESSION_SECRET || 'a9f4c2e8b1d7036f5a9c4e2d8b1f0736a9f4c2e8b1d7036f5a9c4e2d8b1f0736',
  G4X_OWNER_ACCESS_KEY: process.env.G4X_OWNER_ACCESS_KEY || 'b8e3d1f7a0c6925e4b8d3f1c7a0e9254b8e3d1f7a0c6925e4b8d3f1c7a0e9254',
  WITHDRAWAL_QUOTE_SIGNING_SECRET:
    process.env.WITHDRAWAL_QUOTE_SIGNING_SECRET || 'c7d2e0f6b9a5814d3c7e2f0b9a5d8143c7d2e0f6b9a5814d3c7e2f0b9a5d8143',
  EXCHANGE_QUOTE_SIGNING_SECRET:
    process.env.EXCHANGE_QUOTE_SIGNING_SECRET || 'd6c1e9f5a8b4703c2d6e1f9a8b4c7032d6c1e9f5a8b4703c2d6e1f9a8b4c7032',
  ESCROW_RELEASE_ENABLED: 'false',
  FINANCE_V2_LIVE_CREDITS_ENABLED: 'false',
  FINANCE_V2_LIVE_PAYOUTS_ENABLED: 'false',
  FINANCE_V2_P2P_SETTLEMENT_ENABLED: 'false',
  NOWPAYMENTS_LIVE_COLLECTION_ENABLED: 'false',
  RAIDERIO_LIVE_SYNC_ENABLED: 'false',
};

const useShell = process.platform === 'win32';

function cleanup() {
  for (const suffix of ['', '-wal', '-shm', '-journal']) {
    const target = `${dbPath}${suffix}`;
    if (fs.existsSync(target)) {
      try {
        fs.rmSync(target, { force: true });
      } catch {
        // Ignore Windows file lock cleanup warnings
      }
    }
  }
}

try {
  execFileSync('npx', ['prisma', 'migrate', 'deploy', '--schema=prisma/schema.prisma'], {
    cwd: root,
    env,
    stdio: 'inherit',
    shell: useShell,
  });
  execFileSync('npx', ['ts-node', 'src/database/seed.ts'], {
    cwd: root,
    env,
    stdio: 'inherit',
    shell: useShell,
  });
  const res = spawnSync('npx', ['ts-node', 'src/test/exchange_reorganization_suite.ts'], {
    cwd: root,
    env,
    stdio: 'inherit',
    shell: useShell,
  });
  process.exitCode = res.status === null ? 1 : res.status;
} finally {
  cleanup();
}
