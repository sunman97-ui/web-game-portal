# Asset Audit — Striker Visual Upgrade (Phase 8a)

**Date:** 2026-07-08
**Status:** M0 checkpoint — ready for J acquisition

## Character models

| Item | Candidate Source | License | Format | Est. Size | Gap |
|---|---|---|---|---|---|
| **Player model** | Quaternius Ultimate Animated Character Pack (male humanoid, e.g. "Man" or "Man in Suit") | CC0 | FBX → retarget → GLB | ~300 KB | Needs retargeting for Mixamo clips in Blender |
| **Keeper model** | Same pack, different mesh (or same with kit colour override) | CC0 | FBX → GLB | ~300 KB | Same base rig; kit colour via material param as today |

## Animation clips

All clips sourced from Mixamo, retargeted onto the Quaternius base rig in Blender, exported as one GLB per character with named animation tracks.

| Item | Mixamo Search Term | License | Format | Est. Size | Gap |
|---|---|---|---|---|---|
| **Idle** | "Idle" (weight shift variant) | Mixamo EULA | FBX → GLB | ~30 KB | Standard |
| **Run-up** | "Forward Jog Dribbling Soccer Ball" or "Jog Forward" | Mixamo EULA | FBX → GLB | ~40 KB | May need "In Place" export |
| **Kick** | "Kick (soccer)" or "Soccer Pass From Idle Pose" | Mixamo EULA | FBX → GLB | ~50 KB | Time must align contact frame with strike moment |
| **Keeper dive L** | "Goalkeeper Dive Left" | Mixamo EULA | FBX → GLB | ~50 KB | **Confirmed exists on Mixamo — no gap** |
| **Keeper dive R** | "Goalkeeper Dive Right" | Mixamo EULA | FBX → GLB | ~50 KB | **Confirmed exists on Mixamo — no gap** |
| **Celebrate** | "Celebrate" or "Celebrating After A Win" | Mixamo EULA | FBX → GLB | ~40 KB | Standard |

**Goalkeeper dive clip resolution:** Mixamo has dedicated `Goalkeeper Dive Left` and `Goalkeeper Dive Right` animations (confirmed by public Mixamo animation lists and the `blurz17/blurz_football` project). No fallback needed.

## Environment

| Item | Candidate Source | License | Format | Est. Size | Gap |
|---|---|---|---|---|---|
| **Stadium bowl + stands** | Custom simple geometry (extruded ring segments + seat rows) OR Quaternius modular building kit | Procedural / CC0 | GLB | ~500 KB | Simple geometry is safest for ≤5 MB budget |
| **Goal net** | Custom mesh (plane with transparency and subdivision) | Procedural | — | ~20 KB | No external asset needed |
| **Pitch texture** | CC0 seamless grass tile (e.g. OpenGameArt) | CC0 | PNG/JPG | ~200 KB | Tiling, mipmapped, 2K max |
| **Sky** | Procedural gradient (Three.js `Color` or simple shader) | — | — | 0 KB | Already done via `scene.background`; can upgrade to cubemap later |
| **Lighting** | One directional shadow-caster + hemisphere | — | — | 0 KB | Already done in `world.ts`; shadow map ≤ 2048² |

## Summary

**Total estimated compressed size:** ~1.7 MB (budget: ≤5 MB).

**Process:** J downloads:
1. Quaternius Ultimate Animated Character Pack from `https://quaternius.com/packs/ultimatedanimatedcharacter` (CC0, free download)
2. Mixamo animations (requires free Adobe account):
   - Upload Quaternius FBX to Mixamo as the base character
   - Download each animation as FBX with skin, 30 fps, "In Place" ON for locomotion clips
   - Specific animations: Idle, Forward Jog Dribbling Soccer Ball, Kick (soccer), Goalkeeper Dive Left, Goalkeeper Dive Right, Celebrate
3. J transfers all FBX files to `src/games/striker/assets/` (raw source, version-controlled) — ⚠️ *not what was done (noted 2026-07-14): this was the plan at audit time; in the event the raw FBX/Blender sources were deliberately kept **out** of the repo (`src/games/striker/assets/LICENSES.md:11`), and only the compressed `player.glb` is committed. Treat step 3 as superseded.*
4. Retarget Mixamo clips onto Quaternius rig in Blender, export as merged GLB (one per character with all named animations)
5. Compress with `gltfpack -i in.glb -o out.glb -cc`
6. Place final GLB files in `src/games/striker/assets/`
