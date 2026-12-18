// obstacleMap.js: a quick "is this spot inside a box?" lookup for the arrow router.
//
// Ported from AntV X6's manhattan router (src/registry/router/manhattan/obstacle-map.ts),
// MIT License, Copyright (c) 2021-2025 Alipay.inc. The page is cut into 100px buckets and
// each box is listed in the buckets it covers, so a question about one point or one line
// only looks at the few boxes near it instead of every box on the page.
//
// Boxes are { x1, y1, x2, y2 } (already grown by the clearance kept around them).

const BUCKET = 100;

export class ObstacleMap {
  constructor(boxes, bucket = BUCKET) {
    this.bucket = bucket;
    this.map = new Map();
    this.wide = [];   // boxes too big to bucket (the lane-name strip wall)
    for (const b of boxes) {
      const bx1 = Math.floor(b.x1 / bucket), bx2 = Math.floor(b.x2 / bucket);
      const by1 = Math.floor(b.y1 / bucket), by2 = Math.floor(b.y2 / bucket);
      if ((bx2 - bx1 + 1) * (by2 - by1 + 1) > 400) { this.wide.push(b); continue; }
      for (let x = bx1; x <= bx2; x++) {
        for (let y = by1; y <= by2; y++) {
          const k = x * 100003 + y;
          let list = this.map.get(k);
          if (!list) { list = []; this.map.set(k, list); }
          list.push(b);
        }
      }
    }
  }

  /** Boxes that could touch the rectangle lo..hi (bucket neighbours only). */
  near(x1, y1, x2, y2) {
    const s = this.bucket;
    const out = new Set(this.wide);
    for (let x = Math.floor(Math.min(x1, x2) / s); x <= Math.floor(Math.max(x1, x2) / s); x++) {
      for (let y = Math.floor(Math.min(y1, y2) / s); y <= Math.floor(Math.max(y1, y2) / s); y++) {
        const list = this.map.get(x * 100003 + y);
        if (list) for (const b of list) out.add(b);
      }
    }
    return out;
  }

  /** The point is free (not strictly inside any box). */
  isAccessible(x, y) {
    for (const b of this.near(x, y, x, y)) {
      if (x > b.x1 && x < b.x2 && y > b.y1 && y < b.y2) return false;
    }
    return true;
  }

  /** A straight across or up/down line goes through a box. */
  segBlocked(x1, y1, x2, y2) {
    for (const b of this.near(x1, y1, x2, y2)) {
      if (y1 === y2) {
        if (y1 <= b.y1 || y1 >= b.y2) continue;
        if (Math.max(x1, x2) > b.x1 && Math.min(x1, x2) < b.x2) return true;
      } else {
        if (x1 <= b.x1 || x1 >= b.x2) continue;
        if (Math.max(y1, y2) > b.y1 && Math.min(y1, y2) < b.y2) return true;
      }
    }
    return false;
  }
}
