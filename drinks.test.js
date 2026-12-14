import { describe, expect, it } from 'vitest';
import { BEERS, GLASSES, profilePolygon } from './drinks.js';
import { polygonArea } from './tilt.js';

describe('profilePolygon', () => {
  it('is a straight-sided glass when the profile is straight', () => {
    const polygon = profilePolygon([[0, 10], [100, 10]]);
    expect(polygonArea(polygon)).toBeCloseTo(2 * 10 * 100, 6);
    const ys = polygon.map(([, y]) => y);
    expect(Math.min(...ys)).toBe(0);
    expect(Math.max(...ys)).toBe(100);
  });

  it('is mirror-symmetrical about the middle of the glass', () => {
    const polygon = profilePolygon(GLASSES.nonic.inner);
    const key = ([x, y]) => `${x.toFixed(6)},${y.toFixed(6)}`;
    const mirrored = new Set(polygon.map(([x, y]) => key([-x, y])));
    for (const point of polygon) expect(mirrored.has(key(point))).toBe(true);
  });

  it.each(Object.keys(GLASSES))('%s: spans from the rim to the base, and the beer space is inside the glass', (id) => {
    const { inner, outer } = GLASSES[id];
    const innerPolygon = profilePolygon(inner);
    const ys = innerPolygon.map(([, y]) => y);
    expect(Math.min(...ys)).toBeCloseTo(inner[0][0], 6);
    expect(Math.max(...ys)).toBeCloseTo(inner.at(-1)[0], 6);
    expect(polygonArea(innerPolygon)).toBeLessThan(polygonArea(profilePolygon(outer)));
    expect(polygonArea(innerPolygon)).toBeGreaterThan(0);
  });
});

describe('the drinks', () => {
  it('every beer is served in a glass that exists', () => {
    for (const beer of Object.values(BEERS)) expect(GLASSES).toHaveProperty(beer.glass);
  });
});
