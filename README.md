# ODDMAT-77 — The Absurd Vending Machine

An interactive 3D retro vending machine physics toy built with **Three.js**, **Rapier3D WASM** (Continuous Collision Detection), **WebAudio**, and **TypeScript/Vite**.

- **Live Demo:** https://westkitty.github.io/absurd-vending-machine/
- **12-Item Physics Test Report:** [PHYSICS_REPORT.md](./PHYSICS_REPORT.md)

## Features
- **3D Retro Cabinet (ODDMAT-77):** Glowing cool-white fluorescent interior, reflective front glass with thick CCD physics barrier (zero glass tunneling), 3 shelves, 12 rotating helical wire coils, hinged delivery flap, and coin-return tray.
- **12 Original Absurd Procedural 3D Items (A1–C4):**
  - **Row A:** Slippery Bar of Soap (`A1`), Rubbery Jelly Cube (`A2`), Hexagonal Mystery Beans (`A3`), Rolling Bowling Pin (`A4`)
  - **Row B:** Miniature Screaming Toaster (`B1`), Spring-Loaded Top Hat (`B2`), Wobbly Stack of Pancakes (`B3`), Glass Bottle w/ Tiny Ship (`B4`)
  - **Row C:** L-Shaped Tiny Ladder (`C1`), Boomerang Banana (`C2`), Overstuffed Accordion (`C3`), Crooked Brass Trombone (`C4`)
- **Tactile Controls & Tilt-Alarm Rescue:** Insert coins, punch `A1–C4` on the chunky WebAudio keypad, and when an awkward item snags on a coil or wedges against the glass, smack it loose with **Nudge Left**, **Hip-Check**, **Tilt & Slam**, or a **swipe/drag** on the cabinet — without tripping the red-strobe **Tilt Alarm**!
- **Interactive Prize Shelf:** Every vended prize lands on the Prize Shelf tray where you can tap it for a unique silly WebAudio sound and wiggle reaction.

## Local Development
```bash
npm install
npm run dev
```

## Headless Physics Verification
```bash
npm run build
node scripts/verify_and_benchmark.mjs
```
