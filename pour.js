// The little tilt-and-pour at the start of a break, as a pure function of how many
// seconds into the break we are. No DOM and no clock, so it is easy to test, and it
// stays right if the page is reloaded or paused part-way through.
//
// Timeline, in seconds:
//   0.0 - 1.2   the glass tilts toward the tap
//   0.5 - 1.0   the tap swings into view
//   1.0 - 1.5   the stream starts to flow and reaches the glass
//   1.4 - 4.8   beer collects in the low corner
//   4.5 - 5.0   the stream stops (the tail falls)
//   4.8 - 5.3   the tap swings away
//   5.0 - 7.0   a pause: the glass stays tilted and the beer settles
//   7.0 - 8.6   the glass comes back upright
// After that the glass is upright and the level just follows the break timer.

export const POUR_SECONDS = 8.6;

/** Nothing happening. The same object every time, so callers can compare with ===. */
export const REST_POSE = Object.freeze({ tilt: 0, head: 0, tail: 0, pool: 0, spout: 0 });

const clamp01 = (n) => Math.min(1, Math.max(0, n));
const ramp = (t, from, to) => clamp01((t - from) / (to - from));
const ease = (n) => n * n * (3 - 2 * n); // slow in, slow out

/**
 * Every value runs from 0 to 1.
 *   tilt  how far the glass is tilted (and moved aside, and lifted)
 *   head  how far down toward the glass the front of the stream has got
 *   tail  how far down the back of the stream has got (the stream is the part between)
 *   pool  how much beer has collected in the low corner of the tilted glass
 *   spout how visible the tap is
 */
export function getPourPose(elapsedSeconds) {
  const t = elapsedSeconds;
  if (!(t >= 0) || t >= POUR_SECONDS) return REST_POSE;

  const righting = 1 - ease(ramp(t, 7.0, 8.6));
  return {
    tilt: ease(ramp(t, 0, 1.2)) * righting,
    head: ease(ramp(t, 1.0, 1.5)),
    tail: ease(ramp(t, 4.5, 5.0)),
    pool: ease(ramp(t, 1.4, 4.8)) * righting,
    spout: ease(ramp(t, 0.5, 1.0)) * (1 - ease(ramp(t, 4.8, 5.3))),
  };
}
