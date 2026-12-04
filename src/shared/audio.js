// Sound: background music + sound effects, one on/off toggle.
// Music: "I think I'd stay (jungle chill)" by Emmntt, CC0 (opengameart.org/content/i-think-id-stay-jungle-chill).
// Effects in /audio/sfx, all CC0: Kenney sci-fi + interface sounds, "63 Digital sound effects", "War on Water" sndfx,
// "Swishes sound pack", "Forest Ambience" (all opengameart.org).
// Off by default (browsers block autoplay); the toggle remembers the choice in localStorage.

const KEY = 'sonar-sound';

/** loops: names of looping effects whose level the page sets with level(name, 0..1). */
export function createAudio({ parent, loops = [] } = {}) {
  const music = new Audio('/audio/jungle.mp3');
  music.loop = true; music.preload = 'none'; music.volume = 0;
  let on = false, fade, ac, out;
  const buffers = {}, loopGains = {}, want = {};

  function fadeTo(v, done) {
    clearInterval(fade);
    fade = setInterval(() => {
      const d = v - music.volume;
      if (Math.abs(d) < 0.02) { music.volume = v; clearInterval(fade); done?.(); }
      else music.volume += Math.sign(d) * 0.02;
    }, 40);
  }

  const load = name => buffers[name] ??= fetch(`/audio/sfx/${name}.mp3`).then(r => r.arrayBuffer()).then(b => ac.decodeAudioData(b));

  function startLoop(name) {
    const g = loopGains[name] = ac.createGain(); g.gain.value = 0; g.connect(out);
    load(name).then(buf => {
      const s = ac.createBufferSource(); s.buffer = buf; s.loop = true;
      s.loopStart = 0.06; s.loopEnd = buf.duration - 0.06; // skip mp3 padding so the loop doesn't click
      s.connect(g); s.start();
      level(name, want[name] ?? 0);
    });
  }

  /** One-shot effect. Silently skipped while sound is off. */
  function cue(name, vol = 1) {
    if (!on) return;
    load(name).then(buf => {
      const s = ac.createBufferSource(), g = ac.createGain();
      s.buffer = buf; g.gain.value = vol; s.connect(g).connect(out); s.start();
    }).catch(() => {});
  }

  /** Looping effect level, smoothed. */
  function level(name, v) {
    want[name] = v;
    if (on && loopGains[name]) loopGains[name].gain.setTargetAtTime(v, ac.currentTime, 0.25);
  }

  function set(v) {
    on = v; localStorage.setItem(KEY, v ? '1' : '0');
    btn.textContent = `Sound ${v ? 'on' : 'off'}`; btn.setAttribute('aria-pressed', v);
    if (v && !ac) { ac = new AudioContext(); out = ac.createGain(); out.connect(ac.destination); loops.forEach(startLoop); }
    if (v) { music.play().catch(() => set(false)); fadeTo(0.5); ac.resume(); out.gain.setTargetAtTime(1, ac.currentTime, 0.2); }
    else { fadeTo(0, () => music.pause()); if (ac) { out.gain.setTargetAtTime(0, ac.currentTime, 0.2); setTimeout(() => !on && ac.suspend(), 800); } }
    if (v) for (const n in want) level(n, want[n]);
  }

  const btn = document.createElement('button');
  btn.className = 'mono'; btn.type = 'button';
  btn.style.cssText = 'font-size:11px;color:#3DFFB4;background:rgba(4,10,7,.6);border:1px solid rgba(61,255,180,.35);padding:8px 12px;cursor:pointer;pointer-events:auto'
    + (parent ? '' : ';position:fixed;left:62px;bottom:22px;z-index:10');
  btn.onclick = () => set(!on);
  (parent ? parent.append(btn) : document.body.append(btn));
  btn.textContent = 'Sound off'; btn.setAttribute('aria-pressed', false);
  // Remembered "on": start at the first interaction, since browsers need a gesture to play audio.
  if (localStorage.getItem(KEY) === '1') {
    const start = e => { if (e.target !== btn && !on) set(true); removeEventListener('pointerdown', start); removeEventListener('keydown', start); };
    addEventListener('pointerdown', start); addEventListener('keydown', start);
  }

  return { cue, level };
}
