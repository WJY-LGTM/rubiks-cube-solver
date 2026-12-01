# Rubik's Cube solver

A Kociemba two-phase solver that answers ten scrambled 3x3x3 cubes, searching for the
shortest solution it can find within a fixed node budget per cube.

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

## Files

- `main.ts` — driver: reads `MAKEFUN_INPUT_DIR` (default `/input`), writes
  `MAKEFUN_OUTPUT_DIR` (default `/output`). Per-cube node budget 40,000,000.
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

On the kit's practice set (par 14-16), mean solution length 19.4 moves and score
666,500, against the house baseline's 21.8 moves and 565,000.

## License

MIT. See LICENSE.
