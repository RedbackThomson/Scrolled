// Travel-time graph over one map's footholds and ropes. Edge costs are seconds
// for an unbuffed character at 100% speed. Walk, jump, gravity and fall speeds
// are Map.wz/Physics.img values; climb speed and input overheads are estimates
// because the game files don't carry them.

export interface Foothold {
  id: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  prev: number;
  next: number;
  forbidFallDown: boolean;
}

export interface Rope {
  x: number;
  y1: number;
  y2: number;
}

export interface GraphPortal {
  name: string;
  targetMapId: number | null;
  targetPortal: string | null;
  x: number;
  y: number;
}

export interface MapGeometry {
  footholds: Foothold[];
  ropes: Rope[];
  portals: GraphPortal[];
  swim: boolean;
}

export interface Moves {
  walk: number;
  climb: number;
  jumpSpeed: number;
  gravity: number;
  fallCap: number;
  jumpReach: number;
  grab: number;
  dropOverhead: number;
  step: number;
}

// Physics.img gives a jumpSpeed of 555 (a 77 px jump), but maps routinely stack
// platforms 120 px apart with no rope. 125% is the smallest jump that connects
// nearly every land map, so the walk graph uses it.
export const DEFAULT_MOVES: Moves = {
  walk: 125,
  climb: 75,
  jumpSpeed: 555 * 1.25,
  gravity: 2000,
  fallCap: 670,
  jumpReach: 70,
  grab: 0.3,
  dropOverhead: 0.2,
  step: 60,
};

interface Run {
  segs: number[];
  xmin: number;
  xmax: number;
  wallLeft: boolean;
  wallRight: boolean;
}

interface FloorHit {
  y: number;
  run: number;
  forbid: boolean;
}

interface GraphNode {
  /** Floor run index, or `-1 - rope` for a rope node. */
  run: number;
  x: number;
  y: number;
}

export class WalkGraph {
  readonly swim: boolean;
  readonly nodes: GraphNode[] = [];
  readonly runs: Run[] = [];
  private readonly m: Moves;
  private readonly mapId: number;
  private readonly segs = new Map<number, Foothold>();
  private readonly segRun = new Map<number, number>();
  private readonly floor: Foothold[] = [];
  private readonly ropes: { x: number; top: number; bottom: number }[];
  private readonly portals: GraphPortal[];
  private readonly nodeKey = new Map<string, number>();
  private readonly runXs: Set<number>[] = [];
  private readonly edges = new Map<number, Map<number, number>>();
  private adjacency: { to: Int32Array; cost: Float64Array; start: Int32Array } | null = null;

  constructor(geometry: MapGeometry, mapId: number, moves: Moves = DEFAULT_MOVES) {
    this.m = moves;
    this.mapId = mapId;
    this.swim = geometry.swim;
    this.portals = geometry.portals;
    for (const f of geometry.footholds) this.segs.set(f.id, f);
    this.buildRuns();
    this.ropes = geometry.ropes.map((r) => ({
      x: r.x,
      top: Math.min(r.y1, r.y2),
      bottom: Math.max(r.y1, r.y2),
    }));
    this.runs.forEach((run, i) => {
      for (let x = run.xmin; x < run.xmax; x += this.m.step) this.floorNode(i, x);
      this.floorNode(i, run.xmax);
    });
  }

  private get jumpHeight(): number {
    return this.m.jumpSpeed ** 2 / (2 * this.m.gravity);
  }

  private get jumpTime(): number {
    return (2 * this.m.jumpSpeed) / this.m.gravity;
  }

  private fallTime(dy: number): number {
    const d = Math.max(dy, 0);
    const tCap = this.m.fallCap / this.m.gravity;
    const dCap = 0.5 * this.m.gravity * tCap ** 2;
    if (d <= dCap) return Math.sqrt((2 * d) / this.m.gravity);
    return tCap + (d - dCap) / this.m.fallCap;
  }

  // Floor runs are chains of floor segments (x2 > x1) joined end to end; walls
  // and ceilings split them.
  private buildRuns(): void {
    const floor = new Map<number, Foothold>();
    for (const [k, s] of this.segs) if (s.x2 > s.x1) floor.set(k, s);
    const next = new Map<number, number>();
    for (const [k, s] of floor) {
      const n = floor.get(s.next);
      if (n && n.x1 === s.x2 && n.y1 === s.y2) next.set(k, s.next);
    }
    const linked = new Set(next.values());
    const ids = [...floor.keys()].sort((a, b) => a - b);
    const heads = ids.filter((k) => !linked.has(k));
    const seen = new Set<number>();
    for (const h of [...heads, ...ids]) {
      if (seen.has(h)) continue;
      const chain: number[] = [];
      let k: number | undefined = h;
      while (k !== undefined && !seen.has(k)) {
        seen.add(k);
        chain.push(k);
        k = next.get(k);
      }
      const idx = this.runs.length;
      for (const c of chain) this.segRun.set(c, idx);
      const first = floor.get(chain[0]!)!;
      const last = floor.get(chain[chain.length - 1]!)!;
      this.runs.push({
        segs: chain,
        xmin: first.x1,
        xmax: last.x2,
        wallLeft: this.wallUp(first.prev, first.y1),
        wallRight: this.wallUp(last.next, last.y2),
      });
      this.runXs.push(new Set());
    }
    this.floor.push(...floor.values());
  }

  private wallUp(k: number, y: number): boolean {
    const s = this.segs.get(k);
    return !!s && s.x1 === s.x2 && Math.min(s.y1, s.y2) < y - 2;
  }

  private yAt(run: number, x: number): number {
    const r = this.runs[run]!;
    for (const k of r.segs) {
      const s = this.segs.get(k)!;
      if (s.x1 <= x && x <= s.x2) return s.y1 + ((s.y2 - s.y1) * (x - s.x1)) / (s.x2 - s.x1);
    }
    if (x < r.xmin) return this.segs.get(r.segs[0]!)!.y1;
    return this.segs.get(r.segs[r.segs.length - 1]!)!.y2;
  }

  /** Every floor crossing column x, top to bottom. */
  private floorsAt(x: number): FloorHit[] {
    const out: FloorHit[] = [];
    for (const s of this.floor) {
      if (s.x1 <= x && x <= s.x2) {
        out.push({
          y: s.y1 + ((s.y2 - s.y1) * (x - s.x1)) / (s.x2 - s.x1),
          run: this.segRun.get(s.id)!,
          forbid: s.forbidFallDown,
        });
      }
    }
    return out.sort((a, b) => a.y - b.y || a.run - b.run);
  }

  private floorBelow(x: number, y: number, exclude = -1): FloorHit | null {
    for (const f of this.floorsAt(x)) if (f.y > y + 1 && f.run !== exclude) return f;
    return null;
  }

  private floorAbove(x: number, y: number, maxUp: number): FloorHit | null {
    let best: FloorHit | null = null;
    for (const f of this.floorsAt(x)) if (y - maxUp <= f.y && f.y < y - 5) best = f;
    return best;
  }

  private floorNode(run: number, rawX: number): number {
    const r = this.runs[run]!;
    const x = Math.min(Math.max(rawX, r.xmin), r.xmax);
    const key = `${run}:${Math.round(x)}`;
    let id = this.nodeKey.get(key);
    if (id === undefined) {
      id = this.nodes.length;
      this.nodeKey.set(key, id);
      this.nodes.push({ run, x, y: this.yAt(run, x) });
      this.runXs[run]!.add(Math.round(x));
    }
    return id;
  }

  private ropeNode(rope: number, y: number): number {
    const key = `r${rope}:${Math.round(y)}`;
    let id = this.nodeKey.get(key);
    if (id === undefined) {
      id = this.nodes.length;
      this.nodeKey.set(key, id);
      this.nodes.push({ run: -1 - rope, x: this.ropes[rope]!.x, y });
    }
    return id;
  }

  private edge(u: number, v: number, cost: number): void {
    if (u === v) return;
    let out = this.edges.get(u);
    if (!out) {
      out = new Map();
      this.edges.set(u, out);
    }
    const prev = out.get(v);
    if (prev === undefined || prev > cost) out.set(v, cost);
  }

  /** The floor node a portal stands on, or null when no floor is close below it. */
  portalNode(p: { x: number; y: number }): number | null {
    // Touch portals often sit just past the end of a floor, against a wall.
    for (const dx of [0, -30, 30, -60, 60, -100, 100]) {
      const hit = this.floorBelow(p.x + dx, p.y - 30);
      if (hit && hit.y - p.y <= 150) return this.floorNode(hit.run, p.x + dx);
    }
    return null;
  }

  spawnNode(x: number, cy: number, fh: number): number | null {
    let run = this.segRun.get(fh);
    if (run === undefined) {
      const hit = this.floorBelow(x, cy - 10);
      if (!hit) return null;
      run = hit.run;
    }
    return this.floorNode(run, x);
  }

  /** Add every movement edge. Call once, after placing spawn and portal nodes. */
  finish(): void {
    const m = this.m;
    const jh = this.jumpHeight;
    // Portals that lead elsewhere in the same map act as teleports.
    const named = new Map<string, number>();
    for (const p of this.portals) {
      const node = this.portalNode(p);
      if (node !== null && !named.has(p.name)) named.set(p.name, node);
    }
    for (const p of this.portals) {
      const dst = p.targetPortal ? named.get(p.targetPortal) : undefined;
      if (p.targetMapId === this.mapId && dst !== undefined) {
        const src = this.portalNode(p);
        if (src !== null) this.edge(src, dst, 0.5);
      }
    }

    const base = this.nodes.length;
    for (let u = 0; u < base; u++) {
      const { run, x, y } = this.nodes[u]!;
      const here = this.floorsAt(x).find((f) => f.run === run);
      if (!here?.forbid) {
        const hit = this.floorBelow(x, y, run);
        if (hit)
          this.edge(u, this.floorNode(hit.run, x), m.dropOverhead + this.fallTime(hit.y - y));
      }
      // A running jump lands up to half a jump's reach to either side.
      for (const lx of [x, x - m.jumpReach / 2, x + m.jumpReach / 2]) {
        const up = this.floorAbove(lx, y, jh);
        if (up && up.run !== run) this.edge(u, this.floorNode(up.run, lx), this.jumpTime);
      }
    }

    this.runs.forEach((run, i) => {
      const ends: [number, number, boolean][] = [
        [-1, run.xmin, run.wallLeft],
        [1, run.xmax, run.wallRight],
      ];
      for (const [side, xEnd, wall] of ends) {
        const u = this.floorNode(i, xEnd);
        const y = this.nodes[u]!.y;
        if (!wall) {
          const hit = this.floorBelow(xEnd + side * 10, y, i);
          if (hit)
            this.edge(u, this.floorNode(hit.run, xEnd + side * 10), this.fallTime(hit.y - y));
        }
        // Gap and wall jumps onto a nearby run end, up to jump height higher.
        this.runs.forEach((other, j) => {
          if (j === i) return;
          const ox = side === 1 ? other.xmin : other.xmax;
          const dx = (ox - xEnd) * side;
          if (dx < -5 || dx > m.jumpReach) return;
          const v = this.floorNode(j, ox);
          const dy = y - this.nodes[v]!.y;
          if (Math.abs(dx) <= 5 && Math.abs(dy) <= 5) {
            this.edge(u, v, 0.01);
            this.edge(v, u, 0.01);
          } else if ((dy > 0 && dy <= jh) || (dy >= -400 && dy <= 0 && dx > 5)) {
            this.edge(u, v, this.jumpTime + (dy < 0 ? this.fallTime(-dy) : 0));
          }
        });
      }
    });

    const hops: [number, number][] = [];
    this.ropes.forEach((a, ai) => {
      this.ropes.forEach((b, bi) => {
        if (
          ai < bi &&
          Math.abs(a.x - b.x) <= 110 &&
          Math.max(a.top, b.top) < Math.min(a.bottom, b.bottom)
        ) {
          const y = (Math.max(a.top, b.top) + Math.min(a.bottom, b.bottom)) / 2;
          hops.push([this.ropeNode(ai, y), this.ropeNode(bi, y)]);
        }
      });
    });
    const hopNodes = new Set(hops.flat());
    this.ropes.forEach(({ x: rx, top, bottom }, r) => {
      const chain = [...hopNodes].filter((n) => this.nodes[n]!.run === -1 - r);
      const stops = new Map<number, number>();
      for (const f of this.floorsAt(rx)) {
        if (top - 40 <= f.y && f.y <= bottom + jh + 20) stops.set(f.run, f.y);
      }
      for (const [run, fy] of stops) {
        const rn = this.ropeNode(r, Math.min(Math.max(fy, top), bottom));
        const fn = this.floorNode(run, rx);
        chain.push(rn);
        this.edge(fn, rn, m.grab);
        this.edge(rn, fn, 0.1);
      }
      // Jumping sideways off a rope (after climbing a little higher) clears about 110 px.
      this.runs.forEach((run, j) => {
        if (stops.has(j)) return;
        const end = run.xmin > rx ? run.xmin : run.xmax;
        const dx = Math.abs(end - rx);
        const fy = this.yAt(j, end);
        if (dx <= 110 && top <= fy && fy <= bottom + jh) {
          const rn = this.ropeNode(r, Math.min(Math.max(fy - 60, top), bottom));
          const fn = this.floorNode(j, end);
          chain.push(rn);
          this.edge(rn, fn, this.jumpTime);
          if (dx <= m.jumpReach) this.edge(fn, rn, m.grab + this.jumpTime / 2);
        }
      });
      chain.push(this.ropeNode(r, top), this.ropeNode(r, bottom));
      const sorted = [...new Set(chain)].sort((a, b) => this.nodes[a]!.y - this.nodes[b]!.y);
      for (let k = 0; k + 1 < sorted.length; k++) {
        const a = sorted[k]!;
        const b = sorted[k + 1]!;
        const dy = this.nodes[b]!.y - this.nodes[a]!.y;
        this.edge(b, a, dy / m.climb);
        this.edge(a, b, dy / m.climb);
      }
      // Letting go anywhere on the rope drops to the floor below.
      for (const n of sorted) {
        const hit = this.floorBelow(rx, this.nodes[n]!.y);
        if (hit) this.edge(n, this.floorNode(hit.run, rx), this.fallTime(hit.y - this.nodes[n]!.y));
      }
    });
    for (const [a, b] of hops) {
      this.edge(a, b, this.jumpTime);
      this.edge(b, a, this.jumpTime);
    }

    this.runXs.forEach((xs, i) => {
      const pts = [...xs].sort((a, b) => a - b);
      for (let k = 0; k + 1 < pts.length; k++) {
        const u = this.nodeKey.get(`${i}:${pts[k]}`)!;
        const v = this.nodeKey.get(`${i}:${pts[k + 1]}`)!;
        const t = (pts[k + 1]! - pts[k]!) / m.walk;
        this.edge(u, v, t);
        this.edge(v, u, t);
      }
    });
    this.buildAdjacency();
  }

  private buildAdjacency(): void {
    const n = this.nodes.length;
    const start = new Int32Array(n + 1);
    let total = 0;
    for (let u = 0; u < n; u++) {
      start[u] = total;
      total += this.edges.get(u)?.size ?? 0;
    }
    start[n] = total;
    const to = new Int32Array(total);
    const cost = new Float64Array(total);
    for (let u = 0; u < n; u++) {
      let k = start[u]!;
      for (const [v, c] of this.edges.get(u) ?? []) {
        to[k] = v;
        cost[k] = Math.max(c, 1e-4);
        k++;
      }
    }
    this.adjacency = { to, cost, start };
  }

  /** Seconds from `source` to every node; Infinity where unreachable. */
  shortest(source: number): Float64Array {
    const adj = this.adjacency;
    if (!adj) throw new Error('WalkGraph.finish() must run before shortest()');
    const dist = new Float64Array(this.nodes.length).fill(Infinity);
    dist[source] = 0;
    const heap = new MinHeap();
    heap.push(source, 0);
    while (heap.size > 0) {
      const [u, d] = heap.pop();
      if (d > dist[u]!) continue;
      for (let k = adj.start[u]!; k < adj.start[u + 1]!; k++) {
        const v = adj.to[k]!;
        const nd = d + adj.cost[k]!;
        if (nd < dist[v]!) {
          dist[v] = nd;
          heap.push(v, nd);
        }
      }
    }
    return dist;
  }
}

class MinHeap {
  private ids: number[] = [];
  private keys: number[] = [];

  get size(): number {
    return this.ids.length;
  }

  push(id: number, key: number): void {
    this.ids.push(id);
    this.keys.push(key);
    let i = this.ids.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.keys[p]! <= key) break;
      this.swap(i, p);
      i = p;
    }
  }

  pop(): [number, number] {
    const top: [number, number] = [this.ids[0]!, this.keys[0]!];
    const lastId = this.ids.pop()!;
    const lastKey = this.keys.pop()!;
    if (this.ids.length > 0) {
      this.ids[0] = lastId;
      this.keys[0] = lastKey;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let s = i;
        if (l < this.ids.length && this.keys[l]! < this.keys[s]!) s = l;
        if (r < this.ids.length && this.keys[r]! < this.keys[s]!) s = r;
        if (s === i) break;
        this.swap(i, s);
        i = s;
      }
    }
    return top;
  }

  private swap(a: number, b: number): void {
    [this.ids[a], this.ids[b]] = [this.ids[b]!, this.ids[a]!];
    [this.keys[a], this.keys[b]] = [this.keys[b]!, this.keys[a]!];
  }
}
