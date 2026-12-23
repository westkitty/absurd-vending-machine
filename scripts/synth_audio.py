import json, math, os, random, struct, wave

SAMPLE_RATE = 48000
ARTIFACTS = os.path.join(os.getcwd(), "artifacts")

with open(os.path.join(ARTIFACTS, "audio-events.json"), "r") as f:
    meta = json.load(f)

duration = max(45.0, float(meta.get("totalSec", 45.0)))
n_samples = int(duration * SAMPLE_RATE)
buf_l = [0.0] * n_samples
buf_r = [0.0] * n_samples

# Subtle warm fluorescent tube hum ambiance (-42dB)
for i in range(n_samples):
    t = i / SAMPLE_RATE
    hum = 0.008 * math.sin(2 * math.pi * 120.0 * t) + 0.003 * math.sin(2 * math.pi * 240.0 * t)
    buf_l[i] = hum
    buf_r[i] = hum

def add_tone(t0, freq, dur, wave_type="sine", vol=0.22, freq_end=None, pan=0.0):
    start = int(t0 * SAMPLE_RATE)
    count = int(dur * SAMPLE_RATE)
    gain_l = vol * (0.7 - 0.3 * pan)
    gain_r = vol * (0.7 + 0.3 * pan)
    phase = 0.0
    for i in range(count):
        idx = start + i
        if idx < 0 or idx >= n_samples:
            continue
        u = i / max(1, count)
        f = freq if freq_end is None else (freq * ((freq_end / max(20.0, freq)) ** u))
        phase += 2 * math.pi * f / SAMPLE_RATE
        if wave_type == "sine":
            s = math.sin(phase)
        elif wave_type == "triangle":
            s = (2.0 / math.pi) * math.asin(math.sin(phase))
        elif wave_type == "square":
            s = 0.65 if math.sin(phase) >= 0 else -0.65
        else: # sawtooth
            s = 2.0 * ((phase / (2 * math.pi)) % 1.0) - 1.0
        env = min(1.0, i / (0.008 * SAMPLE_RATE)) * math.exp(-3.2 * u)
        buf_l[idx] += s * env * gain_l
        buf_r[idx] += s * env * gain_r

def add_noise(t0, dur, vol=0.25, cutoff_alpha=0.18, pan=0.0):
    start = int(t0 * SAMPLE_RATE)
    count = int(dur * SAMPLE_RATE)
    gain_l = vol * (0.7 - 0.3 * pan)
    gain_r = vol * (0.7 + 0.3 * pan)
    lp = 0.0
    for i in range(count):
        idx = start + i
        if idx < 0 or idx >= n_samples:
            continue
        u = i / max(1, count)
        raw = random.uniform(-1.0, 1.0)
        lp = lp + cutoff_alpha * (raw - lp)
        env = math.exp(-4.5 * u)
        buf_l[idx] += lp * env * gain_l
        buf_r[idx] += lp * env * gain_r

for ev in meta.get("events", []):
    t = float(ev["t_sec"])
    name = ev["event"]
    detail = ev.get("detail", "")
    if name == "coin":
        add_tone(t, 1850, 0.09, "triangle", 0.28, pan=0.25)
        add_tone(t + 0.055, 2480, 0.16, "sine", 0.26, pan=0.25)
        add_tone(t + 0.09, 3320, 0.12, "sine", 0.14, pan=0.25)
    elif name == "coinReturn":
        add_tone(t, 1420, 0.07, "triangle", 0.24, pan=0.3)
        add_tone(t + 0.07, 1980, 0.09, "triangle", 0.24, pan=0.3)
    elif name == "keypad":
        add_noise(t, 0.03, 0.24, 0.55, pan=0.2)
        ch = ord(detail[0]) if detail else 65
        base = 520 + (ch % 7) * 65
        add_tone(t + 0.005, base, 0.07, "square", 0.16, pan=0.2)
    elif name == "motor":
        # Buzzing DC motor whirr for 1.85s
        start = int(t * SAMPLE_RATE)
        count = int(1.85 * SAMPLE_RATE)
        phase = 0.0
        for i in range(count):
            idx = start + i
            if 0 <= idx < n_samples:
                u = i / count
                f = 95.0 + 18.0 * math.sin(2 * math.pi * 16.0 * (i / SAMPLE_RATE))
                phase += 2 * math.pi * f / SAMPLE_RATE
                s = 0.6 * (2.0 * ((phase / (2 * math.pi)) % 1.0) - 1.0) + 0.4 * math.sin(phase * 3.0)
                env = min(1.0, u * 12.0) * min(1.0, (1.0 - u) * 10.0)
                buf_l[idx] += s * env * 0.11
                buf_r[idx] += s * env * 0.11
    elif name == "nudge":
        add_noise(t, 0.15, 0.42, 0.14, pan=-0.2)
        add_tone(t, 110, 0.14, "triangle", 0.34, 52, pan=-0.2)
    elif name == "hipCheck":
        add_noise(t, 0.24, 0.58, 0.18, pan=0.15)
        add_tone(t, 95, 0.20, "sawtooth", 0.34, 38, pan=0.15)
        add_tone(t + 0.04, 240, 0.12, "triangle", 0.16, 140, pan=0.15)
    elif name == "tiltSlam":
        add_noise(t, 0.36, 0.72, 0.22)
        add_tone(t, 78, 0.28, "sawtooth", 0.42, 30)
        add_noise(t + 0.12, 0.22, 0.45, 0.35)
    elif name == "flapClunk":
        add_noise(t, 0.12, 0.36, 0.28)
        add_tone(t, 180, 0.10, "triangle", 0.24, 88)
    elif name == "vendSuccess":
        add_tone(t, 523.25, 0.11, "triangle", 0.26)
        add_tone(t + 0.09, 659.25, 0.11, "triangle", 0.26)
        add_tone(t + 0.18, 783.99, 0.24, "triangle", 0.28)
    elif name == "jamWarning":
        add_tone(t, 220, 0.16, "sawtooth", 0.20, 175)
        add_tone(t + 0.18, 165, 0.26, "sawtooth", 0.22, 130)
    elif name == "tiltAlarm":
        for k in range(6):
            st = t + k * 0.52
            add_tone(st, 880, 0.16, "square", 0.20, 640)
            add_tone(st + 0.18, 640, 0.18, "square", 0.20, 440)
    elif name == "prizeReaction":
        if detail == "A2":
            add_tone(t, 210, 0.28, "sine", 0.30, 620)
            add_tone(t + 0.16, 540, 0.18, "sine", 0.22, 260)
        elif detail == "C3":
            add_tone(t, 330, 0.38, "sawtooth", 0.14)
            add_tone(t, 415, 0.38, "sawtooth", 0.14)
            add_tone(t, 494, 0.38, "sawtooth", 0.14)
        elif detail == "C4":
            add_tone(t, 311, 0.20, "sawtooth", 0.18, 293)
            add_tone(t + 0.22, 293, 0.20, "sawtooth", 0.18, 277)
            add_tone(t + 0.44, 277, 0.42, "sawtooth", 0.20, 235)
        elif detail == "C1":
            add_tone(t, 520, 0.06, "square", 0.18)
            add_tone(t + 0.07, 440, 0.06, "square", 0.18)
            add_tone(t + 0.14, 360, 0.09, "square", 0.18)
        else:
            add_tone(t, 660, 0.18, "triangle", 0.24, 990)

out_wav = os.path.join(ARTIFACTS, "demo-audio.wav")
with wave.open(out_wav, "w") as wf:
    wf.setnchannels(2)
    wf.setsampwidth(2)
    wf.setframerate(SAMPLE_RATE)
    frames = bytearray()
    for i in range(n_samples):
        l = max(-0.95, min(0.95, buf_l[i]))
        r = max(-0.95, min(0.95, buf_r[i]))
        frames.extend(struct.pack("<hh", int(l * 32767), int(r * 32767)))
    wf.writeframes(frames)

print(f"Synthesized {out_wav} ({duration:.2f}s, {len(meta.get('events', []))} events)")
