import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { resolveTheme } from '../src/theme';

const at = (p: string) => fs.readFileSync(path.resolve(__dirname, '..', p), 'utf8');

describe('what ships', () => {
  it('holds the full licence texts', () => {
    const l = at('public/licenses.txt');
    for (const s of ['Copyright (c) 2015-present Jason Miller', 'Fraunces Project Authors', 'Inter Project Authors', 'SIL OPEN FONT LICENSE']) expect(l).toContain(s);
  });
  it('only uses dt- names in the shared origin', () => {
    expect(at('scripts/postbuild.mjs')).toContain("const PREFIX = 'dt-'");
    for (const f of ['src/theme.ts', 'public/theme-init.js']) expect(at(f)).not.toContain('gt_');
  });
  it('resolves the theme', () => {
    expect(resolveTheme('auto', true)).toBe('dark');
    expect(resolveTheme('light', true)).toBe('light');
  });
});
