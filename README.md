# Rubik's Cube solver

A Kociemba two-phase solver that answers ten scrambled 3x3x3 cubes, searching for the
shortest solution it can find within a fixed node budget per cube — and it tries three
different phase-1 axes, because the two-phase decomposition depends on which pair of
faces is the U/D axis, so a different axis can find a shorter solution for the same cube.

## How it works

Each cube is solved with Herbert Kociemba's two-phase algorithm:

- **Phase 1** brings the cube into the subgroup H = <U, D, R2, F2, L2, B2> (corners and
  edges oriented, middle-slice edges in the slice), using an IDA* search over the
  twist / flip / slice coordinates with precomputed pruning tables.
- **Phase 2** solves inside H, using an IDA* search over the corner-permutation,
  edge-permutation and slice coordinates with their pruning tables.

The search is node-counted and deterministic: it counts search nodes, never the clock,
so two runs write the same bytes. After a first solution is found it keeps searching
for strictly shorter ones until the per-cube node budget is spent, which is what beats
a first-solution search (the house baseline takes the first solution of at most 22
moves). A solution of 16 moves or fewer stops the search for that cube early, since
that is at or under par for these scrambles.

**Three axes.** For each cube the solver first tries the U/D axis (40,000,000 nodes).
Unless that is already 16 moves or fewer, it also tries the R/L axis and the F/B axis
(10,000,000 nodes each) by relabeling the cube's faces — a rotation of the face labels
derived from 3D geometry, with the solution moves mapped back through the inverse
relabeling — and keeps the shortest valid solution. Every mapped solution is verified
to solve the original cube before it is written.

## Files

- `main.ts` — driver: reads `MAKEFUN_INPUT_DIR` (default `/input`), writes
  `MAKEFUN_OUTPUT_DIR` (default `/output`). Node budgets: 40,000,000 for the U/D axis,
  10,000,000 each for the R/L and F/B axes.
- `cube.mjs` — cubie model (corner/edge permutation and orientation), the 18 moves,
  facelet-string parsing.
- `twophase.mjs` — the two-phase solver: coordinates, move tables, pruning tables,
  and the node-budgeted shortest-solution search.

## Usage

```sh
MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

Each `<id>/cube.txt` (a 54-letter Kociemba facelet string) is answered with
`<id>/solution.txt`, a space-separated move string in the half-turn metric plus a
newline. Output files are mode 0644 and directories 0755.

## Practice-set result

On the kit's practice set (par 14-16), mean solution length 19.0 moves and score
689,073, against the house baseline's 21.8 moves and 565,000 — and against the
single-axis version's 19.4 moves and 666,500. The three axes win on three cubes:
i002 19 moves (F/B axis, was 20), i004 20 moves (R/L axis, was 21), i005 17 moves
(F/B axis, was 19). Total run time about 35-42 s for the set, inside the 60 s wall.

## License

MIT. See LICENSE.
