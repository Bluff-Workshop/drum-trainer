import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { FILES, loadCatalog, lessonMaterial, passText } from '../src/catalog';

const dir = path.resolve(__dirname, '../public/catalog');
const read = async (name: string) => JSON.parse(fs.readFileSync(path.join(dir, `${name}.json`), 'utf8'));

describe('catalog', () => {
  it('loads every published file', async () => {
    const published = fs.readdirSync(dir).map(f => f.replace('.json', '')).sort();
    expect(Object.values(FILES).sort()).toEqual(published);
    const cat = await loadCatalog(read);
    for (const key of Object.keys(FILES) as (keyof typeof FILES)[]) expect(Object.keys(cat[key]).length).toBeGreaterThan(0);
  });
  it('resolves every track, prerequisite and asset', async () => {
    const cat = await loadCatalog(read);
    const ids = new Set(cat.lessons.map(l => l.id));
    const assets = new Set([...cat.rudiments, ...cat.grooves, ...cat.fills, ...cat.quizzes].map(a => a.id));
    for (const l of cat.lessons) {
      expect(cat.tracks.some(t => t.id === l.track), l.id).toBe(true);
      for (const p of l.prereqs) expect(ids.has(p), `${l.id} needs ${p}`).toBe(true);
      for (const a of Object.values(l.assets).flat()) expect(assets.has(a), `${l.id} uses ${a}`).toBe(true);
      expect(passText(l.pass_criteria)).not.toContain('undefined');
      for (const m of lessonMaterial(cat, l)) expect(m).not.toMatch(/^(RU|GR|FL)_/);
    }
  });
  it('reports a missing file', async () => {
    await expect(loadCatalog(async n => { if (n === 'voices') throw new Error('voices.json: HTTP 404'); return read(n); })).rejects.toThrow('voices');
  });
});
