# Asset Licenses — Striker

This file lists every third-party asset used in the Striker game build, its source, and its license terms. Updates as assets are added.

## Acquired assets (2026-07-08)

| File(s) | Asset | Source | License | Notes |
|---|---|---|---|---|
| `player.glb` | Player character model with all animations | Model: [Ultimate Animated Character Pack](https://quaternius.com/packs/ultimatedanimatedcharacter) (CC0). Animations: Mixamo — Idle, Forward Jog Dribbling Soccer Ball, Kick (soccer), Celebrate, Goalkeeper Dive Left, Goalkeeper Dive Right (Mixamo EULA). | Combined: CC0 (mesh) + Mixamo EULA (animation data) | Meshopt-compressed. Same model used for keeper via runtime colour override. |

Animations were retargeted onto the Quaternius base rig in Blender and merged into `player.glb` with named animation tracks. Raw FBX retarget sources are stored outside the repo (not committed).

## Not yet acquired

| Asset | Source | License | Notes |
|---|---|---|---|
| Pitch grass texture | OpenGameArt or similar CC0 source | CC0 | Seamless tiling, 2K max. Needed for M3. |
| Stadium geometry | Custom / procedural | In-house | No external license needed. Needed for M3. |

## License notes

- **CC0:** Public domain dedication. Free for any use, including commercial. No attribution required (though appreciated).
- **Mixamo EULA:** Animations are royalty-free for use in embedded game projects. They may not be redistributed as standalone animation files. The final product must embed them in a non-editable format. See https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html for current terms.
