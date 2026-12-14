// Glass shapes and beer colours. All names and artwork are original: the shapes
// are generic glassware and the colours are typical of each beer style.

// Each profile is a list of [y, halfWidth] points from rim to base, centred on x = 0.
// `outer` is the glass itself, `inner` is the space the beer fills.
export const GLASSES = {
  tulip: {
    name: 'Tulip pint',
    outer: [[30, 63], [75, 69], [125, 69], [210, 53], [290, 43], [345, 44]],
    inner: [[30, 58], [75, 64], [125, 64], [210, 48], [290, 38], [331, 38]],
  },
  nonic: {
    name: 'Nonic pint',
    outer: [[35, 66], [75, 65], [98, 73], [128, 63], [240, 54], [345, 46]],
    inner: [[35, 61], [75, 60], [98, 68], [128, 58], [240, 49], [333, 42]],
  },
  tumbler: {
    name: 'Tall tumbler',
    outer: [[15, 51], [345, 39]],
    inner: [[15, 46.5], [328, 35]],
  },
  mug: {
    name: 'Dimpled mug',
    outer: [[55, 74], [300, 74], [345, 70]],
    inner: [[55, 67], [300, 67], [329, 64]],
    handle: 'M74 105 C128 92 128 268 74 255',
    dimples: true,
  },
  weizen: {
    name: 'Wheat vase',
    outer: [[5, 57], [60, 62], [140, 53], [250, 36], [305, 34], [335, 43], [345, 44]],
    inner: [[5, 52], [60, 57], [140, 48], [250, 31], [305, 29], [326, 32]],
  },
  chalice: {
    name: 'Abbey chalice',
    outer: [[60, 78], [115, 84], [170, 70], [208, 32], [226, 9], [285, 8], [322, 13], [338, 48], [345, 50]],
    inner: [[60, 73], [115, 79], [170, 64], [200, 32], [212, 12]],
  },
};

// body/edge: beer colour in the middle and at the sides of the glass.
// page/ink: background and text, picked so text keeps at least 4.5:1 contrast.
// head: foam height. cascade: fine bubbles that sink, as in a nitro stout.
export const BEERS = {
  stout: {
    name: 'Dublin Dark', style: 'Irish dry stout', glass: 'tulip',
    body: '#24100b', edge: '#120605', foam: '#f1dfbd', head: 36, cascade: true,
    page: '#dba53a', ink: '#1d1109',
  },
  dry: {
    name: 'Tokyo Dry', style: 'Japanese dry lager', glass: 'tumbler',
    body: '#f5c531', edge: '#dc9f17', foam: '#fffdf6', head: 44,
    page: '#b9c2c9', ink: '#15191d',
  },
  pils: {
    name: 'Bohemian Gold', style: 'Czech pilsner', glass: 'mug',
    body: '#eaa21b', edge: '#c67c0d', foam: '#fff8e6', head: 42,
    page: '#1c4b38', ink: '#f7efda',
  },
  wheat: {
    name: 'Bavarian Cloud', style: 'German wheat beer', glass: 'weizen',
    body: '#eeae4b', edge: '#d58a28', foam: '#fffaf0', head: 52,
    page: '#24508c', ink: '#f8f3e6',
  },
  blonde: {
    name: 'Flemish Blonde', style: 'Belgian lager', glass: 'chalice',
    body: '#f3bd3c', edge: '#d8941c', foam: '#fffdf5', head: 26,
    page: '#97202a', ink: '#fbf0e2',
  },
  dubbel: {
    name: 'Abbey Ruby', style: 'Belgian dubbel', glass: 'chalice',
    body: '#74260f', edge: '#4a1208', foam: '#f3e2c6', head: 28,
    page: '#c9badb', ink: '#231229',
  },
  bitter: {
    name: 'London Copper', style: 'English bitter', glass: 'nonic',
    body: '#b9571a', edge: '#8c390d', foam: '#f8ead0', head: 20,
    page: '#17344d', ink: '#f6eedd',
  },
  haze: {
    name: 'Juicy Haze', style: 'Hazy IPA', glass: 'tulip',
    body: '#f2a33a', edge: '#e0842a', foam: '#fff6e2', head: 30,
    page: '#efb3a4', ink: '#34130f',
  },
};

/**
 * Smooth y-down cubic segments through the points. Slopes are limited the way a
 * monotone spline does it, so curves never bulge past the points given.
 */
function sideSegments(points) {
  const secants = points.slice(1).map(([y, x], i) => (x - points[i][1]) / (y - points[i][0]));
  const slopes = points.map((_, i) => {
    const before = secants[i - 1] ?? secants[i];
    const after = secants[i] ?? secants[i - 1];
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  });
  return points.slice(1).map(([y, x], i) => {
    const [y0, x0] = points[i];
    const third = (y - y0) / 3;
    return [[x0, y0], [x0 + slopes[i] * third, y0 + third], [x - slopes[i + 1] * third, y - third], [x, y]];
  });
}

const fmt = ([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`;

/** Closed path: down the right side, across the base, back up the left. */
export function profilePath(points) {
  const segments = sideSegments(points);
  const mirror = ([x, y]) => [-x, y];
  const down = segments.map(([, a, b, end]) => `C${fmt(a)} ${fmt(b)} ${fmt(end)}`);
  const up = segments.toReversed().map(([begin, a, b]) =>
    `C${fmt(mirror(b))} ${fmt(mirror(a))} ${fmt(mirror(begin))}`);
  const last = segments.at(-1)[3];
  return `M${fmt(segments[0][0])}${down.join('')}L${fmt(mirror(last))}${up.join('')}Z`;
}

/** Open path that follows the left wall, for the light streak on the glass. */
export function highlightPath(points, inset) {
  // Pull both ends in so the streak's round caps stay inside the glass.
  const ends = { 0: 14, [points.length - 1]: -14 };
  const segments = sideSegments(points.map(([y, x], i) => [y + (ends[i] ?? 0), -x * inset]));
  return `M${fmt(segments[0][0])}${segments.map(([, a, b, end]) => `C${fmt(a)} ${fmt(b)} ${fmt(end)}`).join('')}`;
}

/** Half-width of a profile at height y (linear is close enough to place labels). */
export function halfWidthAt(points, y) {
  const i = Math.max(1, points.findIndex(([py]) => py >= y));
  const [y0, x0] = points[i - 1];
  const [y1, x1] = points[i];
  return x0 + ((x1 - x0) * (y - y0)) / (y1 - y0);
}

/**
 * The inside of a glass as a closed polygon of [x, y] points, following the same smooth
 * curves that profilePath draws. Down the right side, across the base, back up the left,
 * so the last edge is the opening at the rim.
 */
export function profilePolygon(points, steps = 8) {
  const at = ([p0, p1, p2, p3], t) => {
    const u = 1 - t;
    const mix = (i) => u * u * u * p0[i] + 3 * u * u * t * p1[i] + 3 * u * t * t * p2[i] + t * t * t * p3[i];
    return [mix(0), mix(1)];
  };
  const segments = sideSegments(points);
  const right = [segments[0][0]];
  for (const segment of segments) {
    for (let i = 1; i <= steps; i++) right.push(at(segment, i / steps));
  }
  const left = right.toReversed().map(([x, y]) => [-x, y]);
  return [...right, ...left];
}
