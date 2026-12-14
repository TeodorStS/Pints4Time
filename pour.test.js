import { describe, expect, it } from 'vitest';
import { REST_POSE, STRAIGHTEN_FROM, STRAIGHTEN_TO, getPourPose } from './pour.js';

const BREAK = 300; // a five minute break
const at = (seconds, total = BREAK) => getPourPose(seconds, total);
const numbers = (pose) => [pose.tilt, pose.head, pose.tail, pose.spout];

describe('getPourPose', () => {
  it('is at rest outside the break and when given nonsense', () => {
    expect(at(-1)).toBe(REST_POSE);
    expect(at(BREAK)).toBe(REST_POSE);
    expect(at(BREAK + 60)).toBe(REST_POSE);
    expect(at(NaN)).toBe(REST_POSE);
    expect(at(undefined)).toBe(REST_POSE);
    expect(at(10, 0)).toBe(REST_POSE);
    expect(at(10, NaN)).toBe(REST_POSE);
  });

  it('begins upright with the tap away and no stream', () => {
    expect(at(0)).toEqual({ tilt: 0, head: 0, tail: 0, spout: 0, busy: true });
  });

  it('tilts smoothly over the first moments', () => {
    let last = 0;
    for (let t = 0; t <= 1.5; t += 0.1) {
      expect(at(t).tilt).toBeGreaterThanOrEqual(last);
      last = at(t).tilt;
    }
    expect(at(1.5).tilt).toBe(1);
  });

  it('stays tilted, and keeps pouring, for the whole middle of the break', () => {
    for (let t = 2; t < BREAK * STRAIGHTEN_FROM; t += 3) {
      const pose = at(t);
      expect(pose.tilt).toBe(1);
      expect(pose.head).toBe(1);
      expect(pose.tail).toBe(0);
      expect(pose.spout).toBe(1);
    }
  });

  it('straightens the glass through the last part of the pint, while still pouring', () => {
    let last = 1;
    for (let t = BREAK * STRAIGHTEN_FROM; t <= BREAK * STRAIGHTEN_TO; t += 1) {
      const pose = at(t);
      expect(pose.tilt).toBeLessThanOrEqual(last);
      last = pose.tilt;
      expect(pose.head - pose.tail).toBe(1); // the full stream is still running
    }
    expect(at(BREAK * STRAIGHTEN_TO).tilt).toBe(0);
    expect(at(BREAK * 0.78).tilt).toBeGreaterThan(0);
    expect(at(BREAK * 0.78).tilt).toBeLessThan(1);
  });

  it('is upright for the last moments, while the stream tails off and the tap lifts away', () => {
    expect(at(BREAK - 2).tilt).toBe(0);
    expect(at(BREAK - 1.3).tail).toBe(0);
    expect(at(BREAK - 0.4).tail).toBe(1);
    expect(at(BREAK - 0.45).spout).toBeGreaterThan(0);
    expect(at(BREAK - 0.001).spout).toBeLessThan(0.001);
  });

  it('never has the back of the stream ahead of the front, and keeps every value between 0 and 1', () => {
    for (const total of [60, 300, 900]) {
      for (let t = 0; t < total; t += total / 700) {
        const pose = at(t, total);
        expect(pose.tail).toBeLessThanOrEqual(pose.head);
        for (const value of numbers(pose)) {
          expect(value).toBeGreaterThanOrEqual(0);
          expect(value).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it('only changes a little between neighbouring moments, so nothing jumps', () => {
    let last = numbers(at(0));
    for (let t = 0.02; t < BREAK; t += 0.02) {
      const now = numbers(at(t));
      now.forEach((value, i) => expect(Math.abs(value - last[i])).toBeLessThan(0.08));
      last = now;
    }
  });

  it('flows into rest at the end without a jump', () => {
    const last = at(BREAK - 0.0001);
    expect(last.tilt).toBe(0);
    expect(last.spout).toBeLessThan(0.0001);
    expect(last.head - last.tail).toBe(0); // no stream left on screen
  });

  it('works the same way for the shortest break', () => {
    expect(at(30, 60).tilt).toBe(1);
    expect(at(40, 60).tilt).toBeLessThan(1);
    expect(at(59, 60).tilt).toBe(0);
  });

  it('says it is busy only near the start and the end', () => {
    expect(at(0.5).busy).toBe(true);
    expect(at(50).busy).toBe(false);
    expect(at(BREAK - 1).busy).toBe(true);
    expect(REST_POSE.busy).toBe(false);
  });
});
