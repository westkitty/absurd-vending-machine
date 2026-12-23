import * as THREE from "three";
import { ITEMS } from "./items";
import { ActiveItem, CABINET, ShakeType, VendingPhysics } from "./physics";

export interface SceneCallbacks {
  onSwipeShake?: (dx: number, dy: number) => void;
  onCoinSlotClick?: () => void;
}

function makeTextTexture(
  text: string,
  subtext: string,
  bg: string,
  fg: string,
  width = 512,
  height = 128
): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, width - 16, height - 16);

  ctx.fillStyle = fg;
  ctx.font = "900 54px 'Courier New', monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, width / 2, subtext ? height * 0.42 : height * 0.52);

  if (subtext) {
    ctx.font = "700 22px system-ui, sans-serif";
    ctx.globalAlpha = 0.85;
    ctx.fillText(subtext, width / 2, height * 0.78);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeShelfTagTexture(code: string, priceCents: number): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 160;
  c.height = 64;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fef3c7";
  ctx.fillRect(0, 0, 160, 64);
  ctx.fillStyle = "#111827";
  ctx.fillRect(0, 0, 66, 64);
  ctx.fillStyle = "#fde047";
  ctx.font = "900 32px 'Courier New', monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(code, 33, 34);
  ctx.fillStyle = "#111827";
  ctx.font = "800 26px system-ui, sans-serif";
  ctx.fillText("$" + (priceCents / 100).toFixed(2), 114, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class VendingScene {
  public renderer: THREE.WebGLRenderer;
  public scene: THREE.Scene;
  public camera: THREE.PerspectiveCamera;
  public cabinetGroup: THREE.Group;

  private physics: VendingPhysics;
  private callbacks: SceneCallbacks;
  private itemMeshes = new Map<number, THREE.Group>();
  private coilMeshes = new Map<string, THREE.Mesh>();
  private flapMesh!: THREE.Mesh;
  private strobeLight!: THREE.PointLight;
  private strobeDomeMat!: THREE.MeshStandardMaterial;
  private marqueeMat!: THREE.MeshStandardMaterial;
  private coinAnimMesh!: THREE.Mesh;
  private coinAnimT = -1;

  // Spring-damper visual cabinet shake
  private shakePos = new THREE.Vector3();
  private shakeVel = new THREE.Vector3();
  private shakeRot = new THREE.Vector3();
  private shakeRotVel = new THREE.Vector3();

  // Alarm strobe state
  private alarmActive = false;
  private alarmClock = 0;

  // Swipe gesture state
  private pointerDown = false;
  private pointerStart = { x: 0, y: 0, t: 0 };

  constructor(container: HTMLElement, physics: VendingPhysics, callbacks: SceneCallbacks = {}) {
    this.physics = physics;
    this.callbacks = callbacks;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0f172a);
    this.scene.fog = new THREE.Fog(0x0f172a, 9, 18);

    this.camera = new THREE.PerspectiveCamera(40, container.clientWidth / Math.max(1, container.clientHeight), 0.1, 30);
    this.updateCameraForAspect(container.clientWidth, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    container.appendChild(this.renderer.domElement);

    this.cabinetGroup = new THREE.Group();
    this.scene.add(this.cabinetGroup);

    this.setupLighting();
    this.buildEnvironment();
    this.buildCabinetVisuals();
    this.syncMeshesWithPhysics();
    this.bindSwipeEvents(this.renderer.domElement);
  }

  private updateCameraForAspect(w: number, h: number) {
    const aspect = w / Math.max(1, h);
    this.camera.aspect = aspect;
    if (aspect < 0.85) {
      // Portrait phone framing: pull back slightly so full cabinet + strobe + bin are visible
      this.camera.fov = 44;
      this.camera.position.set(0.24, 0.30, 7.35);
      this.camera.lookAt(0.22, 0.18, 0);
    } else {
      // Desktop / tablet framing
      this.camera.fov = 38;
      this.camera.position.set(0.28, 0.30, 6.95);
      this.camera.lookAt(0.24, 0.20, 0);
    }
    this.camera.updateProjectionMatrix();
  }

  public resize(w: number, h: number) {
    this.updateCameraForAspect(w, h);
    this.renderer.setSize(w, h);
  }

  private setupLighting() {
    this.scene.add(new THREE.AmbientLight(0xdbeafe, 0.55));

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.35);
    keyLight.position.set(3.2, 4.5, 5.2);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.55);
    rimLight.position.set(-4, 2.5, -2.5);
    this.scene.add(rimLight);

    // Interior cool-white fluorescent glow lights inside cabinet
    const topFluor = new THREE.PointLight(0xe0f7ff, 2.2, 5.2, 1.4);
    topFluor.position.set(0, 1.62, 0.15);
    this.cabinetGroup.add(topFluor);

    const midFluor = new THREE.PointLight(0xe0f7ff, 1.5, 4.5, 1.5);
    midFluor.position.set(0, 0.35, 0.22);
    this.cabinetGroup.add(midFluor);

    const botFluor = new THREE.PointLight(0xcffafe, 1.2, 4.0, 1.5);
    botFluor.position.set(0, -0.65, 0.22);
    this.cabinetGroup.add(botFluor);

    // Tilt-alarm red strobe light
    this.strobeLight = new THREE.PointLight(0xff1e1e, 0, 8, 1.2);
    this.strobeLight.position.set(0.25, 2.25, 0.65);
    this.cabinetGroup.add(this.strobeLight);
  }

  private buildEnvironment() {
    // Retro tiled arcade floor
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 14),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78, metalness: 0.1 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.85;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Subtle back wall glow
    const wall = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 12),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 })
    );
    wall.position.set(0, 2, -1.6);
    this.scene.add(wall);
  }

  private buildCabinetVisuals() {
    const tealMetal = new THREE.MeshStandardMaterial({ color: 0x157a7c, roughness: 0.34, metalness: 0.42 });
    const darkInterior = new THREE.MeshStandardMaterial({ color: 0x16202e, roughness: 0.7, metalness: 0.15 });
    const chrome = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.18, metalness: 0.88 });
    const creamPanel = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.48, metalness: 0.1 });
    const charcoal = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.35 });

    // Outer shell: back, left, right, top, bottom
    const backShell = new THREE.Mesh(new THREE.BoxGeometry(3.26, 3.85, 0.18), tealMetal);
    backShell.position.set(0.28, 0.12, -0.68);
    backShell.castShadow = true;
    backShell.receiveShadow = true;
    this.cabinetGroup.add(backShell);

    const interiorBack = new THREE.Mesh(new THREE.PlaneGeometry(2.38, 3.44), darkInterior);
    interiorBack.position.set(0, 0.14, -0.57);
    interiorBack.receiveShadow = true;
    this.cabinetGroup.add(interiorBack);

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.85, 1.32), tealMetal);
    leftWall.position.set(-1.26, 0.12, -0.08);
    leftWall.castShadow = true;
    this.cabinetGroup.add(leftWall);

    // Right control bezel column (houses coin slot, coin return, decorative keypad)
    const rightBezel = new THREE.Mesh(new THREE.BoxGeometry(0.72, 3.85, 1.32), tealMetal);
    rightBezel.position.set(1.55, 0.12, -0.08);
    rightBezel.castShadow = true;
    this.cabinetGroup.add(rightBezel);

    const bezelFace = new THREE.Mesh(new THREE.BoxGeometry(0.56, 2.7, 0.04), creamPanel);
    bezelFace.position.set(1.55, 0.18, 0.575);
    this.cabinetGroup.add(bezelFace);

    const topCap = new THREE.Mesh(new THREE.BoxGeometry(3.26, 0.32, 1.36), tealMetal);
    topCap.position.set(0.28, 2.02, -0.08);
    topCap.castShadow = true;
    this.cabinetGroup.add(topCap);

    const bottomBase = new THREE.Mesh(new THREE.BoxGeometry(3.26, 0.28, 1.36), charcoal);
    bottomBase.position.set(0.28, -1.72, -0.08);
    bottomBase.castShadow = true;
    this.cabinetGroup.add(bottomBase);

    // Retro feet
    for (const fx of [-1.15, 1.7]) {
      for (const fz of [-0.55, 0.42]) {
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.12, 12), charcoal);
        foot.position.set(fx, -1.86, fz);
        this.cabinetGroup.add(foot);
      }
    }

    // Backlit ODDMAT-77 Marquee Header
    const marqueeTex = makeTextTexture("ODDMAT-77", "CURIO & NOVELTY DISPENSER", "#111827", "#fbbf24");
    this.marqueeMat = new THREE.MeshStandardMaterial({
      map: marqueeTex,
      emissiveMap: marqueeTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.55,
      roughness: 0.25
    });
    const marquee = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.34, 0.08), this.marqueeMat);
    marquee.position.set(0.28, 2.02, 0.58);
    this.cabinetGroup.add(marquee);

    // Red Tilt-Alarm Strobe Beacon on top of the cabinet
    const beaconBase = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.08, 18), charcoal);
    beaconBase.position.set(0.28, 2.22, 0.18);
    this.cabinetGroup.add(beaconBase);

    this.strobeDomeMat = new THREE.MeshStandardMaterial({
      color: 0xb91c1c,
      emissive: 0xff0000,
      emissiveIntensity: 0.15,
      roughness: 0.15,
      transparent: true,
      opacity: 0.88
    });
    const beaconDome = new THREE.Mesh(new THREE.SphereGeometry(0.125, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.65), this.strobeDomeMat);
    beaconDome.position.set(0.28, 2.24, 0.18);
    this.cabinetGroup.add(beaconDome);

    // Glowing cool-white fluorescent tubes inside cabinet
    const tubeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xe0f7ff,
      emissiveIntensity: 2.2,
      roughness: 0.1
    });
    const topTube = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 2.22, 12), tubeMat);
    topTube.rotation.z = Math.PI / 2;
    topTube.position.set(0, 1.81, 0.36);
    this.cabinetGroup.add(topTube);

    for (const sx of [-1.14, 1.14]) {
      const sideTube = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 2.55, 10), tubeMat);
      sideTube.position.set(sx, 0.38, 0.44);
      this.cabinetGroup.add(sideTube);
    }

    // 3 Shelves, lane dividers, and retro price tags
    const shelfDepth = CABINET.SHELF_FRONT_Z - CABINET.BACK_WALL_Z;
    const shelfCenterZ = (CABINET.SHELF_FRONT_Z + CABINET.BACK_WALL_Z) / 2;
    const shelfMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.5 });

    for (let r = 0; r < CABINET.ROW_Y.length; r++) {
      const sy = CABINET.ROW_Y[r];
      const deck = new THREE.Mesh(new THREE.BoxGeometry(2.36, CABINET.SHELF_THICKNESS, shelfDepth), shelfMat);
      deck.position.set(0, sy - CABINET.SHELF_THICKNESS / 2, shelfCenterZ);
      deck.receiveShadow = true;
      this.cabinetGroup.add(deck);

      // Chrome front trim strip
      const trim = new THREE.Mesh(new THREE.BoxGeometry(2.36, 0.048, 0.018), chrome);
      trim.position.set(0, sy - 0.02, CABINET.SHELF_FRONT_Z + 0.008);
      this.cabinetGroup.add(trim);

      // Vertical slot dividers
      for (const dx of [-0.56, 0, 0.56]) {
        const div = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.24, shelfDepth - 0.04), shelfMat);
        div.position.set(dx, sy + 0.12, shelfCenterZ);
        this.cabinetGroup.add(div);
      }

      // Price/code tags under each slot
      for (let c = 0; c < 4; c++) {
        const spec = ITEMS[r * 4 + c];
        const tagTex = makeShelfTagTexture(spec.code, spec.priceCents);
        const tag = new THREE.Mesh(
          new THREE.PlaneGeometry(0.24, 0.095),
          new THREE.MeshBasicMaterial({ map: tagTex })
        );
        tag.position.set(CABINET.COL_X[c], sy - 0.022, CABINET.SHELF_FRONT_Z + 0.02);
        this.cabinetGroup.add(tag);
      }
    }

    // 12 Helical Wire Coils
    const coilMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.2, metalness: 0.92 });
    const coilPoints: THREE.Vector3[] = [];
    const turns = 3.2;
    const pts = 56;
    for (let i = 0; i <= pts; i++) {
      const u = i / pts;
      const theta = u * turns * Math.PI * 2;
      const z = -0.32 + u * 0.62;
      coilPoints.push(new THREE.Vector3(Math.cos(theta) * CABINET.COIL_RADIUS, Math.sin(theta) * CABINET.COIL_RADIUS, z));
    }
    const coilGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coilPoints), 64, 0.011, 8, false);

    for (const spec of ITEMS) {
      const mesh = new THREE.Mesh(coilGeo, coilMat);
      mesh.position.set(CABINET.COL_X[spec.col], CABINET.ROW_Y[spec.row] + 0.09, -0.18);
      mesh.castShadow = true;
      this.cabinetGroup.add(mesh);
      this.coilMeshes.set(spec.code, mesh);
    }

    // Sloped delivery chute visual
    const chute = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.04, 0.92), charcoal);
    chute.position.set(0, -1.16, -0.22);
    chute.rotation.x = 0.46;
    this.cabinetGroup.add(chute);

    // Hinged delivery flap (synced with Rapier flapBody)
    const flapTex = makeTextTexture("PUSH", "", "#1e293b", "#f8fafc", 256, 96);
    const flapMat = new THREE.MeshStandardMaterial({
      map: flapTex,
      color: 0x94a3b8,
      roughness: 0.25,
      metalness: 0.3,
      transparent: true,
      opacity: 0.85
    });
    this.flapMesh = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.26, 0.036), flapMat);
    this.flapMesh.position.set(0, CABINET.FLAP_Y, CABINET.FLAP_Z);
    this.cabinetGroup.add(this.flapMesh);

    // Delivery bin surround frame
    const binTopBar = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.14, 0.14), chrome);
    binTopBar.position.set(0, -0.94, 0.52);
    this.cabinetGroup.add(binTopBar);

    const binBottomLip = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.14, 0.18), charcoal);
    binBottomLip.position.set(0, -1.56, 0.5);
    this.cabinetGroup.add(binBottomLip);

    // Right bezel 3D Coin Slot + Coin Return Tray
    const coinSlotPlate = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.05), chrome);
    coinSlotPlate.position.set(1.55, 0.98, 0.6);
    this.cabinetGroup.add(coinSlotPlate);

    const coinSlit = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.14, 0.06), charcoal);
    coinSlit.position.set(1.55, 0.98, 0.61);
    this.cabinetGroup.add(coinSlit);

    // Animated brass coin for visual feedback
    this.coinAnimMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.045, 0.012, 16),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.2, metalness: 0.9 })
    );
    this.coinAnimMesh.rotation.z = Math.PI / 2;
    this.coinAnimMesh.visible = false;
    this.cabinetGroup.add(this.coinAnimMesh);

    // Decorative 3D keypad cluster on right bezel
    const padBg = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.04), charcoal);
    padBg.position.set(1.55, 0.34, 0.59);
    this.cabinetGroup.add(padBg);
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 3; c++) {
        const btn = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.03), chrome);
        btn.position.set(1.42 + c * 0.13, 0.52 - r * 0.125, 0.615);
        this.cabinetGroup.add(btn);
      }
    }

    // Coin-return tray pocket at bottom of right bezel
    const returnPocket = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.32, 0.12), charcoal);
    returnPocket.position.set(1.55, -0.58, 0.56);
    this.cabinetGroup.add(returnPocket);
    const returnFlap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.03), chrome);
    returnFlap.position.set(1.55, -0.58, 0.61);
    returnFlap.rotation.x = -0.18;
    this.cabinetGroup.add(returnFlap);

    // Clear Reflective Front Glass Pane (above delivery bin)
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xe0f2fe,
      roughness: 0.06,
      metalness: 0.08,
      transparent: true,
      opacity: 0.18,
      reflectivity: 0.9,
      depthWrite: false
    });
    const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(2.34, 2.74), glassMat);
    glassPane.position.set(0, 0.45, CABINET.GLASS_INNER_Z + 0.02);
    this.cabinetGroup.add(glassPane);

    // Subtle diagonal glass highlight streak
    const sheenMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.07,
      depthWrite: false
    });
    const sheen = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 3.0), sheenMat);
    sheen.position.set(-0.42, 0.5, CABINET.GLASS_INNER_Z + 0.024);
    sheen.rotation.z = -0.35;
    this.cabinetGroup.add(sheen);
  }

  public triggerCoinDrop() {
    this.coinAnimT = 0;
    this.coinAnimMesh.visible = true;
    this.coinAnimMesh.position.set(1.55, 1.02, 0.72);
  }

  public triggerCabinetShake(type: ShakeType, dx = 0) {
    if (type === "nudge_left") {
      this.shakeVel.x -= 2.2;
      this.shakeRotVel.z += 0.55;
    } else if (type === "hip_check") {
      const dir = Math.random() > 0.5 ? 1 : -1;
      this.shakeVel.x += dir * 3.8;
      this.shakeVel.y += 0.9;
      this.shakeRotVel.z -= dir * 0.95;
    } else if (type === "tilt_slam") {
      this.shakeVel.y += 2.6;
      this.shakeRotVel.x -= 1.35;
      this.shakeRotVel.z += (Math.random() - 0.5) * 1.1;
    } else {
      this.shakeVel.x += Math.max(-1, Math.min(1, dx)) * 3.2;
      this.shakeRotVel.z -= Math.max(-1, Math.min(1, dx)) * 0.85;
    }
  }

  public setAlarmActive(active: boolean) {
    this.alarmActive = active;
    if (!active) {
      this.strobeLight.intensity = 0;
      this.strobeDomeMat.emissiveIntensity = 0.15;
    }
  }

  private bindSwipeEvents(canvas: HTMLCanvasElement) {
    canvas.addEventListener("pointerdown", (e) => {
      this.pointerDown = true;
      this.pointerStart = { x: e.clientX, y: e.clientY, t: performance.now() };
    });
    const endSwipe = (e: PointerEvent) => {
      if (!this.pointerDown) return;
      this.pointerDown = false;
      const dx = e.clientX - this.pointerStart.x;
      const dy = e.clientY - this.pointerStart.y;
      const dist = Math.hypot(dx, dy);
      const dt = Math.max(16, performance.now() - this.pointerStart.t);
      if (dist > 45 && dt < 550) {
        this.callbacks.onSwipeShake?.(dx / 120, dy / 120);
      }
    };
    canvas.addEventListener("pointerup", endSwipe);
    canvas.addEventListener("pointercancel", () => {
      this.pointerDown = false;
    });
  }

  public syncMeshesWithPhysics() {
    const aliveIds = new Set<number>();
    for (const item of this.physics.activeItems) {
      if (item.state === "vended") continue;
      aliveIds.add(item.id);
      let mesh = this.itemMeshes.get(item.id);
      if (!mesh) {
        mesh = item.spec.buildMesh();
        this.cabinetGroup.add(mesh);
        this.itemMeshes.set(item.id, mesh);
      }
      const p = item.body.translation();
      const q = item.body.rotation();
      mesh.position.set(p.x, p.y, p.z);
      mesh.quaternion.set(q.x, q.y, q.z, q.w);
    }

    // Remove meshes of vended or reset items
    for (const [id, mesh] of this.itemMeshes.entries()) {
      if (!aliveIds.has(id)) {
        this.cabinetGroup.remove(mesh);
        this.itemMeshes.delete(id);
      }
    }

    // Sync coils
    for (const [code, coil] of this.physics.coils.entries()) {
      const cm = this.coilMeshes.get(code);
      if (cm) cm.rotation.z = -coil.angle;
    }

    // Sync hinged flap
    const fp = this.physics.flapBody.translation();
    const fq = this.physics.flapBody.rotation();
    this.flapMesh.position.set(fp.x, fp.y, fp.z);
    this.flapMesh.quaternion.set(fq.x, fq.y, fq.z, fq.w);
  }

  public updateVisuals(dt: number) {
    // Spring-damper cabinet recoil
    const stiffness = 140;
    const damping = 12;
    this.shakeVel.addScaledVector(this.shakePos, -stiffness * dt);
    this.shakeVel.multiplyScalar(Math.max(0, 1 - damping * dt));
    this.shakePos.addScaledVector(this.shakeVel, dt);

    this.shakeRotVel.addScaledVector(this.shakeRot, -stiffness * dt);
    this.shakeRotVel.multiplyScalar(Math.max(0, 1 - damping * dt));
    this.shakeRot.addScaledVector(this.shakeRotVel, dt);

    this.cabinetGroup.position.copy(this.shakePos);
    this.cabinetGroup.rotation.set(this.shakeRot.x, this.shakeRot.y, this.shakeRot.z);

    // Coin animation
    if (this.coinAnimT >= 0) {
      this.coinAnimT += dt * 4.5;
      if (this.coinAnimT >= 1) {
        this.coinAnimT = -1;
        this.coinAnimMesh.visible = false;
      } else {
        this.coinAnimMesh.position.set(1.55, 1.02 - this.coinAnimT * 0.04, 0.72 - this.coinAnimT * 0.14);
        this.coinAnimMesh.rotation.y += dt * 12;
      }
    }

    // Red strobe light flash when tilt alarm is tripped
    if (this.alarmActive) {
      this.alarmClock += dt * 18;
      const pulse = Math.sin(this.alarmClock) > 0 ? 1 : 0.1;
      this.strobeLight.intensity = pulse * 6.5;
      this.strobeDomeMat.emissiveIntensity = pulse * 3.8;
    }

    this.syncMeshesWithPhysics();
    this.renderer.render(this.scene, this.camera);
  }
}
