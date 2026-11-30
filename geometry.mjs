const radians = Math.PI / 180;
const earthRadius = 6371008.8;
const acre = 4046.8564224;

export function closeRing(points) {
  if (!points.length) return [];
  return samePoint(points[0], points.at(-1)) ? points : [...points, points[0]];
}

export const samePoint = (a, b) => a[0] === b[0] && a[1] === b[1];
export const validPoint = p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])
  && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 85.05112878;

function signedArea(ring) {
  const origin = ring[0]?.[1] ?? 0;
  let sum = 0;
  for (let i = 1; i < ring.length; i++) {
    const [a, b] = [ring[i - 1], ring[i]];
    sum += (b[0] - a[0]) * radians * (
      Math.sin(a[1] * radians) + Math.sin(b[1] * radians) - 2 * Math.sin(origin * radians)
    );
  }
  return sum * earthRadius ** 2 / 2;
}

export function polygonArea(polygon) {
  const [outer, ...holes] = polygon;
  if (!outer) return 0;
  return Math.max(0, Math.abs(signedArea(outer)) - holes.reduce((sum, hole) => sum + Math.abs(signedArea(hole)), 0));
}

export function areaStats(boundaries, completed, clip = globalThis.polygonClipping) {
  const combined = boundaries.length ? clip.union(...boundaries) : [];
  const completion = combined.length && completed.length
    ? clip.intersection(combined, clip.union(...completed)) : [];
  const total = combined.reduce((sum, polygon) => sum + polygonArea(polygon), 0);
  const done = Math.min(total, completion.reduce((sum, polygon) => sum + polygonArea(polygon), 0));
  return {total, done, remaining: total - done, percent: total ? 100 * done / total : 0, combined, completion};
}

export const hectares = meters => meters / 10000;
export const acres = meters => meters / acre;

function insideRing([x, y], ring) {
  let inside = false;
  for (let i = 1; i < ring.length; i++) {
    const [a, b] = [ring[i - 1], ring[i]];
    if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) {
      inside = !inside;
    }
  }
  return inside;
}

function pointSegmentDistance(point, a, b) {
  const k = earthRadius * radians;
  const lonScale = k * Math.cos(point[1] * radians);
  const [ax, ay] = [(a[0] - point[0]) * lonScale, (a[1] - point[1]) * k];
  const [dx, dy] = [(b[0] - a[0]) * lonScale, (b[1] - a[1]) * k];
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lengthSq)) : 0;
  return Math.hypot(ax + t * dx, ay + t * dy);
}

export function boundaryStatus(point, polygons) {
  let nearest = Infinity;
  let inside = false;
  for (const [outer, ...holes] of polygons) {
    if (insideRing(point, outer) && !holes.some(hole => insideRing(point, hole))) inside = true;
    for (const ring of [outer, ...holes]) {
      for (let i = 1; i < ring.length; i++) {
        nearest = Math.min(nearest, pointSegmentDistance(point, ring[i - 1], ring[i]));
      }
    }
  }
  return {inside: nearest < 0.01 || inside, distance: nearest};
}

function orientation(a, b, c) {
  const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  return Math.abs(cross) < 1e-16 ? 0 : Math.sign(cross);
}

function intersects(a, b, c, d) {
  const between = (p, q, r) => r.every((v, i) => v >= Math.min(p[i], q[i]) && v <= Math.max(p[i], q[i]));
  const ac = orientation(a, b, c);
  const ad = orientation(a, b, d);
  const ca = orientation(c, d, a);
  const cb = orientation(c, d, b);
  return (ac * ad < 0 && ca * cb < 0)
    || (ac === 0 && between(a, b, c)) || (ad === 0 && between(a, b, d))
    || (ca === 0 && between(c, d, a)) || (cb === 0 && between(c, d, b));
}

function ringsIntersect(a, b) {
  return a.slice(1).some((p, i) => b.slice(1).some((q, j) => intersects(a[i], p, b[j], q)));
}

export function validatePolygon(polygon) {
  if (!Array.isArray(polygon) || !polygon.length) throw Error('A polygon needs an outer boundary.');
  const rings = polygon.map(points => {
    if (!Array.isArray(points) || points.length < 3 || points.length > 2001 || !points.every(validPoint)) {
      throw Error('Each ring needs 3 to 2,000 valid map points.');
    }
    const ring = closeRing(points.map(p => p.slice(0, 2)));
    if (ring.length < 4) throw Error('Use at least three distinct points.');
    for (let i = 0; i < ring.length - 1; i++) {
      if (samePoint(ring[i], ring[i + 1]) || Math.abs(ring[i][0] - ring[i + 1][0]) >= 180) {
        throw Error('Remove duplicate points or antimeridian crossings.');
      }
      const next = (i + 2) % (ring.length - 1);
      if (orientation(ring[i], ring[i + 1], ring[next]) === 0
          && (ring[i][0] - ring[i + 1][0]) * (ring[next][0] - ring[i + 1][0])
           + (ring[i][1] - ring[i + 1][1]) * (ring[next][1] - ring[i + 1][1]) > 0) {
        throw Error('Boundary edges must not double back.');
      }
      for (let j = i + 2; j < ring.length - 1; j++) {
        if (i === 0 && j === ring.length - 2) continue;
        if (intersects(ring[i], ring[i + 1], ring[j], ring[j + 1])) {
          throw Error('Boundary edges must not cross or touch other edges.');
        }
      }
    }
    if (Math.abs(signedArea(ring)) < 0.1) throw Error('The outline encloses too little area.');
    return ring;
  });
  const [outer, ...holes] = rings;
  for (let i = 0; i < holes.length; i++) {
    const hole = holes[i];
    if (!insideRing(hole[0], outer) || ringsIntersect(hole, outer)) throw Error('Holes must lie inside the outline.');
    for (const other of holes.slice(0, i)) {
      if (ringsIntersect(hole, other) || insideRing(hole[0], other) || insideRing(other[0], hole)) {
        throw Error('Polygon holes must be separate.');
      }
    }
  }
  return rings;
}

export function clipBounds(bounds, limit) {
  const box = [Math.max(bounds[0], limit[0]), Math.max(bounds[1], limit[1]),
    Math.min(bounds[2], limit[2]), Math.min(bounds[3], limit[3])];
  return box[0] < box[2] && box[1] < box[3] ? box : null;
}

export function mercatorFraction(bounds, point) {
  const mercY = latitude => Math.asinh(Math.tan(latitude * radians));
  return [(point[0] - bounds[0]) / (bounds[2] - bounds[0]),
    (mercY(bounds[3]) - mercY(point[1])) / (mercY(bounds[3]) - mercY(bounds[1]))];
}
