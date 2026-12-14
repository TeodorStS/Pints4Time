// Geometry for a tilted glass: how much beer is in it, and where its surface is.
// Plain maths on lists of [x, y] points (y grows downward, as in SVG). No DOM.
//
// The glass is treated as a flat outline, and "amount of beer" means the area of
// that outline below the surface. That keeps the beer's volume the same however the
// glass is tilted, so the level rises because beer is poured in, not by magic.

export function polygonArea(polygon) {
  let twice = 0;
  for (let i = 0; i < polygon.length; i++) {
    const [x1, y1] = polygon[i];
    const [x2, y2] = polygon[(i + 1) % polygon.length];
    twice += x1 * y2 - x2 * y1;
  }
  return Math.abs(twice) / 2;
}

/** Area of the part of the polygon at or below the horizontal line at height y. */
export function areaBelow(polygon, y) {
  const kept = [];
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    const aBelow = a[1] >= y;
    if (aBelow) kept.push(a);
    if (aBelow !== b[1] >= y) {
      const along = (y - a[1]) / (b[1] - a[1]);
      kept.push([a[0] + along * (b[0] - a[0]), y]);
    }
  }
  return polygonArea(kept);
}

/** The height of the beer's surface when `area` of the polygon is filled from the bottom. */
export function surfaceForArea(polygon, area) {
  const ys = polygon.map(([, y]) => y);
  let top = Math.min(...ys);
  let bottom = Math.max(...ys);
  if (!(area > 0)) return bottom;
  if (area >= areaBelow(polygon, top)) return top;
  for (let i = 0; i < 40; i++) {
    const middle = (top + bottom) / 2;
    if (areaBelow(polygon, middle) > area) top = middle; // too much beer: surface must be lower
    else bottom = middle;
  }
  return (top + bottom) / 2;
}

/** Turns a point clockwise by `degrees` about (0, pivotY). */
export function turnPoint([x, y], degrees, pivotY) {
  const radians = (degrees * Math.PI) / 180;
  const [cos, sin] = [Math.cos(radians), Math.sin(radians)];
  return [x * cos - (y - pivotY) * sin, pivotY + x * sin + (y - pivotY) * cos];
}

/** Heights at which a vertical line at x crosses the polygon's edges, top first. */
export function verticalCrossings(polygon, x) {
  const heights = [];
  for (let i = 0; i < polygon.length; i++) {
    const [x1, y1] = polygon[i];
    const [x2, y2] = polygon[(i + 1) % polygon.length];
    if (x1 !== x2 && (x1 <= x) !== (x2 <= x)) heights.push(y1 + ((x - x1) / (x2 - x1)) * (y2 - y1));
  }
  return heights.sort((a, b) => a - b);
}
