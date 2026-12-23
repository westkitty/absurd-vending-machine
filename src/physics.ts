import RAPIER from "@dimforge/rapier3d-compat";
import * as THREE from "three";
import { ITEMS, ITEM_BY_CODE, ItemSpec } from "./items";

export const CABINET = {
  WALL_INNER_X: 1.18,
  BACK_WALL_Z: -0.58,
  GLASS_INNER_Z: 0.50,
  CEILING_Y: 1.85,
  FLOOR_Y: -1.56,
  SHELF_FRONT_Z: 0.14,
  SHELF_THICKNESS: 0.04,
  ROW_Y: [1.05, 0.30, -0.45] as const,
  COL_X: [-0.84, -0.28, 0.28, 0.84] as const,
  COIL_Z_START: -0.50,
  COIL_Z_END: 0.13,
  COIL_RADIUS: 0.088,
  FLAP_Y: -1.16,
  FLAP_Z: 0.38
};

export type ItemState = "on_shelf" | "vending" | "falling" | "jammed" | "vended";

export interface ActiveItem {
  id: number;
  spec: ItemSpec;
  body: RAPIER.RigidBody;
  state: ItemState;
  vendElapsed: number;
  binElapsed: number;
  flapHit: boolean;
  wasJammed: boolean;
}

export interface CoilState {
  code: string;
  row: number;
  col: number;
  slotX: number;
  shelfY: number;
  wireBody: RAPIER.RigidBody;
  pusherBody: RAPIER.RigidBody;
  angle: number;
  spinning: boolean;
  spinProgress: number; // 0..1
  retracting: boolean;
}

export type ShakeType = "nudge_left" | "hip_check" | "tilt_slam" | "swipe";

export interface PhysicsCallbacks {
  onVendComplete?: (item: ActiveItem) => void;
  onJam?: (item: ActiveItem) => void;
  onFlapHit?: (item: ActiveItem) => void;
}

export class VendingPhysics {
  public world!: RAPIER.World;
  public coils = new Map<string, CoilState>();
  public activeItems: ActiveItem[] = [];
  public flapBody!: RAPIER.RigidBody;
  public tunnelViolations = 0;
  public maxObservedZ = -1;
  private nextItemId = 1;
  private callbacks: PhysicsCallbacks;
  private accumulator = 0;
  private readonly fixedDt = 1 / 60;

  constructor(callbacks: PhysicsCallbacks = {}) {
    this.callbacks = callbacks;
  }

  public async init(): Promise<void> {
    await RAPIER.init();
    this.world = new RAPIER.World({ x: 0, y: -16.5, z: 0 });
    this.world.numSolverIterations = 8;
    this.world.numAdditionalFrictionIterations = 4;

    this.buildCabinetColliders();
    this.buildHingedFlap();
    this.buildCoils();
    this.populateAllSlots();
  }

  private addBoxCollider(
    hx: number,
    hy: number,
    hz: number,
    x: number,
    y: number,
    z: number,
    friction = 0.45,
    restitution = 0.2,
    rotEuler?: [number, number, number]
  ) {
    const desc = RAPIER.ColliderDesc.cuboid(hx, hy, hz)
      .setTranslation(x, y, z)
      .setFriction(friction)
      .setRestitution(restitution);
    if (rotEuler) {
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotEuler));
      desc.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
    }
    this.world.createCollider(desc);
  }

  private buildCabinetColliders() {
    const { WALL_INNER_X, BACK_WALL_Z, GLASS_INNER_Z, CEILING_Y, FLOOR_Y, SHELF_FRONT_Z, SHELF_THICKNESS } = CABINET;
    const wallT = 0.22; // half-extent -> 0.44m thick walls!
    const height = (CEILING_Y - FLOOR_Y) / 2 + 0.3;
    const midY = (CEILING_Y + FLOOR_Y) / 2;
    const depth = (GLASS_INNER_Z - BACK_WALL_Z) / 2 + 0.3;
    const midZ = (GLASS_INNER_Z + BACK_WALL_Z) / 2;

    // Left & right thick walls
    this.addBoxCollider(wallT, height, depth, -(WALL_INNER_X + wallT), midY, midZ, 0.35, 0.25);
    this.addBoxCollider(wallT, height, depth, WALL_INNER_X + wallT, midY, midZ, 0.35, 0.25);

    // Back wall
    this.addBoxCollider(WALL_INNER_X + 0.4, height, wallT, 0, midY, BACK_WALL_Z - wallT, 0.4, 0.2);

    // Thick invisible front glass collider (prevents ANY tunneling!)
    this.addBoxCollider(WALL_INNER_X + 0.4, height, wallT, 0, midY, GLASS_INNER_Z + wallT, 0.25, 0.35);

    // Ceiling & floor
    this.addBoxCollider(WALL_INNER_X + 0.4, wallT, depth, 0, CEILING_Y + wallT, midZ, 0.4, 0.2);
    this.addBoxCollider(WALL_INNER_X + 0.4, wallT, depth, 0, FLOOR_Y - wallT, midZ, 0.5, 0.15);

    // Sloped delivery chute below Row C guiding dropped items forward toward the flap
    this.addBoxCollider(WALL_INNER_X, 0.04, 0.46, 0, -1.16, -0.22, 0.18, 0.15, [0.46, 0, 0]);

    // 3 shelves + slot dividers + tiny front retaining lip
    const shelfDepth = SHELF_FRONT_Z - BACK_WALL_Z;
    const shelfCenterZ = (SHELF_FRONT_Z + BACK_WALL_Z) / 2;

    for (const sy of CABINET.ROW_Y) {
      // Main shelf deck
      this.addBoxCollider(
        WALL_INNER_X,
        SHELF_THICKNESS / 2,
        shelfDepth / 2,
        0,
        sy - SHELF_THICKNESS / 2,
        shelfCenterZ,
        0.38,
        0.12
      );

      // Tiny front retaining lip (keeps items from rolling off before coil spins)
      this.addBoxCollider(WALL_INNER_X, 0.011, 0.012, 0, sy + 0.011, SHELF_FRONT_Z - 0.012, 0.45, 0.1);

      // 3 vertical lane dividers between the 4 slots
      for (const divX of [-0.56, 0.0, 0.56]) {
        this.addBoxCollider(0.014, 0.13, shelfDepth / 2 - 0.02, divX, sy + 0.13, shelfCenterZ, 0.3, 0.15);
      }
    }
  }

  private buildHingedFlap() {
    // Fixed anchor at top of delivery bin opening
    const anchor = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(0, CABINET.FLAP_Y + 0.14, CABINET.FLAP_Z)
    );
    // Dynamic hinged flap hanging downward
    this.flapBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(0, CABINET.FLAP_Y, CABINET.FLAP_Z)
        .setAngularDamping(3.2)
        .setLinearDamping(1.0)
        .setCcdEnabled(true)
    );
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.95, 0.13, 0.018)
        .setDensity(0.5)
        .setFriction(0.2)
        .setRestitution(0.2),
      this.flapBody
    );
    const jointData = RAPIER.JointData.revolute(
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 0.14, z: 0 },
      { x: 1, y: 0, z: 0 }
    );
    this.world.createImpulseJoint(jointData, anchor, this.flapBody, true);
  }

  private buildCoils() {
    for (const spec of ITEMS) {
      const slotX = CABINET.COL_X[spec.col];
      const shelfY = CABINET.ROW_Y[spec.row];
      const wireBody = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(slotX, shelfY + 0.09, -0.18)
      );

      // Attach helical wire segments on the front of the coil so awkward shapes can physically snag!
      const turns = 2.5;
      const segs = 10;
      for (let i = 0; i < segs; i++) {
        const u = i / (segs - 1);
        const theta = u * turns * Math.PI * 2;
        const zLocal = -0.15 + u * 0.44; // reaches right to the shelf lip
        const xLocal = Math.cos(theta) * CABINET.COIL_RADIUS;
        const yLocal = Math.sin(theta) * CABINET.COIL_RADIUS;
        this.world.createCollider(
          RAPIER.ColliderDesc.ball(0.015)
            .setTranslation(xLocal, yLocal, zLocal)
            .setFriction(0.5)
            .setRestitution(0.15),
          wireBody
        );
      }

      // Helical screw pusher plate that sweeps forward behind the item as the coil turns
      const pusherBody = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(slotX, shelfY + 0.095, -0.34)
      );
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(0.13, 0.075, 0.016)
          .setFriction(0.25)
          .setRestitution(0.1),
        pusherBody
      );

      this.coils.set(spec.code, {
        code: spec.code,
        row: spec.row,
        col: spec.col,
        slotX,
        shelfY,
        wireBody,
        pusherBody,
        angle: 0,
        spinning: false,
        spinProgress: 0,
        retracting: false
      });
    }
  }

  public populateAllSlots() {
    for (const spec of ITEMS) {
      this.spawnItemInSlot(spec.code);
    }
  }

  public spawnItemInSlot(code: string): ActiveItem | null {
    const spec = ITEM_BY_CODE.get(code);
    if (!spec) return null;
    const slotX = CABINET.COL_X[spec.col];
    const shelfY = CABINET.ROW_Y[spec.row];
    const spawnZ = -0.10;

    // Slight deterministic-ish micro-jitter for natural physics variety
    const jitterX = (Math.random() - 0.5) * 0.025;
    const jitterRotY = (Math.random() - 0.5) * 0.14;

    const q = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(spec.spawnRotation[0], spec.spawnRotation[1] + jitterRotY, spec.spawnRotation[2])
    );

    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(slotX + jitterX, shelfY + spec.spawnYOffset, spawnZ)
        .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
        .setLinearDamping(spec.linearDamping)
        .setAngularDamping(spec.angularDamping)
        .setCcdEnabled(true)
    );

    const partMass = spec.mass / spec.colliders.length;
    for (const part of spec.colliders) {
      let colDesc: RAPIER.ColliderDesc;
      if (part.shape === "cuboid") {
        colDesc = RAPIER.ColliderDesc.cuboid(part.args[0], part.args[1], part.args[2]);
      } else if (part.shape === "ball") {
        colDesc = RAPIER.ColliderDesc.ball(part.args[0]);
      } else {
        colDesc = RAPIER.ColliderDesc.cylinder(part.args[0], part.args[1]);
      }
      colDesc
        .setTranslation(part.offset[0], part.offset[1], part.offset[2])
        .setMass(partMass)
        .setFriction(spec.friction)
        .setRestitution(spec.restitution);
      if (part.rotation) {
        const pq = new THREE.Quaternion().setFromEuler(new THREE.Euler(...part.rotation));
        colDesc.setRotation({ x: pq.x, y: pq.y, z: pq.z, w: pq.w });
      }
      this.world.createCollider(colDesc, body);
    }

    const active: ActiveItem = {
      id: this.nextItemId++,
      spec,
      body,
      state: "on_shelf",
      vendElapsed: 0,
      binElapsed: 0,
      flapHit: false,
      wasJammed: false
    };
    this.activeItems.push(active);
    return active;
  }

  public getSlotItem(code: string): ActiveItem | undefined {
    return this.activeItems.find((i) => i.spec.code === code && i.state === "on_shelf");
  }

  public startVend(code: string): ActiveItem | null {
    const coil = this.coils.get(code);
    if (!coil || coil.spinning) return null;
    let item = this.getSlotItem(code);
    if (!item) {
      item = this.spawnItemInSlot(code) ?? undefined;
    }
    if (!item) return null;

    coil.spinning = true;
    coil.retracting = false;
    coil.spinProgress = 0;
    item.state = "vending";
    item.vendElapsed = 0;
    item.body.wakeUp();
    return item;
  }

  public applyShake(type: ShakeType, swipeDx = 0, swipeDy = 0): void {
    // Gently swing the flap on big slams too
    if (type === "tilt_slam") {
      this.flapBody.applyTorqueImpulse({ x: -0.06, y: 0, z: 0 }, true);
    }

    for (const item of this.activeItems) {
      if (item.state === "vended") continue;
      item.body.wakeUp();
      const isLoose = item.state === "jammed" || item.state === "falling" || item.state === "vending";
      const scale = isLoose ? 1.0 : 0.08; // items sitting safely back on shelves only rattle slightly

      let ix = 0;
      let iy = 0;
      let iz = 0;
      let tx = 0;
      let ty = 0;
      let tz = 0;

      if (type === "nudge_left") {
        ix = (-3.4 + (Math.random() - 0.5) * 1.2) * scale;
        iy = (2.1 + Math.random() * 0.8) * scale;
        iz = (1.1 + Math.random() * 0.7) * scale;
        tz = (0.35 + Math.random() * 0.25) * scale;
        tx = (0.25 + Math.random() * 0.2) * scale;
      } else if (type === "hip_check") {
        const dir = Math.random() > 0.5 ? 1 : -1;
        ix = dir * (5.2 + Math.random() * 1.6) * scale;
        iy = (3.6 + Math.random() * 1.2) * scale;
        iz = (1.8 + Math.random() * 1.0) * scale;
        tx = (0.55 + Math.random() * 0.4) * scale;
        ty = dir * (0.45 + Math.random() * 0.35) * scale;
        tz = dir * (0.5 + Math.random() * 0.3) * scale;
      } else if (type === "tilt_slam") {
        ix = (Math.random() - 0.5) * 7.5 * scale;
        iy = (5.8 + Math.random() * 1.8) * scale;
        iz = (2.4 + Math.random() * 1.2) * scale;
        tx = (0.9 + Math.random() * 0.5) * scale;
        ty = (Math.random() - 0.5) * 0.9 * scale;
        tz = (Math.random() - 0.5) * 0.9 * scale;
      } else {
        // swipe
        const clampedX = Math.max(-1, Math.min(1, swipeDx));
        const clampedY = Math.max(-1, Math.min(1, swipeDy));
        ix = clampedX * 5.0 * scale;
        iy = (2.4 + Math.abs(clampedY) * 2.5) * scale;
        iz = 1.4 * scale;
        tz = -clampedX * 0.45 * scale;
        tx = 0.35 * scale;
      }

      const m = item.spec.mass;
      item.body.applyImpulse({ x: ix * m, y: iy * m, z: iz * m }, true);
      item.body.applyTorqueImpulse({ x: tx * m, y: ty * m, z: tz * m }, true);

      // If it was jammed, give it a fresh falling window to see if it clears
      if (item.state === "jammed") {
        item.state = "falling";
        item.vendElapsed = 0.6;
      }
    }
  }

  public removeItem(item: ActiveItem) {
    const idx = this.activeItems.indexOf(item);
    if (idx !== -1) this.activeItems.splice(idx, 1);
    if (this.world.bodies.contains(item.body.handle)) {
      this.world.removeRigidBody(item.body);
    }
  }

  public resetSlot(code: string) {
    const coil = this.coils.get(code);
    if (coil) {
      coil.spinning = false;
      coil.retracting = false;
      coil.spinProgress = 0;
      coil.angle = 0;
      coil.wireBody.setNextKinematicRotation({ x: 0, y: 0, z: 0, w: 1 });
      coil.pusherBody.setNextKinematicTranslation({ x: coil.slotX, y: coil.shelfY + 0.095, z: -0.34 });
    }
    const toRemove = this.activeItems.filter((i) => i.spec.code === code);
    for (const item of toRemove) {
      this.removeItem(item);
    }
    this.spawnItemInSlot(code);
  }

  public resetAll() {
    for (const item of [...this.activeItems]) {
      this.removeItem(item);
    }
    for (const coil of this.coils.values()) {
      coil.spinning = false;
      coil.retracting = false;
      coil.spinProgress = 0;
      coil.angle = 0;
      coil.wireBody.setNextKinematicRotation({ x: 0, y: 0, z: 0, w: 1 });
      coil.pusherBody.setNextKinematicTranslation({ x: coil.slotX, y: coil.shelfY + 0.095, z: -0.34 });
    }
    this.populateAllSlots();
  }

  public step(dt: number) {
    this.accumulator = Math.min(this.accumulator + dt, 0.16);
    while (this.accumulator >= this.fixedDt) {
      this.fixedStep(this.fixedDt);
      this.accumulator -= this.fixedDt;
    }
  }

  public fixedStep(dt = this.fixedDt) {
    // 1. Update kinematic coils & screw pushers
    const spinDuration = 1.85;
    for (const coil of this.coils.values()) {
      if (coil.spinning) {
        coil.spinProgress += dt / spinDuration;
        if (coil.spinProgress >= 1) {
          coil.spinProgress = 1;
          coil.spinning = false;
          coil.retracting = true;
        }
        coil.angle = coil.spinProgress * Math.PI * 2;
        const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -coil.angle);
        coil.wireBody.setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w });

        // Pusher sweeps forward from -0.34 to +0.165 (just past shelf lip)
        const pushZ = -0.34 + coil.spinProgress * 0.505;
        coil.pusherBody.setNextKinematicTranslation({
          x: coil.slotX,
          y: coil.shelfY + 0.095,
          z: pushZ
        });
      } else if (coil.retracting) {
        coil.spinProgress = Math.max(0, coil.spinProgress - dt * 2.5);
        const pushZ = -0.34 + coil.spinProgress * 0.505;
        coil.pusherBody.setNextKinematicTranslation({
          x: coil.slotX,
          y: coil.shelfY + 0.095,
          z: pushZ
        });
        if (coil.spinProgress <= 0) {
          coil.retracting = false;
        }
      }
    }

    // 2. Gentle spring on hinged delivery flap to pull it back toward vertical
    const flapRot = this.flapBody.rotation();
    const euler = new THREE.Euler().setFromQuaternion(new THREE.Quaternion(flapRot.x, flapRot.y, flapRot.z, flapRot.w));
    this.flapBody.applyTorqueImpulse({ x: -euler.x * 0.015, y: 0, z: 0 }, true);

    // 3. Step Rapier world
    this.world.timestep = dt;
    this.world.step();

    // 4. Inspect active items: tunnel check, flap check, vend complete, jam detection
    for (const item of [...this.activeItems]) {
      if (item.state === "vended") continue;
      const pos = item.body.translation();
      const vel = item.body.linvel();
      const speed = Math.hypot(vel.x, vel.y, vel.z);

      if (pos.z > this.maxObservedZ) this.maxObservedZ = pos.z;

      // Strict glass/wall tunneling invariant check
      if (
        pos.z > CABINET.GLASS_INNER_Z + 0.06 ||
        Math.abs(pos.x) > CABINET.WALL_INNER_X + 0.06 ||
        pos.y < CABINET.FLOOR_Y - 0.15
      ) {
        this.tunnelViolations++;
      }

      if (item.state === "vending") {
        item.vendElapsed += dt;
        const coil = this.coils.get(item.spec.code);
        if (pos.y < CABINET.ROW_Y[item.spec.row] - 0.16) {
          item.state = "falling";
        } else if (coil && !coil.spinning && item.vendElapsed >= 2.0) {
          item.state = "falling";
        }
      }

      if (item.state === "falling" || item.state === "vending") {
        item.vendElapsed += dt;

        // Flap impact trigger
        if (!item.flapHit && pos.y < -0.95 && pos.z > 0.12) {
          item.flapHit = true;
          this.flapBody.applyTorqueImpulse({ x: -0.045, y: 0, z: 0 }, true);
          this.callbacks.onFlapHit?.(item);
        }

        // Check if item reached delivery bin
        if (pos.y < -1.06) {
          item.binElapsed += dt;
          if (item.binElapsed >= 0.35 || pos.y < -1.34) {
            item.state = "vended";
            this.callbacks.onVendComplete?.(item);
            continue;
          }
        } else if (item.state === "falling") {
          // Jam detection: item has stalled above the delivery bin after coil finished
          if (item.vendElapsed > 2.35 && speed < 0.16 && pos.y > -0.92) {
            item.state = "jammed";
            item.wasJammed = true;
            this.callbacks.onJam?.(item);
          } else if (item.vendElapsed > 4.6 && pos.y > -0.92) {
            item.state = "jammed";
            item.wasJammed = true;
            this.callbacks.onJam?.(item);
          }
        }
      }
    }
  }
}
