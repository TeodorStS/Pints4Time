// Draws the pint and wires up the controls. All time calculations live in timer.js.
import * as T from './timer.js';
import { BEERS, GLASSES, halfWidthAt, highlightPath, profilePath, profilePolygon } from './drinks.js';
import { REST_POSE, getPourPose } from './pour.js';
import { areaBelow, surfaceForArea, turnPoint, verticalCrossings } from './tilt.js';

const $ = (id) => document.getElementById(id);
const SVG_NS = 'http://www.w3.org/2000/svg';
const STORAGE_KEY = 'pint-timer';
const RIM_GAP = 6; // space between the top of a full head and the rim

// The pour during a break (timeline and easing are in pour.js).
const PIVOT_Y = 300;      // the glass tilts about a point low on its body, as if held there
const TILT_DEG = 32;
const SPILL_MARGIN = 10;  // the beer is never allowed closer than this to the low edge of the rim
const TAP_GAP = 16;       // how far the tap's nozzle sits above the glass's rim
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const el = {
  pint: $('pint'), time: $('time'), percent: $('percent'), status: $('status'),
  toggle: $('toggle'), reset: $('reset'), options: $('options'), durations: $('durations'),
  custom: $('custom'), customError: $('custom-error'), locked: $('locked'),
  breaks: $('breaks'), customBreak: $('custom-break'), breakError: $('break-error'), breakNote: $('break-note'),
};

const prefs = loadPrefs();
let cycle = makeCycle();
let shownKey = null;
let rig = null;          // the current glass as geometry, for the pour; built in drawDrink
let poseWasRest = false;
let frameRequest = 0;

function makeCycle() {
  const breakMs = prefs.breakMinutes ? T.minutesToMs(prefs.breakMinutes) : null;
  return T.createCycle(T.minutesToMs(prefs.minutes), breakMs);
}

// ---------- Saved choices ----------

function loadPrefs() {
  const defaults = { beer: 'stout', glass: 'tulip', minutes: 25, breakMinutes: 0 };
  try {
    const saved = { ...defaults, ...JSON.parse(localStorage.getItem(STORAGE_KEY)) };
    if (!Object.hasOwn(BEERS, saved.beer) || !Object.hasOwn(GLASSES, saved.glass)) return defaults;
    T.minutesToMs(saved.minutes); // throws if out of range
    const { breakMinutes } = saved;
    if (!Number.isInteger(breakMinutes) || breakMinutes < 0 || breakMinutes > T.maxBreakMinutes(saved.minutes)) {
      return defaults;
    }
    return saved;
  } catch {
    return defaults;
  }
}

function savePrefs() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch { /* storage blocked: choices just won't be remembered */ }
}

// ---------- Drawing ----------

function svg(tag, attrs, text) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  if (text) node.textContent = text;
  return node;
}

/** Surface height (in SVG units) when the glass is full and when it is empty. */
function beerRange() {
  const { inner } = GLASSES[prefs.glass];
  return { full: inner[0][0] + RIM_GAP + BEERS[prefs.beer].head, empty: inner.at(-1)[0] };
}

const surfaceAt = (fraction) => {
  const { full, empty } = beerRange();
  return empty - fraction * (empty - full);
};

function foamPath(head) {
  // A flat underside and a lumpy top, wide enough for every glass.
  let d = `M-96 4V${-head + 5}`;
  for (let x = -96, i = 0; x < 96; x += 16, i++) d += `q8 ${i % 2 ? -7 : -10} 16 0`;
  return `${d}V4Z`;
}

function drawBubbles(beer) {
  const count = beer.cascade ? 70 : 34;
  $('bubbles').replaceChildren(...Array.from({ length: count }, () => {
    const duration = beer.cascade ? 7 + Math.random() * 6 : 4 + Math.random() * 5;
    const start = Math.random();
    const bubble = svg('circle', {
      cx: (Math.random() * 150 - 75).toFixed(1),
      r: (beer.cascade ? 0.6 + Math.random() * 0.8 : 1 + Math.random() * 2).toFixed(1),
    });
    // --rest scatters bubbles when they are not animated; the delay matches it when they are.
    bubble.style.cssText =
      `--rest:${((1 - start) * 320).toFixed(0)}px;animation-duration:${duration.toFixed(1)}s;animation-delay:${(-start * duration).toFixed(1)}s`;
    return bubble;
  }));
  $('bubbles').classList.toggle('cascade', Boolean(beer.cascade));
}

function drawLacing() {
  // Foam left clinging to the walls, revealed as the beer drops past it.
  const { inner } = GLASSES[prefs.glass];
  const { full, empty } = beerRange();
  const blobs = [];
  for (let y = full + 8, i = 0; y < empty - 20; y += 17, i++) {
    for (const side of [-1, 1]) {
      const size = 5 + ((i * 7 + (side > 0 ? 3 : 0)) % 6);
      blobs.push(svg('ellipse', { cx: side * halfWidthAt(inner, y), cy: y, rx: size * 1.7, ry: size * 0.55 }));
    }
  }
  $('lacing').replaceChildren(...blobs);
}

function drawMarks() {
  // Etched lines at 3/4, 1/2 and 1/4. While studying they show the time left when the
  // beer drains to that line; during a break, the time left until it has filled back up.
  const { outer } = GLASSES[prefs.glass];
  const breaking = cycle.phase === 'break';
  const phaseMs = breaking ? cycle.breakMs : cycle.studyMs;
  $('marks').replaceChildren(...[0.75, 0.5, 0.25].flatMap((fraction) => {
    const y = surfaceAt(fraction);
    const x = -halfWidthAt(outer, y) - 5;
    return [
      svg('line', { x1: x, x2: x - 12, y1: y, y2: y }),
      svg('text', { x: x - 16, y: y + 4 }, T.formatTime(phaseMs * (breaking ? 1 - fraction : fraction))),
    ];
  }));
}

function drawDrink() {
  const beer = BEERS[prefs.beer];
  const glass = GLASSES[prefs.glass];
  const root = document.documentElement.style;
  for (const key of ['body', 'edge', 'foam', 'page', 'ink']) root.setProperty(`--${key}`, beer[key]);
  document.querySelector('meta[name="theme-color"]').content = beer.page;

  // Stop the light streak before a stemmed bowl curves in to its stem.
  const straightish = glass.inner.filter(([, x]) => x > glass.inner[0][1] * 0.5);

  $('outer-shape').setAttribute('d', profilePath(glass.outer));
  $('inner-shape').setAttribute('d', profilePath(glass.inner));
  $('handle').setAttribute('d', glass.handle ?? '');
  $('highlight').setAttribute('d', highlightPath(straightish, 0.78));
  $('foam').setAttribute('d', foamPath(beer.head));
  $('dimples').replaceChildren(...(glass.dimples
    ? [0, 1, 2].flatMap((row) => [-44, 0, 44].map((cx) =>
        svg('ellipse', { cx, cy: 128 + row * 66, rx: 18, ry: 27 })))
    : []));
  drawBubbles(beer);
  drawLacing();
  drawMarks();
  rig = { inner: profilePolygon(glass.inner), outer: glass.outer, rim: { y: glass.inner[0][0], half: glass.inner[0][1] } };
}

// ---------- The pour ----------

/** Where the glass sits when tilted by `amount` (0 = upright, 1 = fully tilted). */
function placement(amount) {
  const deg = TILT_DEG * amount;
  const turn = (x, y) => turnPoint([x, y], deg, PIVOT_Y);
  const { rim, outer } = rig;
  const shift = -Math.max(0, turn(rim.half, rim.y)[0] - 128); // lean left so the rim stays on screen
  const lowest = Math.max(...outer.flatMap(([y, x]) => [turn(x, y)[1], turn(-x, y)[1]]));
  const lift = -Math.max(0, lowest - outer.at(-1)[0]); // keep the base from dipping below the bar
  const world = ([x, y]) => {
    const [wx, wy] = turn(x, y);
    return [wx + shift, wy + lift];
  };
  return { deg, shift, lift, world, rimLeft: world([-rim.half, rim.y]), rimRight: world([rim.half, rim.y]) };
}

/**
 * Everything about the glass at one moment: its placement, the polygon of its inside, and the
 * height of the beer's surface. The surface comes from how much beer there is, so it sits where
 * it really would in a tilted glass instead of simply sliding up.
 */
function frameFor(amount, fraction) {
  const place = placement(amount);
  const upright = surfaceAt(fraction);
  const poly = rig.inner.map(place.world);
  const surface = amount > 0 ? surfaceForArea(poly, areaBelow(rig.inner, upright)) : upright;
  return { ...place, poly, surface, dy: amount > 0 ? surface - place.lift - upright : 0 };
}

/** Straightens the glass as far as needed to keep the beer from reaching the low edge of the rim. */
function limitForSpill(amount, fraction) {
  const volume = areaBelow(rig.inner, surfaceAt(fraction));
  const clearance = (a) => {
    const place = placement(a);
    const surface = surfaceForArea(rig.inner.map(place.world), volume);
    return surface - Math.max(place.rimLeft[1], place.rimRight[1]) - SPILL_MARGIN;
  };
  if (clearance(amount) >= 0) return amount;
  let [fits, spills] = [0, amount];
  for (let i = 0; i < 16; i++) {
    const middle = (fits + spills) / 2;
    if (clearance(middle) >= 0) fits = middle;
    else spills = middle;
  }
  return fits;
}

/** Where we are in the pour, from how far into the break the timer is. */
function currentPose(now) {
  if (reducedMotion.matches || cycle.phase !== 'break') return REST_POSE;
  const total = cycle.timer.durationMs / 1000;
  return getPourPose(total - T.getRemaining(cycle.timer, now) / 1000, total);
}

function setTransform(node, value) {
  if (value) node.setAttribute('transform', value);
  else node.removeAttribute('transform');
}

function applyPose(pose, fraction) {
  const n = (value) => value.toFixed(2);
  const amount = pose.tilt > 0 ? limitForSpill(pose.tilt, fraction) : 0;
  const frame = frameFor(amount, fraction);
  const turned = amount > 0;
  const about = `0 ${PIVOT_Y}`;

  setTransform($('glass'), turned && `translate(${n(frame.shift)} ${n(frame.lift)}) rotate(${n(frame.deg)} ${about})`);
  setTransform($('untilt'), turned && `rotate(${n(-frame.deg)} ${about})`);
  setTransform($('level-shift'), turned && `translate(0 ${n(frame.dy)})`);
  setTransform($('relace'), turned && `translate(0 ${n(-frame.dy)}) rotate(${n(frame.deg)} ${about})`);
  $('marks').style.opacity = n(1 - amount);

  const tapShown = pose.spout > 0;
  $('tap').toggleAttribute('hidden', !tapShown);
  if (!tapShown) {
    for (const id of ['stream', 'stream-shine', 'rivulet', 'splash']) $(id).setAttribute('hidden', '');
    return;
  }

  // The tap hangs just above the rim, over the middle of the opening (a bit toward the low
  // edge while the glass is tilted, so the stream runs down the wall).
  const { rimLeft, rimRight } = frame;
  const across = 0.5 + 0.12 * amount;
  const x = rimLeft[0] + across * (rimRight[0] - rimLeft[0]);
  const rimHere = rimLeft[1] + ((x - rimLeft[0]) / (rimRight[0] - rimLeft[0])) * (rimRight[1] - rimLeft[1]);
  const tip = rimHere - TAP_GAP;
  setTransform($('tap'), `translate(${n(x)} ${n(tip - (1 - pose.spout) * 180)})`);

  // The stream falls to the beer if there is beer under it, otherwise to the wall of the glass.
  const [entry, exit] = verticalCrossings(frame.poly, x);
  const hit = exit === undefined ? tip + 70 : frame.surface < exit ? Math.max(frame.surface, entry) : exit;
  const top = tip + (hit - tip) * pose.tail;
  const bottom = tip + (hit - tip) * pose.head;
  const width = (y) => 9.5 - 3.5 * Math.min(1, (y - tip) / Math.max(hit - tip, 1)); // thins as it falls
  const [wTop, wBottom] = [width(top) / 2, width(bottom) / 2];

  const streaming = bottom - top >= 1;
  $('stream').toggleAttribute('hidden', !streaming);
  $('stream-shine').toggleAttribute('hidden', !streaming);
  $('stream').setAttribute('d', `M${n(x - wTop)} ${n(top)}H${n(x + wTop)}L${n(x + wBottom)} ${n(bottom)}H${n(x - wBottom)}Z`);
  $('stream-shine').setAttribute('d', `M${n(x - 1.6)} ${n(top)}V${n(bottom)}`);

  // Where the stream lands on the glass rather than on the beer, it runs down the wall to the beer.
  const onWall = streaming && bottom >= hit - 0.5 && frame.surface > hit + 2; // the beer is below where it lands
  $('rivulet').toggleAttribute('hidden', !onWall);
  if (onWall) {
    const wall = frame.poly.slice(0, frame.poly.length / 2); // the right-hand side, rim to base
    const run = [[x, hit], ...wall.filter(([, y]) => y > hit && y < frame.surface)];
    const below = wall.find(([, y]) => y >= frame.surface);
    const last = run.at(-1);
    if (below) run.push([last[0] + ((below[0] - last[0]) * (frame.surface - last[1])) / Math.max(below[1] - last[1], 0.01), frame.surface]);
    $('rivulet').setAttribute('d', `M${run.map(([px, py]) => `${n(px)} ${n(py)}`).join('L')}`);
  }

  const landed = streaming && bottom >= hit - 0.5;
  $('splash').toggleAttribute('hidden', !landed);
  setTransform($('splash'), landed && `translate(${n(x)} ${n(hit)})`);
}

// ---------- Rendering the timer ----------

const TOGGLE_TEXT = { idle: 'Start', running: 'Pause', paused: 'Resume', finished: 'Pour another' };

function statusText(status, phase, round) {
  if (cycle.breakMs === null) {
    return { idle: 'Ready to drink', running: 'Going down', paused: 'Paused', finished: 'Glass empty. Time’s up!' }[status];
  }
  if (status === 'idle') return 'Ready to study';
  const where = phase === 'study' ? `Study, round ${round}` : 'Break, topping up your pint';
  return status === 'paused' ? `Paused. ${where}` : where;
}

function render() {
  const now = Date.now();
  cycle = T.advance(cycle, now); // may move from study to break, or back
  const { phase } = cycle;
  const status = T.getCycleStatus(cycle, now);
  const fraction = T.getCycleFraction(cycle, now);
  const time = T.formatTime(T.getCycleRemaining(cycle, now));
  const surface = surfaceAt(fraction);

  el.pint.style.setProperty('--surface', `${surface.toFixed(2)}px`);
  el.pint.style.setProperty('--foam-scale', (0.25 + 0.75 * fraction).toFixed(3));

  const pose = currentPose(now);
  const resting = pose === REST_POSE;
  if (!resting || !poseWasRest) applyPose(pose, fraction);
  poseWasRest = resting;
  // Smooth frames while things move quickly (the first and last seconds of a break); the
  // 100 ms timer is plenty for the slow middle.
  if (pose.busy && status === 'running' && !frameRequest) {
    frameRequest = requestAnimationFrame(() => { frameRequest = 0; render(); });
  }
  el.time.textContent = time;
  el.percent.textContent = `${T.getCyclePercent(cycle, now)}%`;

  const label = phase === 'break' ? 'Break ' : '';
  const title = {
    idle: 'Pint Timer', running: `${label}${time} · Pint Timer`,
    paused: `Paused ${time} · Pint Timer`, finished: 'Glass empty! · Pint Timer',
  }[status];
  if (document.title !== title) document.title = title;

  const round = cycle.rounds + (phase === 'study' ? 1 : 0);
  const key = `${status}|${phase}|${round}|${cycle.breakMs}`;
  if (key === shownKey) return;
  if (!shownKey || shownKey.split('|')[1] !== phase) drawMarks();
  shownKey = key;
  document.body.dataset.status = status;
  document.body.dataset.phase = phase;
  el.status.textContent = statusText(status, phase, round);
  el.toggle.textContent = TOGGLE_TEXT[status];
  el.durations.disabled = status === 'running';
  el.breaks.disabled = status === 'running';
  el.locked.hidden = status !== 'running';
}

/** Refill the glass with a short pouring animation. */
function pour() {
  el.pint.classList.add('pouring');
  clearTimeout(pour.timeout);
  pour.timeout = setTimeout(() => el.pint.classList.remove('pouring'), 1000);
}

// ---------- Controls ----------

/** Returns the chosen minutes, or null (with an error shown) if the custom value is invalid. */
function readMinutes() {
  const choice = el.options.elements.duration.value;
  const isCustom = choice === 'custom';
  el.custom.hidden = !isCustom;
  const valid = !isCustom || el.custom.validity.valid;
  el.customError.hidden = valid;
  el.customError.textContent = valid ? '' : 'Enter a whole number of minutes from 1 to 180.';
  el.custom.setAttribute('aria-invalid', String(!valid));
  if (valid) el.custom.removeAttribute('aria-describedby');
  else el.custom.setAttribute('aria-describedby', 'custom-error');
  if (!valid) return null;
  return Number(isCustom ? el.custom.value : choice);
}

/**
 * Returns the chosen break in minutes (0 for none), or null (with an error shown) if the
 * custom value is invalid. The break always has to be shorter than the study time, so
 * choices that don't fit are greyed out, and a chosen one that stops fitting is switched off.
 */
function readBreak(studyMinutes) {
  const radios = [...el.options.elements.break];
  const off = radios.find((radio) => radio.value === '0');
  const max = studyMinutes === null ? T.MAX_MINUTES - 1 : T.maxBreakMinutes(studyMinutes);
  for (const radio of radios) {
    if (radio === off) continue;
    radio.disabled = (radio.value === 'custom' ? T.MIN_MINUTES : Number(radio.value)) > max;
  }

  let checked = radios.find((radio) => radio.checked);
  el.breakNote.textContent = '';
  if (checked.disabled) {
    off.checked = true;
    checked = off;
    el.breakNote.textContent = 'Break switched off: it has to be shorter than the study time.';
  }

  const isCustom = checked.value === 'custom';
  el.customBreak.hidden = !isCustom;
  el.customBreak.max = String(Math.max(max, T.MIN_MINUTES));
  const valid = !isCustom || el.customBreak.validity.valid;
  el.breakError.hidden = valid;
  el.breakError.textContent = valid ? '' : `Enter a whole number of minutes from 1 to ${max}, so it is shorter than the study time.`;
  el.customBreak.setAttribute('aria-invalid', String(!valid));
  if (valid) el.customBreak.removeAttribute('aria-describedby');
  else el.customBreak.setAttribute('aria-describedby', 'break-error');
  if (!valid) return null;
  return Number(isCustom ? el.customBreak.value : checked.value);
}

/** Applies the chosen study and break times. Returns false if they are invalid. */
function applySettings() {
  const minutes = readMinutes();
  const breakMinutes = readBreak(minutes); // also keeps the break choices in step with the study time
  if (minutes === null || breakMinutes === null) return false;
  const studyMs = T.minutesToMs(minutes);
  const breakMs = breakMinutes ? T.minutesToMs(breakMinutes) : null;
  if (studyMs === cycle.studyMs && breakMs === cycle.breakMs) return true; // keep a paused timer's progress
  prefs.minutes = minutes;
  prefs.breakMinutes = breakMinutes;
  savePrefs();
  cycle = T.createCycle(studyMs, breakMs);
  pour();
  drawMarks();
  render();
  return true;
}

el.toggle.addEventListener('click', () => {
  const now = Date.now();
  if (T.getCycleStatus(cycle, now) === 'running') {
    cycle = T.pauseCycle(cycle, now);
  } else {
    if (!applySettings()) {
      document.querySelector('input[aria-invalid="true"]')?.focus();
      return;
    }
    if (T.getCycleStatus(cycle, now) === 'finished') {
      cycle = T.resetCycle(cycle);
      pour();
    }
    cycle = T.startCycle(cycle, now);
  }
  render();
});

el.reset.addEventListener('click', () => {
  cycle = T.resetCycle(cycle);
  pour();
  render();
});

// 'change' rather than 'input', so half-typed numbers are not flagged or applied.
for (const group of [el.durations, el.breaks]) {
  group.addEventListener('change', (event) => {
    applySettings();
    if (event.target.value === 'custom') (group === el.breaks ? el.customBreak : el.custom).select();
  });
}

// Enter in the custom field commits the value instead of reloading the page.
el.options.noValidate = true;
el.options.addEventListener('submit', (event) => {
  event.preventDefault();
  applySettings();
});

function choice(name, value, checked, picture, title, detail) {
  const label = document.createElement('label');
  label.className = 'choice';
  const input = Object.assign(document.createElement('input'), { type: 'radio', name, value });
  input.defaultChecked = checked;
  const text = document.createElement('span');
  text.className = 'choice-text';
  text.append(Object.assign(document.createElement('b'), { textContent: title }));
  if (detail) text.append(Object.assign(document.createElement('small'), { textContent: detail }));
  label.append(input, picture, text);
  return label;
}

function buildPickers() {
  $('beers').append(...Object.entries(BEERS).map(([id, beer]) => {
    const swatch = document.createElement('span');
    swatch.className = 'swatch';
    swatch.style.cssText = `--swatch-foam:${beer.foam};--swatch-beer:${beer.body}`;
    return choice('beer', id, id === prefs.beer, swatch, beer.name, beer.style);
  }));

  $('glasses').append(...Object.entries(GLASSES).map(([id, glass]) => {
    const icon = svg('svg', { viewBox: '-120 -5 240 360', 'aria-hidden': 'true', class: 'glass-icon' });
    if (glass.handle) icon.append(svg('path', { d: glass.handle }));
    icon.append(svg('path', { d: profilePath(glass.outer) }));
    return choice('glass', id, id === prefs.glass, icon, glass.name);
  }));

  $('beers').addEventListener('change', (event) => {
    prefs.beer = event.target.value;
    // Each beer arrives in its usual glass; the glass can then be swapped.
    prefs.glass = BEERS[prefs.beer].glass;
    el.options.elements.glass.value = prefs.glass;
    savePrefs();
    drawDrink();
    render();
  });
  $('glasses').addEventListener('change', (event) => {
    prefs.glass = event.target.value;
    savePrefs();
    drawDrink();
    render();
  });
}

// ---------- Start up ----------

buildPickers();
const isPreset = [...el.options.elements.duration].some((radio) => radio.value === String(prefs.minutes));
if (!isPreset) el.custom.value = prefs.minutes;
el.options.elements.duration.value = isPreset ? String(prefs.minutes) : 'custom';
const isBreakPreset = [...el.options.elements.break].some((radio) => radio.value === String(prefs.breakMinutes));
if (!isBreakPreset) el.customBreak.value = prefs.breakMinutes;
el.options.elements.break.value = isBreakPreset ? String(prefs.breakMinutes) : 'custom';
readBreak(readMinutes());
drawDrink();
render();

// An interval, not requestAnimationFrame: it keeps the tab title going in the background.
setInterval(render, 100);
document.addEventListener('visibilitychange', render);
