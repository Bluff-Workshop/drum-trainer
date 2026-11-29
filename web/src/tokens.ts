// The small markdown subset lessons use (pure).
export type Block = { type: 'h' | 'p'; text: string } | { type: 'ul' | 'ol'; items: string[] } | { type: 'token'; kind: string; arg: string };
export function parse(md: string): Block[] {
  const out: Block[] = [];
  for (const raw of md.split('\n')) {
    const line = raw.trim(), last = out[out.length - 1];
    if (!line) continue;
    const token = line.match(/^\{\{(\w+):(.+)\}\}$/);
    const item = line.match(/^(-|\d+\.)\s+(.*)$/);
    if (token) out.push({ type: 'token', kind: token[1], arg: token[2] });
    else if (line.startsWith('#')) out.push({ type: 'h', text: line.replace(/^#+\s*/, '') });
    else if (item) { const type = item[1] === '-' ? 'ul' : 'ol'; if (last?.type === type) last.items.push(item[2]); else out.push({ type, items: [item[2]] }); }
    else out.push({ type: 'p', text: line });
  }
  return out;
}
