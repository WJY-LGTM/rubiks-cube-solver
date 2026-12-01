// Kociemba two-phase solver, written for this entry.
// Phase 1 brings the cube into the subgroup H = <U, D, R2, F2, L2, B2> (corners and edges
// oriented, middle-slice edges in the slice); phase 2 solves inside H. The search is a
// node-counted IDA* that keeps the shortest solution found within its budget, so it beats
// a first-solution search. Deterministic: it counts nodes, never the clock.

import { QUARTER, Cube } from './cube.mjs';

// ---------------------------------------------------------------- small helpers

const binom = (n, k) => {
  if (n < k || k < 0) return 0;
  if (k > n / 2) k = n - k;
  let s = 1;
  for (let i = n, j = 1; i > n - k; i--, j++) { s *= i; s /= j; }
  return s;
};
const fact = (n) => { let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; };
const rotL = (a, l, r) => { const t = a[l]; for (let i = l; i < r; i++) a[i] = a[i + 1]; a[r] = t; };
const rotR = (a, l, r) => { const t = a[r]; for (let i = r; i > l; i--) a[i] = a[i - 1]; a[l] = t; };

/**
 * A permutation coordinate: the positions of the cubies numbered start..end among all
 * cubies of that kind. Value = combinationRank * (count)! + permutationRank, where the
 * combination rank is the combinatorial number system over the positions and the
 * permutation rank is the Lehmer code of the cubies in those positions. `fromEnd`
 * numbers the combination from the far end (used for the middle-slice edges).
 */
function permCoord(isCorner, start, end, fromEnd = false) {
  const count = end - start;                 // number of cubies tracked, minus one
  const maxB = fact(count + 1);              // (count+1)! permutation values
  const maxPos = isCorner ? 7 : 11;          // last cubie position
  const key = isCorner ? 'cp' : 'ep';
  const scratch = new Array(count + 1).fill(0);
  return {
    set(cube, index) {
      for (let i = 0; i <= count; i++) scratch[i] = i + start;
      let b = index % maxB;
      let a = (index / maxB) | 0;
      const perm = cube[key];
      for (let i = 0; i <= maxPos; i++) perm[i] = -1;
      for (let j = 1; j <= count; j++) {
        let k = b % (j + 1);
        b = (b / (j + 1)) | 0;
        while (k-- > 0) rotR(scratch, 0, j);
      }
      let x = count;
      if (fromEnd) {
        for (let j = 0; j <= maxPos; j++) {
          const c = binom(maxPos - j, x + 1);
          if (a >= c) { perm[j] = scratch[count - x]; a -= c; x--; }
        }
      } else {
        for (let j = maxPos; j >= 0; j--) {
          const c = binom(j, x + 1);
          if (a >= c) { perm[j] = scratch[x]; a -= c; x--; }
        }
      }
      return cube;
    },
    get(cube) {
      const perm = cube[key];
      for (let i = 0; i <= count; i++) scratch[i] = -1;
      let a = 0, b = 0, x = 0;
      if (fromEnd) {
        for (let j = maxPos; j >= 0; j--) {
          if (start <= perm[j] && perm[j] <= end) {
            a += binom(maxPos - j, x + 1);
            scratch[count - x] = perm[j];
            x++;
          }
        }
      } else {
        for (let j = 0; j <= maxPos; j++) {
          if (start <= perm[j] && perm[j] <= end) {
            a += binom(j, x + 1);
            scratch[x] = perm[j];
            x++;
          }
        }
      }
      for (let j = count; j >= 0; j--) {
        let k = 0;
        while (scratch[j] !== start + j) { rotL(scratch, 0, j); k++; }
        b = (j + 1) * b + k;
      }
      return a * maxB + b;
    },
  };
}

// Orientation coordinates: twist is the 7 free corner orientations in base 3 (2187),
// flip is the 11 free edge orientations in base 2 (2048); the last one is forced by parity.
const COORD = {
  twist: {
    set(cube, v) {
      let parity = 0;
      for (let i = 6; i >= 0; i--) { const o = v % 3; v = (v / 3) | 0; cube.co[i] = o; parity += o; }
      cube.co[7] = (3 - (parity % 3)) % 3;
      return cube;
    },
    get(cube) { let v = 0; for (let i = 0; i <= 6; i++) v = 3 * v + cube.co[i]; return v; },
  },
  flip: {
    set(cube, v) {
      let parity = 0;
      for (let i = 10; i >= 0; i--) { const o = v % 2; v = (v / 2) | 0; cube.eo[i] = o; parity += o; }
      cube.eo[11] = (2 - (parity % 2)) % 2;
      return cube;
    },
    get(cube) { let v = 0; for (let i = 0; i <= 10; i++) v = 2 * v + cube.eo[i]; return v; },
  },
  URFtoDLF: permCoord(true, 0, 5),
  URtoUL: permCoord(false, 0, 2),
  UBtoDF: permCoord(false, 3, 5),
  URtoDF: permCoord(false, 0, 5),
  FRtoBR: permCoord(false, 8, 11, true),
};

const cornerParity = (cube) => {
  let s = 0;
  for (let i = 7; i >= 1; i--) for (let j = i - 1; j >= 0; j--) if (cube.cp[j] > cube.cp[i]) s++;
  return s % 2;
};

// ---------------------------------------------------------------- table sizes

const N_TWIST = 2187, N_FLIP = 2048, N_FR = 11880, N_SLICE = 495, N_SLICE2 = 24;
const N_URF = 20160, N_URDF = 20160, N_URUL = 1320, N_UBDF = 1320, N_PAR = 2;

// Parity flips on each of the 18 moves (0 = same, 1 = toggles).
const PARITY_MOVE = [
  [1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1],
  [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
];

// Phase-2 moves: U U2 U' R2 F2 D D2 D' L2 B2.
const MOVES2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
const IN2 = new Uint8Array(18);
for (const m of MOVES2) IN2[m] = 1;

// Moves allowed after a move of face `last` (face 6 = none): never the same face twice,
// and of an opposite pair only in the order U D, R L, F B.
const NEXT1 = Array.from({ length: 7 }, (_, last) => {
  const out = [];
  for (let face = 0; face < 6; face++)
    if (last === 6 || (face !== last && face !== last - 3))
      for (let p = 0; p < 3; p++) out.push(face * 3 + p);
  return Int8Array.from(out);
});
const NEXT2 = Array.from({ length: 7 }, (_, last) =>
  Int8Array.from(MOVES2.filter((m) => last === 6 || (((m / 3) | 0) !== last && ((m / 3) | 0) !== last - 3))));

const T = {};

function buildMoveTable(isCorner, coord, size) {
  const table = new Int32Array(size * 18);
  const cube = new Cube();
  const turn = isCorner ? 'cornerTurn' : 'edgeTurn';
  for (let i = 0; i < size; i++) {
    COORD[coord].set(cube, i);
    for (let j = 0; j < 6; j++) {
      for (let k = 0; k < 3; k++) {
        cube[turn](QUARTER[j]);
        table[i * 18 + j * 3 + k] = COORD[coord].get(cube);
      }
      cube[turn](QUARTER[j]);
    }
  }
  return table;
}

function buildPruneTable(size, moves, next) {
  const table = new Uint8Array(size).fill(255);
  table[0] = 0;
  let done = 1;
  for (let depth = 0; done < size; depth++) {
    for (let i = 0; i < size; i++) {
      if (table[i] !== depth) continue;
      for (const m of moves) {
        const j = next(i, m);
        if (table[j] === 255) { table[j] = depth + 1; done++; }
      }
    }
  }
  return table;
}

/** Build every table once. */
export function initTables() {
  if (T.ready) return;
  T.twist = buildMoveTable(true, 'twist', N_TWIST);
  T.flip = buildMoveTable(false, 'flip', N_FLIP);
  T.fr = buildMoveTable(false, 'FRtoBR', N_FR);
  T.urf = buildMoveTable(true, 'URFtoDLF', N_URF);
  T.urdf = buildMoveTable(false, 'URtoDF', N_URDF);
  T.urul = buildMoveTable(false, 'URtoUL', N_URUL);
  T.ubdf = buildMoveTable(false, 'UBtoDF', N_UBDF);
  // Merge URtoUL x UBtoDF into URtoDF (both are 336-valued inside H).
  T.merge = new Int32Array(336 * 336);
  const a = new Cube(), b = new Cube();
  for (let x = 0; x < 336; x++) {
    for (let y = 0; y < 336; y++) {
      COORD.URtoUL.set(a, x);
      COORD.UBtoDF.set(b, y);
      let bad = false;
      for (let i = 0; i < 8; i++) {
        if (a.ep[i] !== -1) {
          if (b.ep[i] !== -1) { bad = true; break; }
          b.ep[i] = a.ep[i];
        }
      }
      T.merge[x * 336 + y] = bad ? -1 : COORD.URtoDF.get(b);
    }
  }
  const all = Array.from({ length: 18 }, (_, m) => m);
  T.sliceTwist = buildPruneTable(N_SLICE * N_TWIST, all, (i, m) => {
    const slice = i % N_SLICE, twist = (i / N_SLICE) | 0;
    return T.twist[twist * 18 + m] * N_SLICE + ((T.fr[slice * 24 * 18 + m] / 24) | 0);
  });
  T.sliceFlip = buildPruneTable(N_SLICE * N_FLIP, all, (i, m) => {
    const slice = i % N_SLICE, flip = (i / N_SLICE) | 0;
    return T.flip[flip * 18 + m] * N_SLICE + ((T.fr[slice * 24 * 18 + m] / 24) | 0);
  });
  T.sliceUrfPar = buildPruneTable(N_SLICE2 * N_URF * N_PAR, MOVES2, (i, m) => {
    const par = i % 2, slice = ((i / 2) | 0) % N_SLICE2, c = (i / 2 / N_SLICE2) | 0;
    return (T.urf[c * 18 + m] * N_SLICE2 + T.fr[slice * 18 + m]) * 2 + PARITY_MOVE[par][m];
  });
  T.sliceUrdfPar = buildPruneTable(N_SLICE2 * N_URDF * N_PAR, MOVES2, (i, m) => {
    const par = i % 2, slice = ((i / 2) | 0) % N_SLICE2, c = (i / 2 / N_SLICE2) | 0;
    return (T.urdf[c * 18 + m] * N_SLICE2 + T.fr[slice * 18 + m]) * 2 + PARITY_MOVE[par][m];
  });
  T.ready = true;
}

// ---------------------------------------------------------------- search

/**
 * The shortest solution of `cube` found within `nodes` search nodes and `maxLength`
 * moves. {moves, nodes}. moves is null when nothing fits maxLength.
 * The search is a two-phase IDA*: phase 1 by increasing depth into H, and for each
 * phase-1 solution phase 2 inside the moves left. Once a solution of length L is found
 * only strictly shorter ones are accepted, until the node budget is spent.
 */
export function solve(cube, { maxLength = 22, nodes = Infinity, targetLength = 0 } = {}) {
  initTables();
  const flip0 = COORD.flip.get(cube);
  const twist0 = COORD.twist.get(cube);
  const fr0 = COORD.FRtoBR.get(cube);
  const slice0 = (fr0 / 24) | 0;
  const par0 = cornerParity(cube);
  const urf0 = COORD.URFtoDLF.get(cube);
  const urul0 = COORD.URtoUL.get(cube);
  const ubdf0 = COORD.UBtoDF.get(cube);

  const path = new Int8Array(64);
  let best = null;
  let bestLen = maxLength + 1;
  let spent = 0;
  let stop = false;

  const dist1 = (flip, twist, slice) =>
    Math.max(T.sliceFlip[N_SLICE * flip + slice], T.sliceTwist[N_SLICE * twist + slice]);
  const dist2 = (urdf, urf, fr, par) =>
    Math.max(
      T.sliceUrdfPar[(N_SLICE2 * urdf + fr) * 2 + par],
      T.sliceUrfPar[(N_SLICE2 * urf + fr) * 2 + par],
    );

  function phase2(depth, togo, urdf, urf, fr, par, last) {
    if (++spent > nodes) { stop = true; return false; }
    if (togo === 0) return dist2(urdf, urf, fr, par) === 0;
    if (dist2(urdf, urf, fr, par) > togo) return false;
    const next = NEXT2[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      if (phase2(depth + 1, togo - 1,
        T.urdf[urdf * 18 + m], T.urf[urf * 18 + m], T.fr[fr * 18 + m],
        PARITY_MOVE[par][m], (m / 3) | 0)) return true;
      if (stop) return false;
    }
    return false;
  }

  function startPhase2(d1) {
    let urf = urf0, fr = fr0, par = par0, urul = urul0, ubdf = ubdf0;
    for (let i = 0; i < d1; i++) {
      const m = path[i];
      urf = T.urf[urf * 18 + m];
      fr = T.fr[fr * 18 + m];
      par = PARITY_MOVE[par][m];
      urul = T.urul[urul * 18 + m];
      ubdf = T.ubdf[ubdf * 18 + m];
    }
    const urdf = T.merge[urul * 336 + ubdf];
    const last = d1 === 0 ? 6 : (path[d1 - 1] / 3) | 0;
    const d2min = dist2(urdf, urf, fr, par);
    for (let d2 = d2min; d1 + d2 < bestLen; d2++) {
      if (phase2(d1, d2, urdf, urf, fr, par, last)) {
        best = Array.from(path.subarray(0, d1 + d2));
        bestLen = d1 + d2;
        if (bestLen <= targetLength) stop = true;
        return;
      }
      if (stop) return;
    }
  }

  function phase1(depth, togo, flip, twist, slice, last) {
    if (++spent > nodes) { stop = true; return; }
    if (togo === 0) {
      if (dist1(flip, twist, slice) === 0 && (depth === 0 || !IN2[path[depth - 1]])) startPhase2(depth);
      return;
    }
    if (dist1(flip, twist, slice) > togo) return;
    const next = NEXT1[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      path[depth] = m;
      phase1(depth + 1, togo - 1,
        T.flip[flip * 18 + m], T.twist[twist * 18 + m],
        (T.fr[slice * 24 * 18 + m] / 24) | 0, (m / 3) | 0);
      if (stop) return;
    }
  }

  for (let d1 = 0; d1 < bestLen && !stop; d1++) phase1(0, d1, flip0, twist0, slice0, 6);
  return { moves: best, nodes: Math.min(spent, nodes) };
}
