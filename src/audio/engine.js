import { clamp } from "../game/model.js";

// At 3600 rpm an inline four fires 120 times per second. Bake two synchronized
// loops once, wrapping each pulse's decay across the seam.
const baseRpm = 3600;
function engineLoops(ctx) {
  const interval = Math.round(ctx.sampleRate / (baseRpm / 30));
  const length = 192 * interval;
  const buffers = [0, 1].map(() => ctx.createBuffer(1, length, ctx.sampleRate));
  const [exhaust, intake] = buffers.map((buffer) => buffer.getChannelData(0));
  const cylinders = [1, 0.57, 0.88, 0.64];
  for (let i = 0; i < length / interval; i++) {
    const start = i * interval + Math.floor(Math.random() * interval * 0.085);
    const pressure = cylinders[i % 4] * (0.64 + Math.random() * 0.72);
    const resonance = 0.94 + Math.random() * 0.12;
    for (let j = 0; j < 4 * interval; j++) {
      const k = (start + j) % length;
      const t = j / interval;
      const phase = 2 * Math.PI * t * resonance;
      const hit = pressure * (1 - Math.exp(-36 * t));
      const air = Math.random() - 0.5;
      exhaust[k] += hit * (
        Math.sin(phase * 0.88) * Math.exp(-1.45 * t) +
        (0.68 * Math.sin(phase * 2.14) + 0.72 * air) * Math.exp(-3.6 * t)
      );
      intake[k] += hit * (
        0.55 * Math.sin(phase * 3.12) * Math.exp(-1.7 * t) +
        (Math.sin(phase * 5.3) + 1.5 * air) * Math.exp(-3 * t) +
        0.9 * Math.sin(phase * 8.14) * Math.exp(-4.5 * t)
      );
    }
  }
  return buffers;
}

// The valve vents while engine volume drops for a shift. Give the burst its
// own envelope so the pressure release carries through the torque cut.
function turboValve(ctx, air, output) {
  const rush = ctx.createBiquadFilter();
  rush.type = "bandpass";
  rush.Q.value = 0.98;
  const whistle = ctx.createBiquadFilter();
  whistle.type = "bandpass";
  whistle.Q.value = 16;
  const ring = ctx.createGain();
  ring.gain.value = 2.2;
  const limit = ctx.createWaveShaper();
  limit.curve = Float32Array.from({ length: 1025 }, (_, i) =>
    0.86 * Math.tanh(2.5 * (i / 512 - 1)),
  );
  const valve = ctx.createGain();
  valve.gain.value = 0;
  air.connect(rush).connect(limit);
  air.connect(whistle).connect(ring).connect(limit);
  limit.connect(valve).connect(output);

  return (now, pressure, shifting) => {
    const gain = valve.gain;
    gain.cancelScheduledValues(now);
    if (!pressure) {
      gain.setTargetAtTime(0, now, 0.008);
      return;
    }
    const tail = shifting ? 0.16 : 0.22;
    rush.frequency.cancelScheduledValues(now);
    rush.frequency.setValueAtTime(4300, now);
    rush.frequency.exponentialRampToValueAtTime(1450, now + tail + 0.18);
    whistle.frequency.cancelScheduledValues(now);
    whistle.frequency.setValueAtTime(1800 + 900 * pressure, now);
    whistle.frequency.exponentialRampToValueAtTime(1720, now + 0.095);
    whistle.frequency.exponentialRampToValueAtTime(1270, now + tail + 0.13);
    gain.setTargetAtTime(pressure, now, 0.004);
    // A short secondary puff as the valve closes.
    gain.setTargetAtTime(0, now + 0.046, tail * 0.4);
    gain.setTargetAtTime(0.44 * pressure, now + tail, 0.009);
    gain.setTargetAtTime(0, now + tail + 0.024, 0.064);
  };
}

export function createEngine(ctx, output, noise) {
  const level = ctx.createGain();
  level.gain.value = 0;
  level.connect(output);
  const drive = ctx.createWaveShaper();
  drive.curve = Float32Array.from({ length: 1025 }, (_, i) =>
    Math.tanh(2.1 * (i / 512 - 1)),
  );
  const tone = ctx.createBiquadFilter();
  tone.Q.value = -3;
  const rumbleCut = ctx.createBiquadFilter();
  rumbleCut.type = "highpass";
  rumbleCut.frequency.value = 70;
  // Keep the AE86 exhaust audible under the high-rev intake harmonics.
  const body = ctx.createBiquadFilter();
  body.type = "lowshelf";
  body.frequency.value = 340;
  const resonance = ctx.createBiquadFilter();
  resonance.type = "peaking";
  resonance.Q.value = 1.55;
  drive
    .connect(rumbleCut)
    .connect(body)
    .connect(resonance)
    .connect(tone)
    .connect(level);

  const [exhaust, intake] = engineLoops(ctx).map((buffer) => {
    const loop = ctx.createBufferSource();
    loop.buffer = buffer;
    loop.loop = true;
    const gain = ctx.createGain();
    loop.connect(gain).connect(drive);
    loop.start();
    return { rate: loop.playbackRate, gain: gain.gain };
  });

  const air = ctx.createBufferSource();
  air.buffer = noise;
  air.loop = true;
  const induction = ctx.createBiquadFilter();
  induction.type = "bandpass";
  induction.Q.value = 1.5;
  const breath = ctx.createGain();
  air.connect(induction).connect(breath).connect(drive);
  const vent = ctx.createBiquadFilter();
  vent.type = "bandpass";
  vent.Q.value = 1.8;
  const hiss = ctx.createGain();
  hiss.gain.value = 0;
  air.connect(vent).connect(hiss).connect(level);
  let valve;
  air.start();

  let gear = 0;
  let boost = 0;
  return (car, gas, now) => {
    if (!car) {
      if (!gear) return;
      level.gain.setTargetAtTime(0, now, 0.012);
      hiss.gain.cancelScheduledValues(now);
      hiss.gain.setTargetAtTime(0, now, 0.01);
      gear = 0;
      valve?.(now, 0);
      boost = 0;
      return;
    }
    const { rpm, ae86 } = car;
    const rev = clamp((rpm - 1000) / 6900, 0, 1);
    const upshift = gear > 0 && car.gear > gear && car.v > 12;
    const load = car.shift ? 0 : gas;
    // Hysteresis lets a gradual pedal lift vent only once.
    if (!ae86 && load > 0.55 && rev > 0.45 && car.v > 6)
      boost = Math.max(boost, 0.4 + 0.65 * load * rev);
    if (boost && load < 0.2) {
      valve ??= turboValve(ctx, air, output);
      valve(now, boost, car.shift > 0);
      boost = 0;
    } else if (upshift) {
      vent.frequency.cancelScheduledValues(now);
      vent.frequency.setValueAtTime(950, now);
      vent.frequency.exponentialRampToValueAtTime(560, now + 0.24);
      hiss.gain.cancelScheduledValues(now);
      hiss.gain.setTargetAtTime(1.5, now, 0.005);
      hiss.gain.setTargetAtTime(0, now + 0.028, 0.033);
    }
    if (rev < 0.32) boost = 0;
    // Reset the shelf on car selection before fading the engine back in.
    if (!gear) body.gain.setValueAtTime(ae86 ? 2.2 : 0, now);
    gear = car.gear;

    // Ease into the fixed launch RPM while the clutch takes up.
    const launch =
      car.gear === 1
        ? clamp((3200 - rpm) / 450, 0, 1) * Math.max(0, 1 - car.v / 6)
        : 0;
    const rate = Math.max(980, rpm - launch * 680 * load) / baseRpm;
    exhaust.rate.setTargetAtTime(rate, now, 0.026);
    intake.rate.setTargetAtTime(rate, now, 0.026);
    exhaust.gain.setTargetAtTime(ae86 ? 1.04 : 1.16, now, 0.025);
    body.gain.setTargetAtTime(ae86 ? 2.2 + 1.8 * load : 0, now, 0.04);
    intake.gain.setTargetAtTime(
      (0.15 + load * (0.48 + rev * 0.88)) * (ae86 ? 1 : 0.38),
      now,
      0.035,
    );
    resonance.frequency.setTargetAtTime(ae86 ? 1150 : 520, now, 0.045);
    resonance.gain.setTargetAtTime(2 + load * (ae86 ? 3.2 : 4), now, 0.04);
    induction.frequency.setTargetAtTime(
      310 + rev * (ae86 ? 1100 : 540),
      now,
      0.04,
    );
    breath.gain.setTargetAtTime(0.22 + load * (ae86 ? 0.56 : 1.16), now, 0.04);
    tone.frequency.setTargetAtTime(
      550 + rev * 700 + load * (ae86 ? 2450 : 1480),
      now,
      0.04,
    );
    const volume = 0.22 + rev * 0.10 + load * (ae86 ? 0.17 : 0.20);
    level.gain.setTargetAtTime(
      car.shift ? 0.16 : volume * (car.boost > 0 ? 1.18 : 1),
      now,
      car.shift ? 0.012 : 0.035,
    );
  };
}
