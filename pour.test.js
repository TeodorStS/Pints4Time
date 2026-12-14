import { describe, expect, it } from 'vitest';
import { POUR_SECONDS, REST_POSE, getPourPose } from './pour.js';

const at = (seconds) => getPourPose(seconds);

describe('getPourPose', () => {
  it('is at rest before the break starts, when it makes no sense, and after the pour', () => {
    expect(at(-1)).toBe(REST_POSE);
    expect(at(NaN)).toBe(REST_POSE);
    expect(at(undefined)).toBe(REST_POSE);
    expect(at(POUR_SECONDS)).toBe(REST_POSE);
    expect(at(600)).toBe(REST_POSE);
  });

  it('begins upright, with no stream and no beer collected', () => {
    expect(at(0)).toEqual({ tilt: 0, head: 0, tail: 0, pool: 0, spout: 0 });
  });

  it('tilts smoothly to fully tilted and holds there', () => {
    let last = 0;
    for (let t = 0; t <= 1.2; t += 0.1) {
      expect(at(t).tilt).toBeGreaterThanOrEqual(last);
      last = at(t).tilt;
    }
    for (const t of [1.2, 3, 5, 6.9]) expect(at(t).tilt).toBe(1);
  });

  it('waits a few seconds after the stream stops before the glass comes back up', () => {
    expect(at(5.0).tail).toBe(1); // stream has stopped
    expect(at(6.9).tilt).toBe(1); // ...but the glass is still tilted
    expect(at(7.8).tilt).toBeGreaterThan(0);
    expect(at(7.8).tilt).toBeLessThan(1);
    expect(at(8.5).tilt).toBeLessThan(0.02);
  });

  it('only pours while the glass is tilted', () => {
    for (let t = 0; t < POUR_SECONDS; t += 0.05) {
      const { tilt, head, tail } = at(t);
      if (head > tail) expect(tilt).toBeGreaterThan(0.9);
    }
  });

  it('never has the back of the stream ahead of the front, and keeps every value between 0 and 1', () => {
    for (let t = 0; t < POUR_SECONDS; t += 0.05) {
      const pose = at(t);
      expect(pose.tail).toBeLessThanOrEqual(pose.head);
      for (const value of Object.values(pose)) {
        expect(value).toBeGreaterThanOrEqual(0);
        expect(value).toBeLessThanOrEqual(1);
      }
    }
  });

  it('shows the tap before the stream and takes it away after', () => {
    expect(at(0.4).spout).toBe(0);
    expect(at(1.0).spout).toBe(1);
    expect(at(1.2).head).toBeGreaterThan(0);
    expect(at(5.4).spout).toBe(0);
  });

  it('collects beer while pouring and lets it settle as the glass comes upright', () => {
    expect(at(1.0).pool).toBe(0);
    expect(at(4.8).pool).toBe(1);
    expect(at(8.0).pool).toBeLessThan(at(4.8).pool);
    expect(at(8.5).pool).toBeLessThan(0.02);
  });

  it('is continuous at the end, so the glass does not jump when the pour finishes', () => {
    const last = at(POUR_SECONDS - 0.001);
    expect(last.tilt).toBeLessThan(0.001);
    expect(last.pool).toBeLessThan(0.001);
    expect(last.spout).toBe(0);
    expect(last.head - last.tail).toBe(0); // no stream left on screen
  });
});
