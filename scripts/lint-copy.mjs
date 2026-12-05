// Checks the repository's own copy against the house style in CONTRIBUTING.md:
// no em or en dashes, no hype words in prose, and never calling a communication "compliant".
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const files = execSync('git ls-files --cached --others --exclude-standard', { encoding: 'utf8' })
  .split('\n')
  .filter((f) => f && /\.(md|ya?ml|ts|mjs|js|html|css|json|txt)$/.test(f))
  .filter((f) => f !== 'package-lock.json' && f !== 'scripts/lint-copy.mjs');

// Rule packs and tests quote the words they look for, so hype words are only checked in prose and UI.
const HYPE = [
  'revolutionary',
  'game-changing',
  'game changer',
  'cutting-edge',
  'seamless',
  'seamlessly',
  'robust',
  'leverage',
  'unlock',
  'supercharge',
  'effortless',
  'world-class',
  'best-in-class',
  'delve',
  'elevate',
  'empower',
  'streamline',
  'next-generation',
  'blazing',
  'magic',
  'magical',
];
const hypeRe = new RegExp(`\\b(${HYPE.join('|')})\\b`, 'i');
// Sample and example fact sheets use "leverage" in its financial sense, and benchmark answers quote what customers ask.
// The rules and the product word lists match it in answers, as in "5x leverage".
const proseOnly = (f) =>
  !f.startsWith('tests/') &&
  !f.startsWith('bench/') &&
  !f.startsWith('src/samples/') &&
  !f.startsWith('examples/') &&
  f !== 'src/core/rules.ts' &&
  f !== 'src/core/variants.ts';
// Quoting the word, as in the rule never to say "compliant", is allowed.
const saysCompliant = (line) =>
  /\bcompliant\b/i.test(line) && !/\b(not|never|non)\b|n't|non-compliant|"compliant"/i.test(line);

const problems = [];
for (const file of files) {
  const lines = readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, i) => {
    const at = `${file}:${i + 1}`;
    if (/[\u2013\u2014]/.test(line)) problems.push(`${at} has an em or en dash`);
    if (proseOnly(file)) {
      const m = line.match(hypeRe);
      if (m) problems.push(`${at} uses the hype word "${m[1]}"`);
    }
    if (proseOnly(file) && saysCompliant(line)) problems.push(`${at} says "compliant".`);
  });
}

if (problems.length) {
  console.error(`Copy check failed:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(`Copy check passed on ${files.length} files.`);
