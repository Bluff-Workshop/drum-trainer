// Writes minified copies of the generated catalog into public/catalog and lesson text into public/content.
// Only top-level catalog JSON is published (source/ stays in the repo). Personal set lists never ship.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const kb = path.resolve(here, '../../drum-kb');
const copy = (from, to, keep, transform) => {
  fs.rmSync(to, { recursive: true, force: true }); fs.mkdirSync(to, { recursive: true });
  const files = fs.readdirSync(from).filter(keep);
  for (const f of files) fs.writeFileSync(path.join(to, f), transform(fs.readFileSync(path.join(from, f), 'utf8')));
  return files.length;
};
const n = copy(path.join(kb, 'catalog'), path.resolve(here, '../public/catalog'),
  f => f.endsWith('.json') && f !== 'setlist.json', s => JSON.stringify(JSON.parse(s)));
const c = copy(path.join(kb, 'content'), path.resolve(here, '../public/content'),
  f => /^[A-Z]\.\d+\.md$/.test(f), s => s);
console.log(`catalog: ${n} files, content: ${c} lesson files`);
