// The pour at the start of a break, as a pure function of how far into the break we are.
// No DOM and no clock, so it is easy to test, and it stays right if the page is reloaded
// or paused part-way through.
//
// The glass is held at an angle under a tap for the whole break and filled steadily by a
// stream that keeps running. Near the end, as the glass fills, it is straightened up while
// the stream is still pouring. In seconds from the start, and as a fraction of the break:
//
//   0.0 - 1.5   the glass tilts toward the tap
//   0.0 - 0.9   the tap lowers into view
//   0.8 - 1.3   the stream starts and reaches the glass
//   fraction 0.60 - 0.96   the glass straightens, still pouring
//   last 1.3 - 0.4 s       the stream tails off
//   last 0.9 s             the tap lifts away

export const INTRO_SECONDS = 1.5;
export const STRAIGHTEN_FROM = 0.6;
export const STRAIGHTEN_TO = 0.96;

/** Nothing happening. The same object every time, so callers can compare with ===. */
export const REST_POSE = Object.freeze({ tilt: 0, head: 0, tail: 0, spout: 0, busy: false });

const clamp01 = (n) => Math.min(1, Math.max(0, n));
const ramp = (value, from, to) => clamp01((value - from) / (to - from));
const ease = (n) => n * n * (3 - 2 * n); // slow in, slow out

/**
 * Every value but `busy` runs from 0 to 1.
 *   tilt   how far the glass is tilted (the app also straightens it sooner if it would spill)
 *   head   how far down toward the glass the front of the stream has got
 *   tail   how far down the back of the stream has got (the stream is the part between)
 *   spout  how far the tap has come down into place
 *   busy   true while things move fast (the first and last seconds), so the page animates smoothly
 */
export function getPourPose(elapsedSeconds, totalSeconds) {
  if (!(totalSeconds > 0) || !(elapsedSeconds >= 0) || elapsedSeconds >= totalSeconds) return REST_POSE;

  const elapsed = elapsedSeconds;
  const remaining = totalSeconds - elapsed;
  const fraction = elapsed / totalSeconds;
  const head = ease(ramp(elapsed, 0.8, 1.3));
  return {
    tilt: ease(ramp(elapsed, 0, INTRO_SECONDS)) * (1 - ease(ramp(fraction, STRAIGHTEN_FROM, STRAIGHTEN_TO))),
    head,
    tail: Math.min(head, 1 - ease(ramp(remaining, 0.4, 1.3))),
    spout: ease(ramp(elapsed, 0, 0.9)) * ease(ramp(remaining, 0, 0.9)),
    busy: elapsed < 2 || remaining < 2,
  };
}
