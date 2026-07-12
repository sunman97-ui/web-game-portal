# Asset Licenses — Striker

This file lists every third-party asset used in the Striker game build, its source, and its license terms. Updates as assets are added.

## Acquired assets (2026-07-08)

| File(s) | Asset | Source | License | Notes |
|---|---|---|---|---|
| `player.glb` | Player character model with animation clips | Model: [Ultimate Animated Character Pack](https://quaternius.com/packs/ultimatedanimatedcharacter) (CC0). Clips — three provenance groups: **Idle, RunKick**: Mixamo (Adobe), retargeted in Blender onto the Quaternius rig, in-place (root travel flattened) (Mixamo terms: royalty-free embedded game use; NOT CC0; no standalone redistribution). **Celebrate**: derived from the Quaternius CC0 pack. **DiveL, DiveR**: original work (J-authored in Blender; blocking drafted programmatically in-project). Unused riders (not wired, ship in the GLB until the final-export purge): **RunUp, Jump, Roll** — Quaternius CC0-derived. | CC0 (model, pack-derived clips) + Mixamo terms (Idle, RunKick) + original work (DiveL/DiveR) | Meshopt-compressed. Same model used for keeper via runtime colour override. Provenance corrected 2026-07-12 (M2c); RunKick added, RunUp retired to unused-rider status 2026-07-12 (M2b). |

Animations were created or retargeted in Blender and merged into `player.glb` with named animation tracks. Raw FBX/Blender sources are stored outside the repo (not committed).

## In-house procedural (no asset file, no third-party source)

| Asset | Source | License | Notes |
|---|---|---|---|
| Pitch surface (green, mowing stripes, line markings) | Generated at runtime as a `CanvasTexture` by `render/models.ts` (`buildPitchTexture`) | In-house | Delivered at M3. No texture file was acquired — nothing to license. |
| Stadium geometry (main stand + side stands, seat anchors) | Generated at runtime by `render/stadium.ts` (`buildStadium`) | In-house | Delivered at M3. Merged `BoxGeometry` steps; no external model. |

## License notes

- **CC0:** Public domain dedication. Free for any use, including commercial. No attribution required (though appreciated).
- **Mixamo EULA:** Animations are royalty-free for use in embedded game projects. They may not be redistributed as standalone animation files. The final product must embed them in a non-editable format. See https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html for current terms.
