#!/usr/bin/env node
// Fails (exit 1) when the Node.js pin drifts between the files that declare it, or when the running
// Node is not the pinned version. Roadmap P0-ENV-01 / ADR-010. Extend FILES when Docker/CI files land.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const exists = (f) => fs.existsSync(path.join(root, f));

const pin = read('.nvmrc').trim();
if (!/^\d+\.\d+\.\d+$/.test(pin)) fail([`.nvmrc must hold an exact version (got "${pin}")`]);
const [major] = pin.split('.');
const problems = [];
const expect = (where, actual, wanted) => {
  if (actual !== wanted) problems.push(`${where}: expected "${wanted}", found "${actual}"`);
};

expect('.node-version', read('.node-version').trim(), pin);
const pkg = JSON.parse(read('package.json'));
expect('package.json engines.node', pkg.engines?.node, `>=${pin} <${Number(major) + 1}`);
if (!/^npm@\d+\.\d+\.\d+$/.test(pkg.packageManager ?? ''))
  problems.push('package.json packageManager must pin an exact npm version');
if (!/^engine-strict=true$/m.test(read('.npmrc'))) problems.push('.npmrc must set engine-strict=true');
for (const f of ['Dockerfile', 'Dockerfile.dev']) {
  if (!exists(f)) continue;
  for (const m of read(f).matchAll(/^FROM\s+node:(\S+)/gm)) {
    const tag = m[1].split('@')[0].split('-')[0];
    expect(`${f} FROM node:${m[1]}`, tag, pin);
  }
}
expect('running node', process.version.slice(1), pin);

if (problems.length) fail(problems);
console.log(`Node pin OK: ${pin}`);

function fail(list) {
  console.error(`Node pin check failed:\n- ${list.join('\n- ')}`);
  process.exit(1);
}
