// Timer maths only: no DOM, no clock of its own. Every function takes the
// current time (`now`, in ms) as an argument and returns a new state object.
//
// While running, the state stores the moment the timer ends rather than counting
// ticks, so it stays right when a background tab is throttled or a laptop sleeps.

export const MIN_MINUTES = 1;
export const MAX_MINUTES = 180;

export function minutesToMs(minutes) {
  if (!Number.isFinite(minutes) || minutes < MIN_MINUTES || minutes > MAX_MINUTES) {
    throw new RangeError(`Minutes must be between ${MIN_MINUTES} and ${MAX_MINUTES}`);
  }
  return Math.round(minutes * 60_000);
}

export function createTimer(durationMs) {
  if (!Number.isFinite(durationMs) || durationMs <= 0) {
    throw new RangeError('Duration must be a positive number of milliseconds');
  }
  // remainingMs is only read while the timer is stopped; endsAt only while it runs.
  return { durationMs, remainingMs: durationMs, endsAt: null };
}

export function getRemaining(timer, now) {
  const raw = timer.endsAt === null ? timer.remainingMs : timer.endsAt - now;
  // The upper clamp matters if the system clock is moved backwards.
  return Math.min(timer.durationMs, Math.max(0, raw));
}

/** 'idle' | 'running' | 'paused' | 'finished' */
export function getStatus(timer, now) {
  const remaining = getRemaining(timer, now);
  if (remaining === 0) return 'finished';
  if (timer.endsAt !== null) return 'running';
  return remaining === timer.durationMs ? 'idle' : 'paused';
}

/** Starts or resumes. Does nothing if already running or finished. */
export function start(timer, now) {
  const status = getStatus(timer, now);
  if (status === 'running' || status === 'finished') return timer;
  return { ...timer, endsAt: now + timer.remainingMs };
}

export function pause(timer, now) {
  if (getStatus(timer, now) !== 'running') return timer;
  return { ...timer, remainingMs: getRemaining(timer, now), endsAt: null };
}

export function reset(timer) {
  return createTimer(timer.durationMs);
}

/** How full the glass is, from 1 (just poured) to 0 (empty). */
export function getFraction(timer, now) {
  return getRemaining(timer, now) / timer.durationMs;
}

/** Whole percent, rounded up so 0% only ever means empty. */
export function getPercent(timer, now) {
  // Multiply before dividing: 0.07 * 100 is 7.000000000000001, which would ceil to 8.
  return Math.ceil((getRemaining(timer, now) * 100) / timer.durationMs);
}

/** mm:ss, rounded up so 00:00 only ever means finished. Minutes can exceed 59. */
export function formatTime(ms) {
  const totalSeconds = Math.ceil(Math.max(0, ms) / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
