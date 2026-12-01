// Rubik's Cube solver v2: Kociemba two-phase, best of three phase-1 axes.
// The two-phase decomposition depends on which pair of faces is the U/D axis, so
// solving the same cube with a different axis (a relabeling of the faces) can find
// a shorter solution. For each cube: solve it with the U/D axis, and unless that is
// already at/below the target length, also solve it with the R/L axis and the F/B
// axis, and keep the shortest valid solution. Deterministic: every search counts
// nodes, never the clock, so two runs write the same bytes. Paths come from the
// environment, never from the working directory.
import { chmodSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Search nodes per cube. Identity axis gets the full budget; the other two axes get
// a smaller one. On the practice set this is ~42 s for ten cubes, inside the 60 s
// wall, and the grader's CPU may be slower, so the budget is fixed by nodes.
const NODES_IDENTITY = 40_000_000;
const NODES_ALT = 10_000_000;
// A solution this short is at or under par for these scrambles (par 14-16); stop early.
const TARGET_LENGTH = 16;

const FACES = 'URFDLB';

// A relabeling is a rotation of the face labels, derived from 3D geometry.
// Rz (90 deg about the F axis): new U = old R, new R = old D, new D = old L,
// new L = old U, F and B stay. Rx (90 deg about the R axis, the other way):
// new U = old F, new F = old D, new D = old B, new B = old U, R and L stay.
// perm: new facelet index -> old facelet index (positions). sigma: old face -> new
// face (letters). map: new face -> old face (to map solution moves back).
const PERM_RZ = [11, 14, 17, 10, 13, 16, 9, 12, 15, 29, 32, 35, 28, 31, 34, 27, 30, 33, 20, 23, 26, 19, 22, 25, 18, 21, 24, 38, 41, 44, 37, 40, 43, 36, 39, 42, 2, 5, 8, 1, 4, 7, 0, 3, 6, 51, 48, 45, 52, 49, 46, 53, 50, 47];
const PERM_RX = [18, 19, 20, 21, 22, 23, 24, 25, 26, 15, 12, 9, 16, 13, 10, 17, 14, 11, 27, 28, 29, 30, 31, 32, 33, 34, 35, 53, 52, 51, 50, 49, 48, 47, 46, 45, 38, 41, 44, 37, 40, 43, 36, 39, 42, 8, 7, 6, 5, 4, 3, 2, 1, 0];
const SIGMA_RZ = [4, 0, 2, 1, 3, 5];
const SIGMA_RX = [5, 1, 0, 2, 4, 3];
const MAP_RZ = [1, 3, 2, 4, 0, 5];
const MAP_RX = [2, 1, 3, 5, 4, 0];

/** Relabel a facelet string: new[i] = sigma-letter of old[perm[i]]. */
function relabel(s: string, perm: number[], sigma: number[]): string {
  const a = new Array<string>(54);
  for (let i = 0; i < 54; i++) a[i] = FACES[sigma[FACES.indexOf(s[perm[i]])]];
  return a.join('');
}

/** Map a move number from the relabeled frame back to the original frame. */
function mapMove(m: number, map: number[]): number {
  return map[(m / 3) | 0] * 3 + (m % 3);
}

type Orientation = { perm: number[] | null; sigma: number[] | null; map: number[] | null; nodes: number };
const ORIENTATIONS: Orientation[] = [
  { perm: null, sigma: null, map: null, nodes: NODES_IDENTITY },
  { perm: PERM_RZ, sigma: SIGMA_RZ, map: MAP_RZ, nodes: NODES_ALT },
  { perm: PERM_RX, sigma: SIGMA_RX, map: MAP_RX, nodes: NODES_ALT },
];

initTables();
for (const id of readdirSync(I).sort()) {
  const facelets = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  const orig = Cube.fromFacelets(facelets);
  if (orig === null) throw new Error(`${id}/cube.txt names no cube`);
  let best: number[] | null = null;
  for (const o of ORIENTATIONS) {
    if (best !== null && best.length <= TARGET_LENGTH) break;
    const targetStr = o.perm ? relabel(facelets, o.perm, o.sigma!) : facelets;
    const target = Cube.fromFacelets(targetStr);
    if (target === null) throw new Error(`${id}: relabeled cube is invalid`);
    const { moves } = solve(target, { maxLength: 22, nodes: o.nodes, targetLength: TARGET_LENGTH });
    if (moves === null) continue;
    const back = o.map ? moves.map((m) => mapMove(m, o.map!)) : moves;
    if (!orig.clone().apply(back).isSolved()) throw new Error(`${id}: solution does not solve the cube`);
    if (best === null || back.length < best.length) best = back;
  }
  const dir = join(O, id);
  mkdirSync(dir, { recursive: true });
  chmodSync(dir, 0o755);
  const file = join(dir, 'solution.txt');
  writeFileSync(file, (best ?? []).map(moveName).join(' ') + '\n');
  chmodSync(file, 0o644);
}
