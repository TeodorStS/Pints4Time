import { describe, expect, it } from 'vitest';
import {
  advance, createCycle, createTimer, formatTime, getCycleFraction, getCyclePercent,
  getCycleRemaining, getCycleStatus, getFraction, getPercent, getRemaining, getStatus,
  maxBreakMinutes, minutesToMs, pause, pauseCycle, reset, resetCycle, start, startCycle,
} from './timer.js';

const MIN = 60_000;
const T0 = 1_000_000; // arbitrary "now"

describe('createTimer', () => {
  it('starts idle and full', () => {
    const t = createTimer(5 * MIN);
    expect(getStatus(t, T0)).toBe('idle');
    expect(getRemaining(t, T0)).toBe(5 * MIN);
    expect(getFraction(t, T0)).toBe(1);
  });

  it.each([0, -1, NaN, Infinity, undefined])('rejects a duration of %s', (ms) => {
    expect(() => createTimer(ms)).toThrow(RangeError);
  });
});

describe('minutesToMs', () => {
  it.each([[1, MIN], [25, 25 * MIN], [180, 180 * MIN]])('converts %s minutes', (m, ms) => {
    expect(minutesToMs(m)).toBe(ms);
  });

  it.each([0, 0.5, 181, -5, NaN])('rejects %s minutes', (m) => {
    expect(() => minutesToMs(m)).toThrow(RangeError);
  });
});

describe('running', () => {
  const running = start(createTimer(10 * MIN), T0);

  it('does not count down until started', () => {
    expect(getRemaining(createTimer(10 * MIN), T0 + 5 * MIN)).toBe(10 * MIN);
  });

  it('drains in proportion to elapsed time', () => {
    expect(getFraction(running, T0)).toBe(1);
    expect(getFraction(running, T0 + 2.5 * MIN)).toBe(0.75);
    expect(getFraction(running, T0 + 5 * MIN)).toBe(0.5);
    expect(getFraction(running, T0 + 10 * MIN)).toBe(0);
  });

  it('is correct after one long gap, as when a tab sleeps', () => {
    expect(getRemaining(running, T0 + 9 * MIN)).toBe(1 * MIN);
  });

  it('finishes exactly at zero and never goes negative', () => {
    expect(getStatus(running, T0 + 10 * MIN - 1)).toBe('running');
    expect(getStatus(running, T0 + 10 * MIN)).toBe('finished');
    expect(getRemaining(running, T0 + 60 * MIN)).toBe(0);
    expect(getFraction(running, T0 + 60 * MIN)).toBe(0);
  });

  it('never overfills if the clock moves backwards', () => {
    expect(getFraction(running, T0 - 5 * MIN)).toBe(1);
  });

  it('ignores a second start', () => {
    expect(start(running, T0 + 3 * MIN)).toBe(running);
  });

  it('does not restart once finished', () => {
    const later = T0 + 11 * MIN;
    expect(getStatus(start(running, later), later)).toBe('finished');
  });
});

describe('pause and resume', () => {
  const paused = pause(start(createTimer(10 * MIN), T0), T0 + 4 * MIN);

  it('freezes the remaining time', () => {
    expect(getStatus(paused, T0 + 4 * MIN)).toBe('paused');
    expect(getRemaining(paused, T0 + 99 * MIN)).toBe(6 * MIN);
  });

  it('resumes from where it stopped, not counting the pause', () => {
    const resumed = start(paused, T0 + 30 * MIN);
    expect(getStatus(resumed, T0 + 30 * MIN)).toBe('running');
    expect(getRemaining(resumed, T0 + 31 * MIN)).toBe(5 * MIN);
  });

  it('stays exact over several pauses', () => {
    let t = createTimer(10 * MIN);
    let now = T0;
    for (let i = 0; i < 3; i++) {
      t = start(t, now);
      now += 2 * MIN;
      t = pause(t, now);
      now += 7 * MIN;
    }
    expect(getRemaining(t, now)).toBe(4 * MIN);
  });

  it('does nothing when idle, already paused or finished', () => {
    const idle = createTimer(MIN);
    expect(pause(idle, T0)).toBe(idle);
    expect(pause(paused, T0 + 50 * MIN)).toBe(paused);
    const done = start(idle, T0);
    expect(pause(done, T0 + 2 * MIN)).toBe(done);
  });

  it('does not modify the state it is given', () => {
    const idle = Object.freeze(createTimer(MIN));
    const running = Object.freeze(start(idle, T0));
    pause(running, T0 + 1000);
    expect(getStatus(idle, T0)).toBe('idle');
    expect(getStatus(running, T0 + 1000)).toBe('running');
  });
});

describe('reset', () => {
  it.each([
    ['running', start(createTimer(5 * MIN), T0)],
    ['paused', pause(start(createTimer(5 * MIN), T0), T0 + MIN)],
    ['finished', start(createTimer(5 * MIN), T0 - 6 * MIN)],
  ])('refills a %s timer and keeps its duration', (status, t) => {
    expect(getStatus(t, T0 + MIN)).toBe(status);
    expect(reset(t)).toEqual(createTimer(5 * MIN));
  });
});

describe('getPercent', () => {
  const t = start(createTimer(100_000), T0);

  it.each([[0, 100], [50_000, 50], [93_000, 7], [99_999, 1], [100_000, 0]])(
    'after %s ms shows %s%%',
    (elapsed, percent) => expect(getPercent(t, T0 + elapsed)).toBe(percent),
  );
});

describe('formatTime', () => {
  it.each([
    [0, '00:00'], [-500, '00:00'], [1, '00:01'], [1000, '00:01'], [1001, '00:02'],
    [59_001, '01:00'], [5 * MIN, '05:00'], [25 * MIN - 1000, '24:59'], [180 * MIN, '180:00'],
  ])('formats %s ms as %s', (ms, text) => expect(formatTime(ms)).toBe(text));
});

describe('study and break cycle', () => {
  const S = 20 * MIN;
  const B = 5 * MIN;
  const running = () => startCycle(createCycle(S, B), T0);
  const state = (c, now) => ({
    phase: advance(c, now).phase,
    status: getCycleStatus(c, now),
    fraction: getCycleFraction(c, now),
    remaining: getCycleRemaining(c, now),
  });

  it('starts idle, full, in the study phase', () => {
    expect(state(createCycle(S, B), T0)).toEqual({ phase: 'study', status: 'idle', fraction: 1, remaining: S });
  });

  it.each([0, -1, NaN, Infinity])('rejects a break of %s', (ms) => {
    expect(() => createCycle(S, ms)).toThrow(RangeError);
  });

  it.each([[20, 20], [20, 21], [20, 999], [5, 5]])('rejects a %s minute study with a %s minute break', (study, brk) => {
    expect(() => createCycle(study * MIN, brk * MIN)).toThrow('shorter than the study time');
  });

  it('accepts a break one millisecond shorter than the study time', () => {
    expect(() => createCycle(S, S - 1)).not.toThrow();
  });

  it('drains while studying', () => {
    expect(state(running(), T0 + 5 * MIN)).toMatchObject({ phase: 'study', status: 'running', fraction: 0.75, remaining: 15 * MIN });
  });

  it('switches to the break the moment study ends, with an empty glass', () => {
    expect(state(running(), T0 + S - 1).phase).toBe('study');
    expect(state(running(), T0 + S)).toEqual({ phase: 'break', status: 'running', fraction: 0, remaining: B });
  });

  it('refills during the break', () => {
    expect(getCycleFraction(running(), T0 + S + B / 2)).toBe(0.5);
    expect(getCycleFraction(running(), T0 + S + B - 1)).toBeCloseTo(1, 4);
  });

  it('goes back to a full glass and a new study session after the break', () => {
    const after = T0 + S + B;
    expect(state(running(), after)).toEqual({ phase: 'study', status: 'running', fraction: 1, remaining: S });
    expect(advance(running(), after).rounds).toBe(1);
  });

  it('counts the time already spent in the next phase, so none is lost', () => {
    expect(state(running(), T0 + S + 2 * MIN)).toMatchObject({ phase: 'break', remaining: 3 * MIN });
  });

  it('catches up across several phases after a long sleep', () => {
    const woke = T0 + 3 * (S + B) + 10 * MIN;
    expect(state(running(), woke)).toMatchObject({ phase: 'study', remaining: 10 * MIN });
    expect(advance(running(), woke).rounds).toBe(3);
  });

  it('reports the percent full in both phases', () => {
    expect(getCyclePercent(running(), T0 + S / 2)).toBe(50);
    expect(getCyclePercent(running(), T0 + S)).toBe(0);
    expect(getCyclePercent(running(), T0 + S + B / 2)).toBe(50);
    expect(getCyclePercent(running(), T0 + S + B - 1)).toBe(99);
  });

  it('pauses and resumes in the break without losing time', () => {
    const paused = pauseCycle(running(), T0 + S + MIN);
    expect(state(paused, T0 + 99 * MIN)).toMatchObject({ phase: 'break', status: 'paused', remaining: 4 * MIN });
    const resumed = startCycle(paused, T0 + 99 * MIN);
    expect(getCycleRemaining(resumed, T0 + 100 * MIN)).toBe(3 * MIN);
  });

  it('pauses in study and resumes where it stopped', () => {
    const paused = pauseCycle(running(), T0 + 8 * MIN);
    const resumed = startCycle(paused, T0 + 60 * MIN);
    expect(getCycleRemaining(resumed, T0 + 62 * MIN)).toBe(10 * MIN);
  });

  it('settles on the next phase before pausing one that has already ended', () => {
    const paused = pauseCycle(running(), T0 + S + MIN);
    expect(advance(paused, T0 + S + MIN).phase).toBe('break');
  });

  it('resets to an idle study session, whatever phase it was in', () => {
    const fresh = resetCycle(running());
    expect(fresh).toEqual(createCycle(S, B));
    expect(state(resetCycle(advance(running(), T0 + S + MIN)), T0 + S + MIN).status).toBe('idle');
  });

  it('ignores a second start', () => {
    const c = running();
    expect(startCycle(c, T0 + MIN)).toBe(c);
  });

  it('does not modify the state it is given', () => {
    const c = Object.freeze(running());
    advance(c, T0 + 3 * (S + B));
    pauseCycle(c, T0 + MIN);
    expect(getCycleStatus(c, T0)).toBe('running');
    expect(c.rounds).toBe(0);
  });

  it('with no break, behaves like the plain timer and stops at empty', () => {
    const c = startCycle(createCycle(S), T0);
    expect(state(c, T0 + S + 5 * MIN)).toEqual({ phase: 'study', status: 'finished', fraction: 0, remaining: 0 });
    expect(advance(c, T0 + S + 5 * MIN)).toBe(c);
  });
});

describe('maxBreakMinutes', () => {
  it.each([[180, 179], [25, 24], [20, 19], [5, 4], [2, 1], [1, 0], [2.5, 2]])(
    'for %s minutes of study the longest break is %s',
    (study, longest) => expect(maxBreakMinutes(study)).toBe(longest),
  );

  it('always gives a break that createCycle accepts, and the next minute up is rejected', () => {
    for (const study of [2, 3, 7, 25, 180]) {
      const longest = maxBreakMinutes(study);
      expect(() => createCycle(study * MIN, longest * MIN)).not.toThrow();
      expect(() => createCycle(study * MIN, (longest + 1) * MIN)).toThrow(RangeError);
    }
  });
});
