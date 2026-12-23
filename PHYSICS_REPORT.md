# ODDMAT-77 — 12-Item Physics Test Report

Generated: 2026-12-23T12:23:01.609Z
Engine: Three.js + Rapier3D WASM (@dimforge/rapier3d-compat) with Continuous Collision Detection (CCD) enabled on all dynamic bodies.
Trials: 8 independent 60Hz Rapier trials per item (96 total vends).

## Summary Invariants

- **Glass Tunneling Escapes:** 0 (PASS — max observed item center Z = 0.4609 vs inner glass plane Z = 0.5000)
- **Console Errors:** 0
- **Uncaught Page Errors:** 0
- **UI & Controls Check:** Coin insert ($1.25), Coin Return ($0.00), Keypad A1 selection, Tilt-Alarm trip (PASS)

## Per-Item Vend, Jam & Shake-Rescue Results

| Slot | Item | Unassisted Vend | Jam Frequency | Shake-Rescue Success | Total Vend Rate | Avg Time to Bin |
|------|------|-----------------|---------------|----------------------|-----------------|-----------------|
| A1 | Slippery Bar of Soap | 7/8 (88%) | 1/8 (13%) | 1/1 (100%) | 100% | 2.74s |
| A2 | Rubbery Jelly Cube | 7/8 (88%) | 1/8 (13%) | 1/1 (100%) | 100% | 3.14s |
| A3 | Hexagonal Mystery Beans | 7/8 (88%) | 1/8 (13%) | 1/1 (100%) | 100% | 2.55s |
| A4 | Rolling Bowling Pin | 8/8 (100%) | 0/8 (0%) | — (no jams) | 100% | 2.54s |
| B1 | Miniature Screaming Toaster | 8/8 (100%) | 0/8 (0%) | — (no jams) | 100% | 2.76s |
| B2 | Spring-Loaded Top Hat | 8/8 (100%) | 0/8 (0%) | — (no jams) | 100% | 2.61s |
| B3 | Wobbly Stack of Pancakes | 7/8 (88%) | 1/8 (13%) | 1/1 (100%) | 100% | 2.99s |
| B4 | Glass Bottle w/ Tiny Ship | 8/8 (100%) | 0/8 (0%) | — (no jams) | 100% | 2.32s |
| C1 | L-Shaped Tiny Ladder | 4/8 (50%) | 4/8 (50%) | 3/4 (75%) | 88% | 4.85s |
| C2 | Boomerang Banana | 7/8 (88%) | 1/8 (13%) | 0/1 (0%) | 88% | 2.48s |
| C3 | Overstuffed Accordion | 4/8 (50%) | 4/8 (50%) | 4/4 (100%) | 100% | 4.86s |
| C4 | Crooked Brass Trombone | 7/8 (88%) | 1/8 (13%) | 1/1 (100%) | 100% | 2.92s |

## Notes on Physical Behavior
- Compact, low-friction items (e.g., **A1 Slippery Bar of Soap**, **A3 Hexagonal Mystery Beans**) glide cleanly off the rotating helical coil through the 0.36m drop chute.
- Wide, high-friction, or compound-hook items (e.g., **C1 L-Shaped Tiny Ladder**, **C3 Overstuffed Accordion**, **C4 Crooked Brass Trombone**) genuinely snag on the rotating coil wire or wedge between the shelf lip and front glass, requiring **Nudge Left**, **Hip-Check**, or **Tilt & Slam** impulses to dislodge.
- All 12 items remained strictly inside the cabinet across all 96 physics trials with zero glass tunneling.
