// Progress rules (06-app-spec.md §5): pure functions, no clock reads except through arguments.
import type { Lesson } from './catalog';

export type State = 'locked' | 'available' | 'in_progress' | 'passed';
export interface LessonProgress { lesson_id: string; state: State; first_pass_day?: string; passed_day?: string; review_index: number; next_review_day?: string; mastered: boolean; updated_at: number }
export interface AttemptResult { met: boolean; atTarget: boolean; great?: boolean; score: number; mode: 'auto' | 'assisted' | 'self' }
export type Event = 'none' | 'first_pass' | 'passed' | 'tested_out' | 'review_passed' | 'review_failed' | 'mastered';

export function dayOf(d = new Date()): string { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
export function addDays(day: string, n: number): string { const [y, m, d] = day.split('-').map(Number); return dayOf(new Date(y, m - 1, d + n)); }

/** A first pass is enough to unlock what depends on a lesson. */
export function computeStates(lessons: Lesson[], lp: Record<string, LessonProgress>): Record<string, State> {
  const passed = (id: string) => lp[id]?.state === 'passed' || !!lp[id]?.first_pass_day;
  return Object.fromEntries(lessons.map(l => {
    const p = lp[l.id];
    return [l.id, p && (p.state === 'passed' || p.state === 'in_progress') ? p.state : l.prereqs.every(passed) ? 'available' : 'locked'];
  }));
}
export function isReviewDue(p: LessonProgress | undefined, day: string): boolean {
  return !!p && p.state === 'passed' && !p.mastered && !!p.next_review_day && p.next_review_day <= day;
}
export const TEST_OUT_REVIEW_DAYS = 7;
/** Apply one attempt. `first` = no attempt has ever been recorded for this lesson (test-out is offered only then). */
export function applyAttempt(prev: LessonProgress | undefined, lesson: Lesson, r: AttemptResult, day: string, first: boolean, now = Date.now()): { lp: LessonProgress; event: Event } {
  const p: LessonProgress = prev ? { ...prev } : { lesson_id: lesson.id, state: 'available', review_index: 0, mastered: false, updated_at: now };
  p.updated_at = now;
  const rd = lesson.review_days;
  if (isReviewDue(prev, day)) {
    // Practice below target tempo neither passes nor fails a review.
    if (!r.atTarget) return { lp: p, event: 'none' };
    if (!r.met) { p.review_index = 0; p.next_review_day = addDays(day, 1); return { lp: p, event: 'review_failed' }; }
    p.review_index += 1;
    if (p.review_index >= rd.length) { p.mastered = true; p.next_review_day = undefined; return { lp: p, event: 'mastered' }; }
    p.next_review_day = addDays(day, rd[p.review_index] - rd[p.review_index - 1]);
    return { lp: p, event: 'review_passed' };
  }
  if (p.state === 'passed') return { lp: p, event: 'none' };
  if (r.met && r.atTarget) {
    // Test-out: a great first-ever attempt at target tempo passes outright. Never from a self-mark.
    if (first && r.great && r.mode !== 'self') {
      const at = Math.max(0, rd.findIndex(d => d >= TEST_OUT_REVIEW_DAYS));
      Object.assign(p, { state: 'passed', first_pass_day: day, passed_day: day, review_index: at, next_review_day: addDays(day, TEST_OUT_REVIEW_DAYS) });
      return { lp: p, event: 'tested_out' };
    }
    if (!p.first_pass_day) { p.first_pass_day = day; p.state = 'in_progress'; return { lp: p, event: 'first_pass' }; }
    if (p.first_pass_day !== day) { p.state = 'passed'; p.passed_day = day; p.review_index = 0; p.next_review_day = addDays(day, rd[0] ?? 1); return { lp: p, event: 'passed' }; }
    return { lp: p, event: 'none' };
  }
  p.state = 'in_progress';
  return { lp: p, event: 'none' };
}
export const EVENT_TEXT: Record<Event, string> = {
  none: '',
  first_pass: 'First pass! The next lessons are open. Pass it again on another day to complete it.',
  passed: 'Lesson passed. A review is scheduled so it sticks.',
  tested_out: 'Tested out: passed on the first try. One review in a week.',
  review_passed: 'Review passed. The next one is further out.',
  review_failed: 'Not this time. It comes back tomorrow.',
  mastered: 'Mastered. No more reviews for this one.',
};

// ---------- tempo ladder ----------
export interface Ladder { bpm: number; clean: number; sloppy: number }
export const startLadder = (target: number): Ladder => ({ bpm: Math.round(target * 0.65), clean: 0, sloppy: 0 });
export function ladderStep(l: Ladder, target: number, r: { met: boolean; great: boolean; sloppy: boolean }): Ladder {
  const floor = Math.round(target * 0.5), up = (n: number) => ({ bpm: Math.min(target, l.bpm + n), clean: 0, sloppy: 0 });
  if (r.met && r.great) return up(8);
  if (r.met) return l.clean >= 2 ? up(4) : { bpm: l.bpm, clean: l.clean + 1, sloppy: 0 };
  if (r.sloppy) return l.sloppy >= 1 ? { bpm: Math.max(floor, l.bpm - 8), clean: 0, sloppy: 0 } : { bpm: l.bpm, clean: 0, sloppy: l.sloppy + 1 };
  return { bpm: l.bpm, clean: 0, sloppy: 0 };
}
