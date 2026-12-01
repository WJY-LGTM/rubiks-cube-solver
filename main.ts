// Rubik's Cube solver: Kociemba two-phase, searching for the shortest solution it can
// find within a fixed node budget per cube. Reads MAKEFUN_INPUT_DIR (default /input),
// each <id>/cube.txt a 54-letter facelet string; writes MAKEFUN_OUTPUT_DIR (default
// /output) <id>/solution.txt, a space-separated move string plus a newline.
// Deterministic: the search counts nodes, never the clock, so two runs write the same
// bytes. Paths come from the environment, never from the working directory.
import { chmodSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Search nodes per cube. At ~45k nodes/ms on one CPU this is ~11 s for the set of ten
// on this machine, well inside the 60 s wall; the grader's CPU may be slower, so the
// budget is fixed by nodes, not by time, and stays deterministic.
const NODES_PER_CUBE = 40_000_000;
// A solution this short is at or under par for these scrambles (par 14-16); stop early.
const TARGET_LENGTH = 16;

initTables();
for (const id of readdirSync(I).sort()) {
  const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  const { moves } = solve(cube, { maxLength: 22, nodes: NODES_PER_CUBE, targetLength: TARGET_LENGTH });
  const dir = join(O, id);
  mkdirSync(dir, { recursive: true });
  chmodSync(dir, 0o755);
  const file = join(dir, 'solution.txt');
  writeFileSync(file, (moves ?? []).map(moveName).join(' ') + '\n');
  chmodSync(file, 0o644);
}
