import { describe, expect, it } from 'vitest';
import { areaBelow, polygonArea, surfaceForArea, turnPoint, verticalCrossings } from './tilt.js';

// A straight-sided glass 100 wide and 200 tall, rim at y = 0 and base at y = 200.
const box = [[-50, 0], [-50, 200], [50, 200], [50, 0]];
// A glass that gets narrower toward the base.
const taper = [[-60, 0], [-30, 200], [30, 200], [60, 0]];
const turnAll = (polygon, degrees) => polygon.map((p) => turnPoint(p, degrees, 150));

describe('polygonArea', () => {
  it('measures a rectangle and a trapezoid', () => {
    expect(polygonArea(box)).toBe(20000);
    expect(polygonArea(taper)).toBe(18000);
  });

  it('does not depend on which way round the points go', () => {
    expect(polygonArea([...box].reverse())).toBe(20000);
  });
});

describe('areaBelow', () => {
  it('gives the whole shape at the top and nothing at the bottom', () => {
    expect(areaBelow(box, 0)).toBe(20000);
    expect(areaBelow(box, 200)).toBe(0);
    expect(areaBelow(box, 999)).toBe(0);
    expect(areaBelow(box, -999)).toBe(20000);
  });

  it('measures partial fills', () => {
    expect(areaBelow(box, 100)).toBe(10000);
    expect(areaBelow(box, 150)).toBe(5000);
  });

  it('counts more of a glass that is wider at the top', () => {
    // Half the height filled holds more than half the volume of a tapered glass.
    expect(areaBelow(taper, 100)).toBeLessThan(areaBelow(taper, 0) / 2);
  });
});

describe('surfaceForArea', () => {
  it('finds the surface of a straight glass', () => {
    expect(surfaceForArea(box, 5000)).toBeCloseTo(150, 5);
    expect(surfaceForArea(box, 10000)).toBeCloseTo(100, 5);
  });

  it('is the bottom of the glass with no beer, and the top when full or overfull', () => {
    expect(surfaceForArea(box, 0)).toBe(200);
    expect(surfaceForArea(box, -5)).toBe(200);
    expect(surfaceForArea(box, 20000)).toBe(0);
    expect(surfaceForArea(box, 1e9)).toBe(0);
  });

  it('hits the area it was asked for', () => {
    for (const shape of [box, taper]) {
      for (const area of [100, 2500, 9000, 15000]) {
        expect(areaBelow(shape, surfaceForArea(shape, area))).toBeCloseTo(area, 3);
      }
    }
  });

  it('keeps the same amount of beer however far the glass is tilted', () => {
    for (const degrees of [0, 15, 30, 45]) {
      const tilted = turnAll(taper, degrees);
      expect(areaBelow(tilted, surfaceForArea(tilted, 4000))).toBeCloseTo(4000, 3);
    }
  });

  it('puts the surface somewhere inside a tilted glass, between its highest and lowest points', () => {
    const tilted = turnAll(box, 40);
    const ys = tilted.map(([, y]) => y);
    const surface = surfaceForArea(tilted, 5000);
    expect(surface).toBeGreaterThan(Math.min(...ys));
    expect(surface).toBeLessThan(Math.max(...ys));
  });

  it('leaves the beer deeper in the low corner the more it is tilted, for the same beer', () => {
    // The same 5000 of beer pools into a smaller region when tilted, so it sits lower on screen
    // relative to the glass's lowest point.
    const depth = (degrees) => {
      const tilted = turnAll(box, degrees);
      return Math.max(...tilted.map(([, y]) => y)) - surfaceForArea(tilted, 5000);
    };
    expect(depth(40)).toBeGreaterThan(depth(0));
  });

  it('rises smoothly as beer is added', () => {
    const tilted = turnAll(taper, 30);
    let last = Infinity;
    for (let area = 0; area <= 12000; area += 500) {
      const surface = surfaceForArea(tilted, area);
      expect(surface).toBeLessThanOrEqual(last);
      last = surface;
    }
  });
});

describe('turnPoint', () => {
  it('leaves the pivot alone', () => {
    const [x, y] = turnPoint([0, 150], 37, 150);
    expect(x).toBeCloseTo(0, 9);
    expect(y).toBeCloseTo(150, 9);
  });

  it('turns clockwise: the top of the glass swings to the right', () => {
    const [x, y] = turnPoint([0, 50], 90, 150); // 100 above the pivot
    expect(x).toBeCloseTo(100, 9);
    expect(y).toBeCloseTo(150, 9);
  });

  it('is undone by turning back', () => {
    const [x, y] = turnPoint(turnPoint([40, 20], 28, 300), -28, 300);
    expect(x).toBeCloseTo(40, 9);
    expect(y).toBeCloseTo(20, 9);
  });
});

describe('verticalCrossings', () => {
  it('finds where a vertical line enters and leaves a glass', () => {
    expect(verticalCrossings(box, 0)).toEqual([0, 200]);
    const [rim, wall] = verticalCrossings(taper, 45); // the right-hand wall slants in
    expect(rim).toBe(0);
    expect(wall).toBeCloseTo(100, 9);
  });

  it('finds nothing outside the glass', () => {
    expect(verticalCrossings(box, 80)).toEqual([]);
    expect(verticalCrossings(box, -80)).toEqual([]);
  });

  it('sorts the heights from the top', () => {
    const heights = verticalCrossings(turnAll(box, 30), 10);
    expect(heights).toEqual([...heights].sort((a, b) => a - b));
    expect(heights).toHaveLength(2);
  });
});
