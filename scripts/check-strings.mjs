// Fails if a screen uses a text key that is missing from apps/mobile/src/i18n/en.ts.
// Keys built at run time (t(`meal.${slot}`)) are checked by their fixed prefix.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const src = new URL('../apps/mobile/src/', import.meta.url).pathname;
const enText = readFileSync(join(src, 'i18n/en.ts'), 'utf8');
const en = new Function(
  `return ${enText.slice(enText.indexOf('{'), enText.lastIndexOf('}') + 1)}`,
)();

const keys = new Set();
(function walk(node, prefix) {
  for (const [k, v] of Object.entries(node)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') keys.add(key.replace(/_(one|other)$/, ''));
    else walk(v, key);
  }
})(en, '');

const files = [];
(function list(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) list(path);
    else if (/\.tsx?$/.test(name) && !path.includes('/i18n/')) files.push(path);
  }
})(src);

const missing = [];
for (const file of files) {
  const text = readFileSync(file, 'utf8');
  for (const m of text.matchAll(/\bt\(\s*(['`])([^'`]+)\1/g)) {
    const key = m[2];
    const ok = key.includes('${')
      ? [...keys].some((k) => k.startsWith(key.slice(0, key.indexOf('${'))))
      : keys.has(key);
    if (!ok) missing.push(`${file.replace(src, '')}: ${key}`);
  }
  // Keys passed as string literals in arrays or ternaries, e.g. t(cond ? 'a.b' : 'c.d')
  for (const m of text.matchAll(
    /'((?:common|tabs|meal|welcome|onboarding|date|paywall|auth|finish|today|projection|swap|scan|manual|recipes|recipe|progress|settings)\.[\w.-]+)'/g,
  )) {
    if (!keys.has(m[1]) && ![...keys].some((k) => k.startsWith(`${m[1]}.`)))
      missing.push(`${file.replace(src, '')}: ${m[1]}`);
  }
}
if (missing.length) {
  console.error(`Missing text keys:\n  ${[...new Set(missing)].join('\n  ')}`);
  process.exit(1);
}
console.log(`strings: ${keys.size} keys, all used keys exist`);
