// scrolled-dataset apply-rules — bake a rules file into an already-built dataset.
//
//   pnpm dataset:apply-rules <repo>/<family>/<version>/manifest.json \
//     --rules <file.scrolled-rules> --out <dir> [--version <label>]
//
// A managed build can run this after `dataset:build` (or on a dataset it
// downloaded) instead of re-extracting the game files.

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { packDataset, readDataset, datasetManifestSchema } from '@scrolled/dataset-core';
import { Sqlite } from '@scrolled/game-db/db/sqlite';
import { DbApi } from '@scrolled/game-db/db/queries';
import { writeDatasetRepo } from './pack';
import { printRulesReport } from './rulesReport';

const INVOCATION_CWD = process.env.INIT_CWD ?? process.cwd();

function fail(message: string): never {
  process.stderr.write(`\nerror: ${message}\n`);
  process.exit(1);
}

function parseArgs(argv: string[]) {
  const positional: string[] = [];
  const opts: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === '--') continue;
    if (a.startsWith('--')) {
      const val = argv[i + 1];
      if (val === undefined || val.startsWith('--')) fail(`Missing value for ${a}`);
      opts[a.slice(2)] = val;
      i++;
    } else positional.push(a);
  }
  const manifest = positional[0];
  if (!manifest) fail('Usage: dataset:apply-rules <manifest.json> --rules <file> --out <dir>');
  if (!opts.rules) fail('Missing required --rules <file>');
  if (!opts.out) fail('Missing required --out <dir>');
  return {
    manifest: resolve(INVOCATION_CWD, manifest),
    rules: resolve(INVOCATION_CWD, opts.rules),
    out: resolve(INVOCATION_CWD, opts.out),
    version: opts.version,
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const manifest = datasetManifestSchema.parse(JSON.parse(readFileSync(args.manifest, 'utf8')));
  const repoRoot = resolve(dirname(args.manifest), '..', '..');
  const bundleIn = new Uint8Array(readFileSync(resolve(repoRoot, manifest.artifact.url)));
  const { game } = await readDataset(bundleIn);

  const db = new DbApi(new Sqlite({ logTag: 'apply-rules' }));
  await db.open();
  await db.importBytes(game);
  process.stdout.write('  Applying rules file\n');
  let report;
  try {
    report = await db.applyContentRules(readFileSync(args.rules, 'utf8'));
  } catch (err) {
    fail(`Invalid --rules file: ${err instanceof Error ? err.message : String(err)}`);
  }
  printRulesReport(report, (l) => process.stdout.write(l));

  const status = await db.status();
  const bundle = await packDataset({
    game: await db.exportBytes(),
    schemaVersion: status.schemaVersion,
    dataRevision: status.dataRevision,
    createdAt: new Date().toISOString(),
  });
  const { artifactPath } = writeDatasetRepo({
    out: args.out,
    family: manifest.family,
    version: args.version ?? manifest.version,
    displayName: manifest.displayName,
    serverProfileId: manifest.serverProfileId,
    calculatorId: manifest.calculatorId,
    dataRevision: status.dataRevision,
    schemaVersion: status.schemaVersion,
    bundle,
  });
  process.stdout.write(`\nWrote ${artifactPath}\n`);
}

main().catch((err) => {
  process.stderr.write(
    `\napply-rules failed: ${err instanceof Error ? err.message : String(err)}\n`,
  );
  process.exit(1);
});
