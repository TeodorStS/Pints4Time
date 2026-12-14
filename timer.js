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

// ---------- Study / break cycles ----------
// A cycle alternates a study timer (the glass drains) with a break timer (the
// glass pours back up), forever. With no break (breakMs = null) it is just the
// plain timer above and stops at empty. Still no DOM and no clock of its own.

/** The longest whole-minute break that is still shorter than the study time (0 means none fits). */
export function maxBreakMinutes(studyMinutes) {
  return Math.max(0, Math.ceil(studyMinutes) - 1);
}

export function createCycle(studyMs, breakMs = null) {
  if (breakMs !== null) {
    if (!Number.isFinite(breakMs) || breakMs <= 0) {
      throw new RangeError('Break must be a positive number of milliseconds');
    }
    // Always shorter than the study time, whatever the caller does.
    if (breakMs >= studyMs) throw new RangeError('Break must be shorter than the study time');
  }
  return { studyMs, breakMs, phase: 'study', rounds: 0, timer: createTimer(studyMs) };
}

/**
 * Moves on to the next phase if the current one has run out. The next phase
 * starts at the moment the last one ended, not at `now`, so no time is lost when
 * a tab was asleep, and several phases can pass in a single call.
 */
export function advance(cycle, now) {
  if (cycle.breakMs === null) return cycle;
  let current = cycle;
  while (getStatus(current.timer, now) === 'finished' && current.timer.endsAt !== null) {
    const handoverAt = current.timer.endsAt;
    const toBreak = current.phase === 'study';
    current = {
      ...current,
      phase: toBreak ? 'break' : 'study',
      rounds: toBreak ? current.rounds + 1 : current.rounds, // study sessions completed
      timer: start(createTimer(toBreak ? current.breakMs : current.studyMs), handoverAt),
    };
  }
  return current;
}

/** 'idle' | 'running' | 'paused' | 'finished' ('finished' only happens without a break) */
export function getCycleStatus(cycle, now) {
  return getStatus(advance(cycle, now).timer, now);
}

export function getCycleRemaining(cycle, now) {
  return getRemaining(advance(cycle, now).timer, now);
}

/** How full the glass is: drains during study, refills during the break. */
export function getCycleFraction(cycle, now) {
  const current = advance(cycle, now);
  const fraction = getFraction(current.timer, now);
  return current.phase === 'study' ? fraction : 1 - fraction;
}

/** Whole percent full. Rounded so 0% only means empty, and 100% only means full. */
export function getCyclePercent(cycle, now) {
  const current = advance(cycle, now);
  if (current.phase === 'study') return getPercent(current.timer, now);
  const { durationMs } = current.timer;
  return Math.floor(((durationMs - getRemaining(current.timer, now)) * 100) / durationMs);
}

export function startCycle(cycle, now) {
  const current = advance(cycle, now);
  const timer = start(current.timer, now);
  return timer === current.timer ? current : { ...current, timer };
}

export function pauseCycle(cycle, now) {
  const current = advance(cycle, now);
  const timer = pause(current.timer, now);
  return timer === current.timer ? current : { ...current, timer };
}

/** Back to a full glass at the start of the first study session. */
export function resetCycle(cycle) {
  return createCycle(cycle.studyMs, cycle.breakMs);
}
