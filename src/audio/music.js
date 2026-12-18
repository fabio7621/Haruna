// The MP3 is bundled so local file:// play and offline races use the same mix.
export function deck(ctx, output, onError) {
  const gain = ctx.createGain();
  gain.gain.value = 0;
  gain.connect(output);
  let buffer,
    loading,
    source,
    offset = 0,
    epoch = 0,
    intent = "stop",
    failed = false;
  function begin() {
    if (!buffer || source || !["race", "preview"].includes(intent)) return;
    source = ctx.createBufferSource();
    const start = Math.max(0, Math.min(buffer.duration - 144, 0.023));
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = start;
    source.loopEnd = Math.min(buffer.duration, start + 144);
    source.connect(gain);
    epoch = ctx.currentTime - offset;
    gain.gain.cancelScheduledValues(ctx.currentTime);
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(
      intent === "race" ? 0.94 : 0.76,
      ctx.currentTime + 0.025,
    );
    source.start(0, start + offset);
  }
  function load() {
    if (loading) return;
    const bytes = Uint8Array.from(
      atob(document.getElementById("track").textContent.trim()),
      (c) => c.charCodeAt(0),
    );
    loading = ctx
      .decodeAudioData(bytes.buffer)
      .then((b) => {
        buffer = b;
        begin();
      })
      .catch(() => {
        failed = true;
        onError();
      });
  }
  return (mode) => {
    if (mode === intent || failed) return;
    if (source) {
      offset = (ctx.currentTime - epoch) % 144;
      gain.gain.cancelScheduledValues(ctx.currentTime);
      gain.gain.setTargetAtTime(0, ctx.currentTime, 0.012);
      source.stop(ctx.currentTime + 0.055);
      source = null;
    }
    if (mode === "stop" || mode === "preview") offset = 0;
    intent = mode;
    if (mode !== "stop") {
      load();
      begin();
    }
  };
}

// Original short cues, played separately from the in-race soundtrack.
export function cue(ctx, bus, noise, kind) {
  const start = ctx.currentTime;
  if (kind === "count" || kind === "go") {
    // A short downward pitch sweep gives each lamp a kick beneath the beep.
    const launch = kind === "go";
    const kick = ctx.createOscillator(),
      gain = ctx.createGain();
    const end = start + (launch ? 0.32 : 0.16);
    kick.frequency.setValueAtTime(192, start);
    kick.frequency.exponentialRampToValueAtTime(launch ? 48 : 78, start + 0.08);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(launch ? 0.56 : 0.38, start + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, end);
    kick.connect(gain).connect(bus);
    kick.start(start);
    kick.stop(end);
    if (!launch) return;
  }
  const notes =
    {
      ready: [64, 71, 76],
      go: [76, 83, 88],
      pass: [76, 79, 83, 88],
      win: [64, 71, 76, 79, 83, 88],
      loss: [60, 55, 50, 47],
    }[kind] || [];
  for (const [i, m] of notes.entries()) {
    const voice = ctx.createOscillator(),
      env = ctx.createGain(),
      t = start + i * (kind === "win" ? 0.083 : 0.053);
    voice.type = "triangle";
    voice.frequency.value = 440 * 2 ** ((m - 69) / 12);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(0.46, t + 0.005);
    env.gain.exponentialRampToValueAtTime(
      0.001,
      t + (i === notes.length - 1 ? 0.58 : 0.23),
    );
    voice.connect(env).connect(bus);
    voice.start(t);
    voice.stop(t + 0.6);
  }
  let swipe = ctx.createBufferSource(),
    band = ctx.createBiquadFilter(),
    g = ctx.createGain();
  swipe.buffer = noise;
  band.type = "bandpass";
  band.Q.value = 1.1;
  band.frequency.setValueAtTime(4300, start);
  band.frequency.exponentialRampToValueAtTime(180, start + 0.34);
  g.gain.setValueAtTime(0.001, start);
  g.gain.linearRampToValueAtTime(0.44, start + 0.035);
  g.gain.exponentialRampToValueAtTime(0.001, start + 0.36);
  swipe.connect(band).connect(g).connect(bus);
  swipe.start(start);
  swipe.stop(start + 0.4);
}
