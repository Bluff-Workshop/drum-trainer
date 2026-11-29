import { describe, it, expect } from 'vitest';
import { buildMap, debouncer, perfToContext } from '../src/midi/map';
import { slotBeats, slotsPerBar, countNames, barAudible } from '../src/audio/beats';
import { measureOffset, bandsFrom, calKey } from '../src/grading/calibrate';

const voices = { kick: { limb: 'foot' as const, notes: [36] }, snare: { limb: 'hand' as const, notes: [38] } };
describe('pad map', () => {
  it('learned notes win over defaults', () => { const m = buildMap(voices, { 38: 'kick', 99: 'snare' }); expect([m[36], m[38], m[99]]).toEqual(['kick', 'kick', 'snare']); });
  it('drops double triggers per voice only', () => {
    const f = debouncer();
    expect([f('snare', 1), f('snare', 1.02), f('tom_high', 1.02), f('snare', 1.05)]).toEqual([true, false, true, true]);
  });
  it('converts MIDI time to the audio clock', () => {
    expect(perfToContext(2500, { contextTime: 10, performanceTime: 2000 }, 0, 0)).toBeCloseTo(10.5);
    expect(perfToContext(2500, {}, 5, 2400)).toBeCloseTo(5.1);
  });
});
describe('beats', () => {
  it('sizes slots in every meter', () => {
    expect([slotBeats('4/4', 16), slotBeats('4/4', 12), slotsPerBar('3/4', 8)]).toEqual([0.25, 1 / 3, 6]);
    expect(slotsPerBar('6/8', 8)).toBe(6);
    expect(countNames('4/4', 16).slice(0, 5)).toEqual(['1', 'e', '&', 'a', '2']);
  });
  it('mutes gap bars', () => expect([0, 1, 2, 3, 4].map(b => barAudible(b, { on: 2, off: 2 }))).toEqual([true, true, false, false, true]));
});
describe('calibration', () => {
  const clicks = Array.from({ length: 16 }, (_, i) => i * 0.75);
  it('takes the median offset', () => { const r = measureOffset(clicks, clicks.map((c, i) => c + 0.04 + (i === 3 ? 0.2 : 0)), 0.75); expect(r.ok).toBe(true); expect(r.offsetMs).toBe(40); });
  it('rejects too few or uneven hits', () => {
    expect(measureOffset(clicks, clicks.slice(0, 5), 0.75).ok).toBe(false);
    expect(measureOffset(clicks, clicks.map((c, i) => c + (i % 2 ? 0.1 : -0.1)), 0.75).ok).toBe(false);
  });
  it('builds velocity bands and keys', () => {
    expect(bandsFrom([20, 22], [70, 72], [115, 120])).toEqual({ ghostMax: 46, accentMin: 95 });
    expect(bandsFrom([60], [62], [64])).toBeNull();
    expect(calKey('midi', 380)).toBe('midi|folded');
  });
});
