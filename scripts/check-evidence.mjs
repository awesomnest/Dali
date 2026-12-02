import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
const base = process.argv[2];
if (!base) throw new Error('Provide the base revision, e.g. npm run check:evidence -- origin/main');
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });
const files = git('diff', '--name-only', `${base}...HEAD`).trim().split('\n').filter(Boolean);
const implementation = files.some(f => !(/^(docs\/|.*\.md$)/.test(f)));
if (!implementation) { console.log('Documentation-only change: evidence review required; implementation evidence gate not applicable.'); process.exit(0); }
const diff = f => git('diff', '--unified=0', `${base}...HEAD`, '--', f);
const added = s => s.split('\n').filter(l => l.startsWith('+') && !l.startsWith('+++')).map(l => l.slice(1));
const trace = added(diff('docs/TRACEABILITY.md'));
if (!trace.some(line => /^\|\s*(OPS|SEC|I18N|UI|USR|HH|CAT|INV|RCP|MON|PLN|SHP|FDB|CAL|EVT|GRW|AI|NTF|PWA|BAK)-\d+\s*\|/.test(line) && !/\|\s*(Pending|Planned)\s*\|/i.test(line))) throw new Error('Implementation changes require an updated requirement traceability row with evidence.');
const changelog = readFileSync('CHANGELOG.md', 'utf8');
const unreleased = changelog.split(/^## \[Unreleased\]\s*$/m)[1]?.split(/^## /m)[0] ?? '';
if (!added(diff('CHANGELOG.md')).some(line => /^\s*-\s+\S/.test(line) && unreleased.includes(line))) throw new Error('Implementation changes require a new Unreleased changelog entry.');
console.log('Implementation traceability and Unreleased changelog evidence found; review evidence for accuracy.');
