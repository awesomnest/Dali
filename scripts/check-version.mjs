import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const base = process.argv[2];
if (!base) throw new Error('Provide the base revision, e.g. origin/main');
const read = path => JSON.parse(readFileSync(path, 'utf8'));
const current = read('package.json').version;
const api = read('apps/api/package.json').version;
const web = read('apps/web/package.json').version;
const lock = read('package-lock.json');
const parse = value => {
  if (typeof value !== 'string' || !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(value)) throw new Error('Use a numeric MAJOR.MINOR.PATCH version');
  const parts = value.split('.').map(Number);
  if (!parts.every(Number.isSafeInteger)) throw new Error('Version number is too large');
  return parts;
};
const [major, minor, patch] = parse(current);
if ([api, web, lock.version, lock.packages?.['']?.version, lock.packages?.['apps/api']?.version, lock.packages?.['apps/web']?.version].some(value => value !== current)) throw new Error('Root, workspace and lockfile versions must match');
const previous = JSON.parse(execFileSync('git', ['show', `${base}:package.json`], {encoding:'utf8'})).version ?? '0.0.0';
const [oldMajor, oldMinor, oldPatch] = parse(previous);
const valid = (major === oldMajor && minor === oldMinor && patch === oldPatch + 1) ||
  (major === oldMajor && minor === oldMinor + 1 && patch === 0) ||
  (major === oldMajor + 1 && minor === 0 && patch === 0);
if (!valid) throw new Error(`Version must be one patch, minor or major bump from ${previous}; received ${current}`);
console.log(`Version ${previous} → ${current}; verify increment scope and major approval during review.`);
