// Fails if the scan schema copied into the Edge Functions differs from the one in core.
import { readFileSync } from 'node:fs';

const block = (path) => {
  const text = readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  const m = /\/\/ <scan-schema>\n([\s\S]*?)\/\/ <\/scan-schema>/.exec(text);
  if (!m) throw new Error(`No <scan-schema> block in ${path}`);
  return m[1].replace(/\s+/g, ' ').trim();
};
const core = block('packages/core/src/scan.ts');
const edge = block('supabase/functions/_shared/scan-schema.ts');
if (core !== edge) {
  console.error('Scan schema differs between packages/core and supabase/functions/_shared.');
  process.exit(1);
}
console.log('scan schema: in sync');
