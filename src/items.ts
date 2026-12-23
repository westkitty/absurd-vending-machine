import * as THREE from "three";

export interface ColliderPart {
  shape: "cuboid" | "ball" | "cylinder";
  /** Half-extents for cuboid [hx, hy, hz]; [radius] for ball; [halfHeight, radius] for cylinder */
  args: number[];
  offset: [number, number, number];
  rotation?: [number, number, number]; // Euler XYZ radians
}

export interface ItemSpec {
  code: string;
  row: number; // 0=A, 1=B, 2=C
  col: number; // 0..3
  name: string;
  shortName: string;
  priceCents: number;
  emoji: string;
  colorHex: string;
  quip: string;
  mass: number;
  restitution: number;
  friction: number;
  linearDamping: number;
  angularDamping: number;
  /** Spawn Y offset above shelf top */
  spawnYOffset: number;
  /** Initial Euler rotation on shelf */
  spawnRotation: [number, number, number];
  /** Compound collider shapes in local item coordinates */
  colliders: ColliderPart[];
  /** Visual Three.js mesh builder */
  buildMesh: () => THREE.Group;
}

function mat(color: number, roughness = 0.45, metalness = 0.1, extra: THREE.MeshStandardMaterialParameters = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
}

export const ITEMS: ItemSpec[] = [
  {
    code: "A1",
    row: 0,
    col: 0,
    name: "Slippery Bar of Soap",
    shortName: "Soap",
    priceCents: 50,
    emoji: "🧼",
    colorHex: "#d8b4fe",
    quip: "Squeaks right out of your grasp!",
    mass: 0.7,
    restitution: 0.32,
    friction: 0.03,
    linearDamping: 0.05,
    angularDamping: 0.15,
    spawnYOffset: 0.085,
    spawnRotation: [0, 0.05, 0],
    colliders: [
      { shape: "cuboid", args: [0.095, 0.048, 0.068], offset: [0, 0, 0] }
    ],
    buildMesh() {
      const g = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.19, 0.095, 0.135),
        mat(0xd8b4fe, 0.15, 0.05, { emissive: 0x3b0764, emissiveIntensity: 0.08 })
      );
      body.castShadow = true;
      g.add(body);
      // Embossed oval stamp
      const stamp = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.055, 0.015, 16),
        mat(0xf3e8ff, 0.2, 0.05)
      );
      stamp.position.set(0, 0.046, 0);
      stamp.scale.set(1.2, 1, 0.75);
      g.add(stamp);
      // Tiny bubbles
      for (const [bx, by, bz, r] of [[0.07, 0.055, 0.04, 0.018], [-0.06, 0.052, -0.03, 0.013], [0.04, 0.058, -0.04, 0.011]]) {
        const bub = new THREE.Mesh(
          new THREE.SphereGeometry(r, 10, 10),
          new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, transmission: 0.7, transparent: true, opacity: 0.75 })
        );
        bub.position.set(bx, by, bz);
        g.add(bub);
      }
      return g;
    }
  },
  {
    code: "A2",
    row: 0,
    col: 1,
    name: "Rubbery Jelly Cube",
    shortName: "Jelly Cube",
    priceCents: 75,
    emoji: "🟩",
    colorHex: "#4ade80",
    quip: "Boings like a caffeinated frog!",
    mass: 0.65,
    restitution: 0.88,
    friction: 0.35,
    linearDamping: 0.04,
    angularDamping: 0.08,
    spawnYOffset: 0.105,
    spawnRotation: [0, 0.18, 0],
    colliders: [
      { shape: "cuboid", args: [0.095, 0.095, 0.095], offset: [0, 0, 0] }
    ],
    buildMesh() {
      const g = new THREE.Group();
      const outer = new THREE.Mesh(
        new THREE.BoxGeometry(0.19, 0.19, 0.19),
        new THREE.MeshPhysicalMaterial({
          color: 0x22c55e,
          emissive: 0x15803d,
          emissiveIntensity: 0.25,
          roughness: 0.12,
          transparent: true,
          opacity: 0.82
        })
      );
      outer.castShadow = true;
      g.add(outer);
      // Floating pineapple chunk inside
      const chunk = new THREE.Mesh(new THREE.OctahedronGeometry(0.045), mat(0xfef08a, 0.3));
      chunk.position.set(0.015, 0.01, -0.01);
      g.add(chunk);
      // Googly eyes
      for (const sx of [-0.04, 0.04]) {
        const eyeW = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 10), mat(0xffffff, 0.2));
        eyeW.position.set(sx, 0.025, 0.095);
        g.add(eyeW);
        const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), mat(0x111111, 0.1));
        pupil.position.set(sx, 0.023, 0.112);
        g.add(pupil);
      }
      return g;
    }
  },
  {
    code: "A3",
    row: 0,
    col: 2,
    name: "Hexagonal Mystery Beans",
    shortName: "Mystery Beans",
    priceCents: 50,
    emoji: "🥫",
    colorHex: "#fb923c",
    quip: "Contains 100% legally ambiguous legumes.",
    mass: 2.2,
    restitution: 0.18,
    friction: 0.12,
    linearDamping: 0.05,
    angularDamping: 0.15,
    spawnYOffset: 0.115,
    spawnRotation: [0, 0, 0],
    colliders: [
      { shape: "cylinder", args: [0.095, 0.075], offset: [0, 0, 0] }
    ],
    buildMesh() {
      const g = new THREE.Group();
      const can = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.076, 0.19, 6), mat(0xea580c, 0.35, 0.25));
      can.castShadow = true;
      g.add(can);
      const topRim = new THREE.Mesh(new THREE.CylinderGeometry(0.079, 0.079, 0.016, 6), mat(0xd4d4d8, 0.25, 0.85));
      topRim.position.y = 0.095;
      g.add(topRim);
      const botRim = topRim.clone();
      botRim.position.y = -0.095;
      g.add(botRim);
      // Cream label band
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.0775, 0.0775, 0.09, 6), mat(0xfef3c7, 0.6));
      g.add(band);
      // Red "?" badge on front
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), mat(0xdc2626, 0.4));
      dot.position.set(0, -0.015, 0.073);
      g.add(dot);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.036, 0.015), mat(0xdc2626, 0.4));
      bar.position.set(0, 0.02, 0.073);
      g.add(bar);
      return g;
    }
  },
  {
    code: "A4",
    row: 0,
    col: 3,
    name: "Rolling Bowling Pin",
    shortName: "Bowling Pin",
    priceCents: 100,
    emoji: "🎳",
    colorHex: "#f8fafc",
    quip: "STRIKE! (Against the vending glass.)",
    mass: 1.6,
    restitution: 0.35,
    friction: 0.14,
    linearDamping: 0.05,
    angularDamping: 0.12,
    spawnYOffset: 0.145,
    spawnRotation: [0, 0, 0],
    colliders: [
      { shape: "cylinder", args: [0.068, 0.066], offset: [0, -0.055, 0] },
      { shape: "cylinder", args: [0.062, 0.034], offset: [0, 0.065, 0] }
    ],
    buildMesh() {
      const g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.048, 0.13, 14), mat(0xf8fafc, 0.25, 0.05));
      base.position.y = -0.055;
      base.castShadow = true;
      g.add(base);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.055, 0.08, 14), mat(0xf8fafc, 0.25, 0.05));
      neck.position.y = 0.04;
      g.add(neck);
      const stripe1 = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.041, 0.016, 14), mat(0xdc2626, 0.35));
      stripe1.position.y = 0.05;
      g.add(stripe1);
      const stripe2 = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.034, 0.014, 14), mat(0xdc2626, 0.35));
      stripe2.position.y = 0.072;
      g.add(stripe2);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 12), mat(0xf8fafc, 0.25, 0.05));
      head.position.y = 0.105;
      g.add(head);
      return g;
    }
  },
  {
    code: "B1",
    row: 1,
    col: 0,
    name: "Miniature Screaming Toaster",
    shortName: "Toaster",
    priceCents: 125,
    emoji: "🍞",
    colorHex: "#94a3b8",
    quip: "AAAAAAAAH! (Toast is lightly browned.)",
    mass: 1.4,
    restitution: 0.22,
    friction: 0.58,
    linearDamping: 0.08,
    angularDamping: 0.2,
    spawnYOffset: 0.105,
    spawnRotation: [0, 0.08, 0],
    colliders: [
      { shape: "cuboid", args: [0.105, 0.082, 0.082], offset: [0, -0.01, 0] },
      { shape: "cuboid", args: [0.068, 0.045, 0.032], offset: [0, 0.085, 0] }
    ],
    buildMesh() {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.16, 0.16), mat(0xcbd5e1, 0.2, 0.85));
      body.position.y = -0.01;
      body.castShadow = true;
      g.add(body);
      // Toast popping out top
      const toast = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.095, 0.032), mat(0xd97706, 0.75));
      toast.position.set(0, 0.085, 0);
      g.add(toast);
      // Lever on right
      const lever = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.025, 0.03), mat(0x1e293b, 0.4));
      lever.position.set(0.115, 0.01, 0);
      g.add(lever);
      // Screaming face on front
      const mouth = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.015, 12), mat(0x0f172a, 0.8));
      mouth.rotation.x = Math.PI / 2;
      mouth.position.set(0, -0.035, 0.081);
      g.add(mouth);
      for (const sx of [-0.048, 0.048]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 10), mat(0xffffff, 0.2));
        eye.position.set(sx, 0.025, 0.082);
        g.add(eye);
        const p = new THREE.Mesh(new THREE.SphereGeometry(0.01, 8, 8), mat(0x0f172a));
        p.position.set(sx, 0.025, 0.098);
        g.add(p);
      }
      return g;
    }
  },
  {
    code: "B2",
    row: 1,
    col: 1,
    name: "Spring-Loaded Top Hat",
    shortName: "Top Hat",
    priceCents: 125,
    emoji: "🎩",
    colorHex: "#334155",
    quip: "Dapper headwear with violent vertical ambition.",
    mass: 0.9,
    restitution: 0.72,
    friction: 0.55,
    linearDamping: 0.06,
    angularDamping: 0.14,
    spawnYOffset: 0.14,
    spawnRotation: [0, 0.2, 0],
    colliders: [
      // Wide brim that can wedge against glass!
      { shape: "cylinder", args: [0.02, 0.176], offset: [0, -0.045, 0] },
      { shape: "cylinder", args: [0.085, 0.092], offset: [0, 0.055, 0] },
      { shape: "cylinder", args: [0.035, 0.045], offset: [0, -0.095, 0] }
    ],
    buildMesh() {
      const g = new THREE.Group();
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.176, 0.176, 0.028, 20), mat(0x1e293b, 0.65));
      brim.position.y = -0.045;
      brim.castShadow = true;
      g.add(brim);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.088, 0.17, 20), mat(0x1e293b, 0.6));
      crown.position.y = 0.055;
      crown.castShadow = true;
      g.add(crown);
      const ribbon = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.091, 0.032, 20), mat(0xdc2626, 0.45));
      ribbon.position.y = -0.015;
      g.add(ribbon);
      // Coiled brass spring underneath
      const spring = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.01, 8, 16), mat(0xfbbf24, 0.25, 0.85));
      spring.rotation.x = Math.PI / 2;
      spring.position.y = -0.085;
      g.add(spring);
      const spring2 = spring.clone();
      spring2.position.y = -0.11;
      g.add(spring2);
      return g;
    }
  },
  {
    code: "B3",
    row: 1,
    col: 2,
    name: "Wobbly Stack of Pancakes",
    shortName: "Pancakes",
    priceCents: 75,
    emoji: "🥞",
    colorHex: "#f59e0b",
    quip: "Extra sticky syrup. Zero structural integrity.",
    mass: 1.25,
    restitution: 0.08,
    friction: 0.88,
    linearDamping: 0.14,
    angularDamping: 0.25,
    spawnYOffset: 0.105,
    spawnRotation: [0, 0, 0],
    colliders: [
      { shape: "cylinder", args: [0.085, 0.138], offset: [0, 0, 0] }
    ],
    buildMesh() {
      const g = new THREE.Group();
      for (let i = 0; i < 4; i++) {
        const cake = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.138, 0.036, 18), mat(0xd97706, 0.72));
        cake.position.set((i % 2 === 0 ? 1 : -1) * 0.008, -0.06 + i * 0.04, 0);
        cake.castShadow = true;
        g.add(cake);
      }
      // Syrup puddle
      const syrup = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.115, 0.014, 14), mat(0x78350f, 0.15, 0.1));
      syrup.position.y = 0.082;
      g.add(syrup);
      // Butter pat
      const butter = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.028, 0.055), mat(0xfef08a, 0.35));
      butter.position.set(0.01, 0.098, 0);
      butter.rotation.y = 0.35;
      g.add(butter);
      return g;
    }
  },
  {
    code: "B4",
    row: 1,
    col: 3,
    name: "Glass Bottle w/ Tiny Ship",
    shortName: "Ship Bottle",
    priceCents: 150,
    emoji: "⛵",
    colorHex: "#38bdf8",
    quip: "Bon voyage down a four-foot drop chute!",
    mass: 1.15,
    restitution: 0.32,
    friction: 0.16,
    linearDamping: 0.06,
    angularDamping: 0.12,
    spawnYOffset: 0.085,
    spawnRotation: [0, 0.1, 0],
    colliders: [
      { shape: "cylinder", args: [0.095, 0.062], offset: [-0.015, 0, 0], rotation: [0, 0, Math.PI / 2] },
      { shape: "cylinder", args: [0.04, 0.028], offset: [0.105, 0, 0], rotation: [0, 0, Math.PI / 2] }
    ],
    buildMesh() {
      const g = new THREE.Group();
      const glassMat = new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        roughness: 0.08,
        transparent: true,
        opacity: 0.45
      });
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.18, 16), glassMat);
      body.rotation.z = Math.PI / 2;
      body.position.x = -0.015;
      g.add(body);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.036, 0.07, 12), glassMat);
      neck.rotation.z = Math.PI / 2;
      neck.position.x = 0.105;
      g.add(neck);
      const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.02, 0.032, 10), mat(0xb45309, 0.85));
      cork.rotation.z = Math.PI / 2;
      cork.position.x = 0.145;
      g.add(cork);
      // Tiny wooden ship inside
      const hull = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.025, 0.04), mat(0x7c2d12, 0.7));
      hull.position.set(-0.02, -0.02, 0);
      g.add(hull);
      const sail = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.055, 0.055), mat(0xfefce8, 0.6));
      sail.position.set(-0.02, 0.02, 0);
      g.add(sail);
      return g;
    }
  },
  {
    code: "C1",
    row: 2,
    col: 0,
    name: "L-Shaped Tiny Ladder",
    shortName: "Tiny Ladder",
    priceCents: 100,
    emoji: "🪜",
    colorHex: "#facc15",
    quip: "Engineered in a lab to snag on spiral coils.",
    mass: 1.05,
    restitution: 0.25,
    friction: 0.78,
    linearDamping: 0.08,
    angularDamping: 0.18,
    spawnYOffset: 0.145,
    spawnRotation: [0, 0.15, 0],
    // Wide awkward L-shape that genuinely snags on coil & glass!
    colliders: [
      { shape: "cuboid", args: [0.068, 0.155, 0.032], offset: [-0.075, 0.035, -0.05] },
      { shape: "cuboid", args: [0.075, 0.035, 0.182], offset: [0.045, -0.095, 0.088] }
    ],
    buildMesh() {
      const g = new THREE.Group();
      const yellow = mat(0xfacc15, 0.4, 0.2);
      // Upright rails
      for (const rx of [-0.125, -0.025]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.31, 0.036), yellow);
        rail.position.set(rx, 0.035, -0.05);
        rail.castShadow = true;
        g.add(rail);
      }
      // Rungs
      for (let i = 0; i < 4; i++) {
        const rung = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.018, 0.026), yellow);
        rung.position.set(-0.075, -0.07 + i * 0.075, -0.05);
        g.add(rung);
      }
      // Horizontal protruding L-foot
      for (const rx of [-0.01, 0.095]) {
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.034, 0.33), yellow);
        foot.position.set(rx, -0.095, 0.075);
        foot.castShadow = true;
        g.add(foot);
      }
      for (let i = 0; i < 3; i++) {
        const fr = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.02, 0.022), yellow);
        fr.position.set(0.042, -0.095, -0.02 + i * 0.095);
        g.add(fr);
      }
      return g;
    }
  },
  {
    code: "C2",
    row: 2,
    col: 1,
    name: "Boomerang Banana",
    shortName: "Boomerang",
    priceCents: 75,
    emoji: "🍌",
    colorHex: "#fde047",
    quip: "Always tries to come back to the shelf.",
    mass: 0.8,
    restitution: 0.58,
    friction: 0.68,
    linearDamping: 0.07,
    angularDamping: 0.16,
    spawnYOffset: 0.11,
    spawnRotation: [0, 0.25, 0],
    // Wide V-shaped compound collider that wedges diagonally!
    colliders: [
      { shape: "cuboid", args: [0.135, 0.038, 0.038], offset: [-0.075, 0, -0.065], rotation: [0, 0.55, 0] },
      { shape: "cuboid", args: [0.135, 0.038, 0.038], offset: [0.075, 0, 0.065], rotation: [0, -0.55, 0] }
    ],
    buildMesh() {
      const g = new THREE.Group();
      const yellow = mat(0xfde047, 0.35, 0.05);
      const tipMat = mat(0x713f12, 0.8);
      const arm1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, 0.20, 6, 12), yellow);
      arm1.rotation.set(0, 0.55, Math.PI / 2);
      arm1.position.set(-0.075, 0, -0.065);
      arm1.castShadow = true;
      g.add(arm1);
      const arm2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, 0.20, 6, 12), yellow);
      arm2.rotation.set(0, -0.55, Math.PI / 2);
      arm2.position.set(0.075, 0, 0.065);
      arm2.castShadow = true;
      g.add(arm2);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.02, 0.04, 8), tipMat);
      stem.position.set(-0.17, 0, -0.13);
      stem.rotation.z = 0.8;
      g.add(stem);
      return g;
    }
  },
  {
    code: "C3",
    row: 2,
    col: 2,
    name: "Overstuffed Accordion",
    shortName: "Accordion",
    priceCents: 150,
    emoji: "🪗",
    colorHex: "#ef4444",
    quip: "Wheezes defiantly while wedged in the chute.",
    mass: 1.75,
    restitution: 0.24,
    friction: 0.84,
    linearDamping: 0.1,
    angularDamping: 0.22,
    spawnYOffset: 0.125,
    spawnRotation: [0, 0.12, 0],
    // Wide chunky bellows that wedge between lip and glass!
    colliders: [
      { shape: "cuboid", args: [0.165, 0.105, 0.145], offset: [0, 0, 0] }
    ],
    buildMesh() {
      const g = new THREE.Group();
      const red = mat(0xdc2626, 0.35, 0.15);
      const leftBox = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.21, 0.26), red);
      leftBox.position.x = -0.125;
      leftBox.castShadow = true;
      g.add(leftBox);
      const rightBox = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.21, 0.26), red);
      rightBox.position.x = 0.125;
      rightBox.castShadow = true;
      g.add(rightBox);
      // Pleated bellows
      for (let i = -2; i <= 2; i++) {
        const pleat = new THREE.Mesh(
          new THREE.BoxGeometry(0.032, 0.185, 0.24),
          mat(i % 2 === 0 ? 0xf8fafc : 0x1e293b, 0.65)
        );
        pleat.position.x = i * 0.034;
        g.add(pleat);
      }
      // Piano keys on right
      for (let k = 0; k < 5; k++) {
        const key = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.03, 0.035), mat(0xffffff, 0.3));
        key.position.set(0.165, -0.07 + k * 0.036, 0.09);
        g.add(key);
      }
      return g;
    }
  },
  {
    code: "C4",
    row: 2,
    col: 3,
    name: "Crooked Brass Trombone",
    shortName: "Trombone",
    priceCents: 150,
    emoji: "🎺",
    colorHex: "#eab308",
    quip: "Wah-wah-waaaah. Requires a solid hip-check.",
    mass: 1.35,
    restitution: 0.3,
    friction: 0.72,
    linearDamping: 0.08,
    angularDamping: 0.18,
    spawnYOffset: 0.115,
    spawnRotation: [0, -0.18, 0],
    // Long awkward slide + flared bell that genuinely hooks the coil/glass!
    colliders: [
      { shape: "cuboid", args: [0.055, 0.055, 0.195], offset: [-0.055, -0.02, 0.045] },
      { shape: "cuboid", args: [0.155, 0.085, 0.092], offset: [0.065, 0.045, -0.085] }
    ],
    buildMesh() {
      const g = new THREE.Group();
      const brass = mat(0xfbbf24, 0.2, 0.9);
      const slide1 = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.38, 10), brass);
      slide1.rotation.x = Math.PI / 2;
      slide1.position.set(-0.06, -0.02, 0.03);
      slide1.castShadow = true;
      g.add(slide1);
      const slide2 = slide1.clone();
      slide2.position.set(-0.02, -0.02, 0.03);
      g.add(slide2);
      const bend = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.015, 8, 12, Math.PI), brass);
      bend.position.set(-0.04, -0.02, 0.22);
      bend.rotation.x = Math.PI / 2;
      g.add(bend);
      // Crooked bell pipe sticking out sideways
      const bellTube = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.22, 10), brass);
      bellTube.rotation.z = Math.PI / 2;
      bellTube.position.set(0.03, 0.045, -0.095);
      g.add(bellTube);
      const bell = new THREE.Mesh(new THREE.ConeGeometry(0.078, 0.11, 16, 1, true), brass);
      bell.rotation.z = -Math.PI / 2;
      bell.position.set(0.14, 0.045, -0.095);
      g.add(bell);
      return g;
    }
  }
];

export const ITEM_BY_CODE = new Map<string, ItemSpec>(ITEMS.map((item) => [item.code, item]));
