import "./style.css";
import { SoundEngine } from "./audio";
import { ITEMS, ITEM_BY_CODE, ItemSpec } from "./items";
import { ActiveItem, CABINET, ShakeType, VendingPhysics } from "./physics";
import { VendingScene } from "./scene";

interface CollectedPrize {
  uid: number;
  spec: ItemSpec;
  wasJammed: boolean;
}

interface OddmatDebugAPI {
  ready: boolean;
  getState: () => {
    creditCents: number;
    selectedRow: string;
    selectedCol: string;
    tiltMeter: number;
    alarmActive: boolean;
    prizes: string[];
    tunnelViolations: number;
    maxObservedZ: number;
    items: {
      id: number;
      code: string;
      state: string;
      x: number;
      y: number;
      z: number;
      wasJammed: boolean;
    }[];
    coilsSpinning: string[];
  };
  insertCoins: (cents: number) => void;
  selectAndVend: (code: string) => boolean;
  shake: (type: ShakeType) => void;
  resetSlot: (code: string) => void;
  resetAll: () => void;
  stepFrames: (count: number) => void;
  tapPrize: (index: number) => void;
}

declare global {
  interface Window {
    __ODDMAT__?: OddmatDebugAPI;
  }
}

async function boot() {
  const audio = new SoundEngine();

  // DOM elements
  const threeContainer = document.getElementById("three-container")!;
  const alarmVignette = document.getElementById("alarm-vignette")!;
  const ledScreen = document.getElementById("led-screen")!;
  const ledCredit = document.getElementById("led-credit")!;
  const ledCode = document.getElementById("led-code")!;
  const ledMessage = document.getElementById("led-message")!;
  const slotPreview = document.getElementById("slot-preview")!;
  const tiltPct = document.getElementById("tilt-pct")!;
  const tiltMeter = document.getElementById("tilt-meter")!;
  const tiltMeterFill = document.getElementById("tilt-meter-fill")!;
  const prizeTray = document.getElementById("prize-tray")!;
  const prizeCount = document.getElementById("prize-count")!;
  const toastBanner = document.getElementById("toast-banner")!;

  const btnQuarter = document.getElementById("btn-quarter") as HTMLButtonElement;
  const btnDollar = document.getElementById("btn-dollar") as HTMLButtonElement;
  const btnReturn = document.getElementById("btn-return") as HTMLButtonElement;
  const btnNudge = document.getElementById("btn-nudge") as HTMLButtonElement;
  const btnHip = document.getElementById("btn-hip") as HTMLButtonElement;
  const btnSlam = document.getElementById("btn-slam") as HTMLButtonElement;
  const btnRestock = document.getElementById("btn-restock") as HTMLButtonElement;
  const btnMute = document.getElementById("btn-mute") as HTMLButtonElement;

  let creditCents = 0;
  let selectedRow = "";
  let selectedCol = "";
  let tiltValue = 0; // 0..100
  let alarmActive = false;
  let alarmRemaining = 0;
  let toastTimer: number | null = null;
  let nextPrizeUid = 1;
  const prizes: CollectedPrize[] = [];

  function showToast(msg: string, isDanger = false, durationMs = 2600) {
    toastBanner.textContent = msg;
    toastBanner.classList.toggle("danger", isDanger);
    toastBanner.classList.add("show");
    if (toastTimer !== null) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastBanner.classList.remove("show");
    }, durationMs);
  }

  function setLedMessage(msg: string) {
    ledMessage.textContent = msg;
  }

  function updateUI() {
    ledCredit.textContent = `CR $${(creditCents / 100).toFixed(2)}`;
    const code = selectedRow + selectedCol;
    ledCode.textContent = `SEL ${code || "--"}`;

    const spec = ITEM_BY_CODE.get(code);
    if (spec) {
      slotPreview.textContent = `${spec.emoji} ${spec.name} — $${(spec.priceCents / 100).toFixed(2)}`;
    } else if (selectedRow) {
      slotPreview.textContent = `Row ${selectedRow} selected — now pick 1, 2, 3, or 4`;
    } else {
      slotPreview.textContent = "Tap a letter (A–C) & number (1–4)";
    }

    document.querySelectorAll<HTMLButtonElement>(".key-btn[data-key]").forEach((btn) => {
      const k = btn.dataset.key!;
      btn.classList.toggle("selected", k === selectedRow || k === selectedCol);
    });

    const pct = Math.round(tiltValue);
    tiltPct.textContent = `${pct}%`;
    tiltMeter.setAttribute("aria-valuenow", String(pct));
    tiltMeterFill.style.width = `${pct}%`;

    ledScreen.classList.toggle("alarm", alarmActive);
    alarmVignette.classList.toggle("active", alarmActive);
    btnNudge.disabled = alarmActive;
    btnHip.disabled = alarmActive;
    btnSlam.disabled = alarmActive;
  }

  function renderPrizeShelf() {
    prizeCount.textContent = `(${prizes.length} collected — tap any prize!)`;
    if (prizes.length === 0) {
      prizeTray.innerHTML = '<div class="prize-empty">Insert coins &amp; vend A1–C4 to collect absurd prizes here.</div>';
      return;
    }
    prizeTray.innerHTML = "";
    prizes.forEach((p, idx) => {
      const chip = document.createElement("button");
      chip.className = "prize-chip";
      chip.dataset.prizeIdx = String(idx);
      chip.style.borderColor = p.spec.colorHex;
      chip.innerHTML = `<span class="prize-emoji">${p.spec.emoji}</span><span>${p.spec.shortName}</span>`;
      chip.addEventListener("click", () => triggerPrizeReaction(idx, chip));
      prizeTray.appendChild(chip);
    });
  }

  function triggerPrizeReaction(index: number, chipEl?: HTMLElement) {
    const p = prizes[index];
    if (!p) return;
    audio.prizeReaction(p.spec.code);
    showToast(`${p.spec.emoji} ${p.spec.name}: "${p.spec.quip}"`, false, 2800);
    const el = chipEl ?? prizeTray.querySelector<HTMLElement>(`[data-prize-idx="${index}"]`);
    if (el) {
      el.classList.remove("wiggle");
      void el.offsetWidth;
      el.classList.add("wiggle");
    }
  }

  const physics = new VendingPhysics({
    onFlapHit: () => {
      audio.flapClunk();
    },
    onVendComplete: (item: ActiveItem) => {
      audio.vendSuccess();
      prizes.push({ uid: nextPrizeUid++, spec: item.spec, wasJammed: item.wasJammed });
      renderPrizeShelf();
      const rescued = item.wasJammed ? "RESCUED! " : "VENDED! ";
      setLedMessage(`${rescued}${item.spec.shortName.toUpperCase()}`);
      showToast(`${item.spec.emoji} ${rescued}${item.spec.name} landed on the Prize Shelf!`, false, 2800);
      // Automatically restock the empty coil after a brief pause so you can vend again anytime
      const code = item.spec.code;
      physics.removeItem(item);
      window.setTimeout(() => {
        if (!physics.getSlotItem(code)) {
          physics.spawnItemInSlot(code);
        }
      }, 900);
    },
    onJam: (item: ActiveItem) => {
      audio.jamWarning();
      setLedMessage(`JAMMED! ${item.spec.code} — SHAKE IT!`);
      showToast(`⚠️ ${item.spec.emoji} ${item.spec.name} jammed! Try Nudge, Hip-Check, or Tilt & Slam!`, true, 3200);
    }
  });

  await physics.init();

  const scene = new VendingScene(threeContainer, physics, {
    onSwipeShake: (dx, dy) => {
      doShake("swipe", dx, dy);
    }
  });

  function insertCoins(cents: number) {
    creditCents += cents;
    audio.coin();
    scene.triggerCoinDrop();
    setLedMessage(`ADDED $${(cents / 100).toFixed(2)} • PICK A1-C4`);
    updateUI();
  }

  function returnCoins() {
    if (creditCents <= 0) {
      setLedMessage("NO COINS TO RETURN");
      return;
    }
    const amt = creditCents;
    creditCents = 0;
    audio.coinReturn();
    setLedMessage(`RETURNED $${(amt / 100).toFixed(2)}`);
    showToast(`🪙 Clink! Returned $${(amt / 100).toFixed(2)} to coin tray.`, false, 2000);
    updateUI();
  }

  function attemptVend(code?: string): boolean {
    const target = code ?? (selectedRow + selectedCol);
    const spec = ITEM_BY_CODE.get(target);
    if (!spec) {
      setLedMessage("PICK A1 THROUGH C4");
      return false;
    }
    if (creditCents < spec.priceCents) {
      const need = (spec.priceCents - creditCents) / 100;
      setLedMessage(`NEED $${need.toFixed(2)} MORE`);
      showToast(`Insert $${need.toFixed(2)} more for ${spec.name}!`, false, 2000);
      return false;
    }
    const coil = physics.coils.get(target);
    if (coil?.spinning) {
      setLedMessage(`COIL ${target} BUSY...`);
      return false;
    }
    creditCents -= spec.priceCents;
    const item = physics.startVend(target);
    if (!item) return false;
    audio.motor();
    setLedMessage(`VENDING ${target}: ${spec.shortName.toUpperCase()}`);
    updateUI();
    return true;
  }

  function tripTiltAlarm() {
    alarmActive = true;
    alarmRemaining = 3.5;
    tiltValue = 100;
    scene.setAlarmActive(true);
    audio.tiltAlarm();
    setLedMessage("🚨 TILT ALARM! HANDS OFF!");
    showToast("🚨 SECURITY TILT ALARM! Step away from the ODDMAT-77!", true, 3400);
    updateUI();
  }

  function doShake(type: ShakeType, swipeDx = 0, swipeDy = 0) {
    if (alarmActive) return;

    let tiltDelta = 18;
    if (type === "nudge_left") {
      tiltDelta = 18;
      audio.nudge();
      setLedMessage("NUDGED LEFT!");
    } else if (type === "hip_check") {
      tiltDelta = 34;
      audio.hipCheck();
      setLedMessage("HIP-CHECKED CABINET!");
    } else if (type === "tilt_slam") {
      tiltDelta = 52;
      audio.tiltSlam();
      setLedMessage("TILT & SLAM!!!");
    } else {
      tiltDelta = 26;
      audio.hipCheck();
      setLedMessage("SWIPE SMACK!");
    }

    // Apply real physics impulse + visual cabinet shake even if this hit trips the alarm!
    physics.applyShake(type, swipeDx, swipeDy);
    scene.triggerCabinetShake(type, swipeDx);

    tiltValue = Math.min(100, tiltValue + tiltDelta);
    if (tiltValue >= 100) {
      tripTiltAlarm();
    } else {
      updateUI();
    }
  }

  // Bind UI controls
  btnQuarter.addEventListener("click", () => insertCoins(25));
  btnDollar.addEventListener("click", () => insertCoins(100));
  btnReturn.addEventListener("click", () => returnCoins());

  document.querySelectorAll<HTMLButtonElement>(".key-btn[data-key]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const k = btn.dataset.key!;
      audio.keypad(k);
      if (k === "A" || k === "B" || k === "C") {
        selectedRow = k;
        updateUI();
      } else if (k === "1" || k === "2" || k === "3" || k === "4") {
        selectedCol = k;
        updateUI();
      } else if (k === "CLR") {
        selectedRow = "";
        selectedCol = "";
        setLedMessage("SELECTION CLEARED");
        updateUI();
      } else if (k === "VEND") {
        attemptVend();
      }
    });
  });

  btnNudge.addEventListener("click", () => doShake("nudge_left"));
  btnHip.addEventListener("click", () => doShake("hip_check"));
  btnSlam.addEventListener("click", () => doShake("tilt_slam"));

  btnRestock.addEventListener("click", () => {
    physics.resetAll();
    setLedMessage("ALL 12 SLOTS RESTOCKED");
    showToast("↻ All 12 coils restocked!", false, 1800);
  });

  btnMute.addEventListener("click", () => {
    const next = !audio.isMuted();
    audio.setMuted(next);
    btnMute.textContent = next ? "🔇 Muted" : "🔊 Sound";
  });

  // Resize observer
  const ro = new ResizeObserver(() => {
    scene.resize(threeContainer.clientWidth, threeContainer.clientHeight);
  });
  ro.observe(threeContainer);

  // Main animation loop
  let lastT = performance.now();
  function tick(now: number) {
    const dt = Math.min((now - lastT) / 1000, 0.12);
    lastT = now;

    if (alarmActive) {
      alarmRemaining -= dt;
      if (alarmRemaining <= 0) {
        alarmActive = false;
        tiltValue = 35;
        scene.setAlarmActive(false);
        setLedMessage("ALARM RESET • BE GENTLE");
        updateUI();
      }
    } else if (tiltValue > 0) {
      tiltValue = Math.max(0, tiltValue - dt * 11.5);
      const pct = Math.round(tiltValue);
      tiltPct.textContent = `${pct}%`;
      tiltMeter.setAttribute("aria-valuenow", String(pct));
      tiltMeterFill.style.width = `${pct}%`;
    }

    physics.step(dt);
    scene.updateVisuals(dt);
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  // Expose verification & benchmark handle
  window.__ODDMAT__ = {
    ready: true,
    getState() {
      return {
        creditCents,
        selectedRow,
        selectedCol,
        tiltMeter: Math.round(tiltValue),
        alarmActive,
        prizes: prizes.map((p) => p.spec.code),
        tunnelViolations: physics.tunnelViolations,
        maxObservedZ: Number(physics.maxObservedZ.toFixed(4)),
        items: physics.activeItems.map((i) => {
          const p = i.body.translation();
          return {
            id: i.id,
            code: i.spec.code,
            state: i.state,
            x: Number(p.x.toFixed(3)),
            y: Number(p.y.toFixed(3)),
            z: Number(p.z.toFixed(3)),
            wasJammed: i.wasJammed
          };
        }),
        coilsSpinning: [...physics.coils.values()].filter((c) => c.spinning).map((c) => c.code)
      };
    },
    insertCoins,
    selectAndVend(code: string) {
      selectedRow = code[0] ?? "";
      selectedCol = code[1] ?? "";
      updateUI();
      return attemptVend(code);
    },
    shake(type: ShakeType) {
      doShake(type);
    },
    resetSlot(code: string) {
      physics.resetSlot(code);
      scene.syncMeshesWithPhysics();
    },
    resetAll() {
      physics.resetAll();
      tiltValue = 0;
      alarmActive = false;
      scene.setAlarmActive(false);
      updateUI();
      scene.syncMeshesWithPhysics();
    },
    stepFrames(count: number) {
      for (let i = 0; i < count; i++) {
        physics.fixedStep(1 / 60);
      }
      scene.syncMeshesWithPhysics();
    },
    tapPrize(index: number) {
      triggerPrizeReaction(index);
    }
  };

  // Suppress unused import warning on ITEMS/CABINET
  void ITEMS;
  void CABINET;

  updateUI();
  renderPrizeShelf();
}

boot().catch((err) => {
  console.error("ODDMAT-77 boot error:", err);
});
