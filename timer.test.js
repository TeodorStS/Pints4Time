import { describe, expect, it } from 'vitest';
import {
  createTimer, formatTime, getFraction, getPercent, getRemaining, getStatus,
  minutesToMs, pause, reset, start,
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
