import { clamp } from "../game/model.js";

// Angle controls breakaway. Speed keeps a parking-speed slide quiet.
export function skidStrength(speed, slip) {
  const angle = clamp((Math.abs(slip) - 0.09) / 0.36, 0, 1);
  return angle ** 0.7 * clamp((speed - 6) / 12, 0, 1);
}

export function createSkid(ctx, output, noise) {
  const source = ctx.createBufferSource();
  source.buffer = noise;
  source.loop = true;

  // A soft ceiling keeps the initial bite and the sustained squeal in one mix.
  const grit = ctx.createWaveShaper();
  grit.curve = Float32Array.from({ length: 1025 }, (_, i) =>
    0.78 * Math.tanh((i / 512 - 1) * 1.65),
  );
  const level = ctx.createGain();
  level.gain.value = 0;
  grit.connect(level).connect(output);

  function band(q, amount) {
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = amount;
    source.connect(filter).connect(gain).connect(grit);
    return { frequency: filter.frequency, gain: gain.gain };
  }
  const tread = band(0.85, 2.8);
  const scrub = band(5, 1.45);
  const howl = band(38, 2.7);
  const edge = band(13, 1.25);

  // Irregular pitch flutter from the road breaks up the steady tyre tone.
  const flutter = ctx.createBiquadFilter();
  flutter.type = "lowpass";
  flutter.frequency.value = 45;
  const depth = ctx.createGain();
  depth.gain.value = 660;
  source.connect(flutter).connect(depth);
  const squeal = ctx.createOscillator();
  const tone = ctx.createGain();
  tone.gain.value = 0.235;
  depth.connect(squeal.frequency);
  squeal.connect(tone).connect(grit);
  squeal.start();
  source.start();

  let active = false;
  let sliding = false;
  return (car, now) => {
    const strength = car ? skidStrength(car.v, car.slip) : 0;
    if (!strength) {
      if (active) level.gain.setTargetAtTime(0, now, car ? 0.035 : 0.01);
      sliding = active = false;
      return;
    }
    active = true;
    const speed = Math.min(car.v / 45, 1);
    // Leave space for the spray in the wet mix.
    const pitch = (735 + speed * 340 + strength * 270) * (car.rain ? 0.88 : 1);
    tread.frequency.setTargetAtTime(195 + speed * 145, now, 0.038);
    scrub.frequency.setTargetAtTime(pitch * 0.83, now, 0.035);
    howl.frequency.setTargetAtTime(pitch * 1.095, now, 0.065);
    edge.frequency.setTargetAtTime(pitch * 1.97, now, 0.026);
    squeal.frequency.setTargetAtTime(pitch, now, 0.045);

    // Time the bite on the audio clock so it survives a slow video frame.
    const attack = !sliding && strength > 0.33;
    if (attack) {
      tread.gain.setTargetAtTime(6.8, now, 0.008);
      tread.gain.setTargetAtTime(2.8, now + 0.038, 0.06);
      squeal.detune.setTargetAtTime(-355, now, 0.007);
      squeal.detune.setTargetAtTime(0, now + 0.028, 0.048);
      sliding = true;
    }
    if (strength < 0.1) sliding = false;
    level.gain.setTargetAtTime(strength * (car.rain ? 0.68 : 0.84), now, attack ? 0.01 : 0.04);
  };
}
