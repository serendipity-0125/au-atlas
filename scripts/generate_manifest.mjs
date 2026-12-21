// Generates dist/release-manifest.json and verifies dist/ contains zero private/research artifacts.
// Run after `npm run build`: node scripts/generate_manifest.mjs
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const distDir = 'dist';
if (!existsSync(distDir)) {
  throw new Error('dist/ directory not found; run `npm run build` first.');
}

// 1. Guard: ensure forbidden attachments or personal study files never leak into dist/
const forbiddenPatterns = [
  /AU_Atlas_Antigravity/i,
  /华夏基金/,
  /\.env/i,
  /\.pem$/i,
  /legacy-rows\.json/i,
  /legacy-market\.json/i,
];

function walk(dir) {
  const results = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walk(full));
    else results.push(full);
  }
  return results;
}

const distFiles = walk(distDir);
for (const file of distFiles) {
  for (const pat of forbiddenPatterns) {
    if (pat.test(file)) {
      throw new Error(`Forbidden artifact detected in dist/: ${file}`);
    }
  }
}

function sha256Of(path) {
  if (!existsSync(path)) return null;
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

// Always derive sourceSha from checked-out `git rev-parse HEAD` first!
// On workflow_call, process.env.GITHUB_SHA can still reflect the caller's trigger SHA rather than ref_sha.
let sourceSha = 'local-unknown';
try {
  sourceSha = execSync('git rev-parse HEAD', { encoding: 'utf8' }).trim();
} catch {
  sourceSha = process.env.GITHUB_SHA || 'local-unknown';
}

const expectedRefSha = (process.env.EXPECTED_REF_SHA || '').trim();
if (expectedRefSha && sourceSha !== expectedRefSha) {
  throw new Error(
    `Release SHA mismatch: checked-out HEAD (${sourceSha}) !== EXPECTED_REF_SHA (${expectedRefSha})`
  );
}

const marketPath = join(distDir, 'data', 'market_snapshot.json');
const macroPath = join(distDir, 'data', 'macro_alpha.json');
const marketJson = existsSync(marketPath)
  ? JSON.parse(readFileSync(marketPath, 'utf8'))
  : null;

const equities = Array.isArray(marketJson?.equities) ? marketJson.equities : [];
const liveEquities = equities.filter(
  (q) =>
    q &&
    q.quoteStatus === 'live' &&
    typeof q.sharePrice === 'number' &&
    q.sharePrice > 0 &&
    q.securityState !== 'delisted'
).length;

const manifest = {
  schemaVersion: '1.1',
  sourceSha,
  expectedRefSha: expectedRefSha || null,
  githubShaEnv: process.env.GITHUB_SHA || null,
  builtAtUtc: new Date().toISOString(),
  dataSnapshotAtUtc: marketJson?.snapshotAtUtc ?? null,
  dataSnapshotDate: marketJson?.snapshotDate ?? null,
  marketSnapshotSha256: sha256Of(marketPath),
  macroAlphaSha256: sha256Of(macroPath),
  sampleCounts: {
    totalEquityRecords: equities.length,
    liveValidEquities: liveEquities,
  },
};

const manifestPath = join(distDir, 'release-manifest.json');
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
console.log(
  `[AU·ATLAS] Wrote ${manifestPath} (sha=${sourceSha.slice(0, 7)}, marketSha256=${manifest.marketSnapshotSha256?.slice(0, 12)}, live=${liveEquities}/${equities.length})`
);
