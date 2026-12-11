# RogueNoid — Minesweeper Research Handoff

Status: 2026-12-11. Research reference, not an integrated Godot release.

## Read first

- [Standalone generator and solver reference](research/generator-reference.js): square/hex topology, seeded layout, no-guess certificate and solution trace, difficulty grading, legacy MAX and reproducible SBM search.
- [Playable research lab](https://rastorkan.github.io/minesweeper-temp/): v0.10, fixed SBM-1 and SBM-2 under «Тестовые пазлы». Normal generation still uses the legacy objective.
- [Laboratory UI and original core](RogueNoid_Minesweeper_Lab_v02.html).
- [Exact probability analysis](probability-engine.js): adapted from David N Hill's JSMinesweeper (MIT); keep attribution/license when reusing.
- [Existing Godot generator v1](https://github.com/Rastorkan/RogueNoid-Godot/blob/f4ba7105d4e57236956895faf2db216dfaedd88d/game/minesweeper/minesweeper_generator.gd) and [start selector](https://github.com/Rastorkan/RogueNoid-Godot/blob/f4ba7105d4e57236956895faf2db216dfaedd88d/game/minesweeper/start_cell_selector.gd). These are the consolidated source paths; do not assume the default Godot main branch contains Exploration.

## Decisions and integration boundaries

- Hex: preferred research direction is SBM-style midgame logic rather than maximum difficulty at the opening. SBM-1 and SBM-2 are fixed, certified examples. Quality is not equivalent to score. The experimental objective rewards meaningful pair/CSP deductions around the middle of the post-island solve and penalizes early CSP; it does not guarantee easy opening or human-rated quality.
- Square Exploration: retain 9×9 and 10 mines, existing seeded placement and start-selection policy. Research supports adding difficulty/structure profiling and rejection sampling rather than replacing placement. The actual filter is not yet implemented in Godot.
- Exploration v1 starts from a selected 1 and certifies a separate zero anchor with direct/subset deductions (including total mine count). Standard Minesweeper laboratory starts from a zero and uses a richer solver. Do not mistake the laboratory's no-guess certificate for a proof of the actual Exploration traversal rules. Physical accessibility, walls, encounters, portals and reveal rules need separate validation.
- Do not overwrite the current runtime generator, change geometry/density or silently adopt legacy MAX as the preferred objective. Keep seed/version compatibility when integrating and benchmark before replacing runtime behaviour.
- Complexity profiles remain experimental; extreme puzzles and further human calibration are deferred.

## Reproduction (Node.js)

No dependencies, credentials, browser, or network required for the standalone reference.

```js
const r = require('./research/generator-reference.js');
for (const [id, seed] of [
  ['SBM-1', 'bounded-mid-a'],
  ['SBM-2', 'bounded-mid-b']
]) {
  const result = r.searchSBM(r.hexTopology(5), seed, 8000);
  const reference = r.referenceBoard(id);
  if (!reference.proof ||
      String(result.best.values) !== String(reference.values)) {
    throw new Error('Reproduction mismatch: ' + id);
  }
  console.log(id, result.best.m, result.best.proof.island, result.accepted);
}
```

Expected deterministic output: SBM-1, 16 mines, 39 initial open cells, 5403 accepted candidates; SBM-2, 19 mines, 20 initial open cells, 5062 accepted candidates. Both reproduced exactly when this reference was extracted. Attempts are fixed; no time limit in this offline reference.

For square research, `squareTopology(9)`, `deduce`, `certify`, and `gradeProof` are reusable. Caution: `makeLayout` in this lab excludes the centre and its neighbors from mines; Godot v1 does not. To reproduce Godot statistics, use the original placement/selection/rejection rules, not `makeLayout` unchanged. `certify` uses `top.center` as the zero proof anchor; its trace is batched, not a unique human solving path.

## Known limitations

No new runtime changes are included in this handoff. The standalone SBM search is a reproducible experimental reference, not a shipping profile; its scoring weights and thresholds are heuristic. Probability analysis lives in the separate probability engine. Existing browser autosave and private telemetry remain in the playable lab; no personal telemetry or access keys are included in this reference.
