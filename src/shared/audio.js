// Procedural sound: ambient pad + jungle bed + aircraft drone + sonar pings. No audio files.
// Off by default (browsers block autoplay); the toggle remembers the choice in localStorage.

const KEY = 'sonar-sound';
const CHORDS = [[50, 57, 62, 65], [46, 53, 58, 62], [43, 50, 55, 58], [45, 52, 57, 61]]; // Dm · Bb · Gm · A (MIDI)
const hz = m => 440 * 2 ** ((m - 69) / 12);

export function createAudio({ label = 'Sound', parent } = {}) {
  let ac, master, send, pad, jungle, engine, on = false, lastBeat = -1;

  function noise() {
    const b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = ac.createBufferSource(); s.buffer = b; s.loop = true; s.start(); return s;
  }
  const gain = (v, to) => { const g = ac.createGain(); g.gain.value = v; g.connect(to); return g; };
  const filter = (type, f, q = 1) => { const x = ac.createBiquadFilter(); x.type = type; x.frequency.value = f; x.Q.value = q; return x; };

  function build() {
    ac = new AudioContext();
    master = gain(0, ac.destination);
    // echo for pings and the pad
    const delay = ac.createDelay(); delay.delayTime.value = 0.42;
    const fb = gain(0.38, delay); delay.connect(fb); delay.connect(master);
    send = gain(0.5, delay);

    // music: four detuned voices through a slow-breathing lowpass, chord every 8 s
    pad = gain(0.11, master); pad.connect(send);
    const lp = filter('lowpass', 900, 0.7); lp.connect(pad);
    const lfo = ac.createOscillator(); lfo.frequency.value = 0.05; const lfoG = gain(500, lp.frequency); lfo.connect(lfoG); lfo.start();
    const voices = CHORDS[0].map(m => [-6, 6].map(cents => {
      const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = cents;
      o.connect(gain(0.08, lp)); o.start(); return o;
    }));
    let ci = 0;
    setInterval(() => {
      ci = (ci + 1) % CHORDS.length;
      voices.forEach((pair, i) => pair.forEach(o => o.frequency.setTargetAtTime(hz(CHORDS[ci][i]), ac.currentTime, 1.2)));
    }, 8000);

    // jungle: rain/wind hiss + random bird chirps
    jungle = gain(0, master);
    noise().connect(filter('bandpass', 2400, 0.4)).connect(gain(0.05, jungle));
    (function chirp() {
      if (on && jungle.gain.value > 0.05) {
        const t = ac.currentTime, f = 1800 + Math.random() * 2200, o = ac.createOscillator(), g = gain(0, jungle);
        o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * (0.6 + Math.random() * 0.8), t + 0.12);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
        o.connect(g); o.start(t); o.stop(t + 0.2);
      }
      setTimeout(chirp, 300 + Math.random() * 2200);
    })();

    // aircraft: low hum + rumble, faded in only during the survey beats
    engine = gain(0, master);
    noise().connect(filter('lowpass', 220)).connect(gain(0.5, engine));
    const hum = ac.createOscillator(); hum.type = 'triangle'; hum.frequency.value = 62; hum.connect(gain(0.12, engine)); hum.start();
  }

  function ping(strong = false) {
    if (!on) return;
    const t = ac.currentTime, o = ac.createOscillator(), g = gain(0, master);
    o.type = 'sine'; o.frequency.setValueAtTime(strong ? 1320 : 990, t); o.frequency.exponentialRampToValueAtTime(strong ? 1100 : 880, t + 0.6);
    g.gain.linearRampToValueAtTime(strong ? 0.22 : 0.12, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + (strong ? 2.2 : 1.2));
    g.connect(send); o.connect(g); o.start(t); o.stop(t + 2.5);
  }

  /** Story beat (0..10): jungle fades as the forest is peeled away, engine runs during the survey, ping per new beat. */
  function setBeat(b) {
    if (!on) return;
    const t = ac.currentTime, clamp = x => Math.min(Math.max(x, 0), 1);
    jungle.gain.setTargetAtTime(1 - clamp((b - 3.5) / 1.5), t, 0.3);
    engine.gain.setTargetAtTime(clamp(b - 1.6) * clamp(3.6 - b) * 0.35, t, 0.3);
    const i = Math.floor(b + 0.15);
    if (i !== lastBeat) { if (lastBeat >= 0) ping(i === 9); lastBeat = i; }
  }

  function set(v) {
    on = v; localStorage.setItem(KEY, v ? '1' : '0');
    btn.textContent = `${label} ${v ? 'on' : 'off'}`; btn.setAttribute('aria-pressed', v);
    if (v && !ac) build();
    if (!ac) return;
    v ? ac.resume() : setTimeout(() => !on && ac.suspend(), 700);
    master.gain.setTargetAtTime(v ? 0.8 : 0, ac.currentTime, 0.2);
  }

  const btn = document.createElement('button');
  btn.className = 'mono'; btn.type = 'button';
  btn.style.cssText = 'font-size:11px;color:#3DFFB4;background:rgba(4,10,7,.6);border:1px solid rgba(61,255,180,.35);padding:8px 12px;cursor:pointer;pointer-events:auto'
    + (parent ? '' : ';position:fixed;left:62px;bottom:22px;z-index:10');
  btn.onclick = () => set(!on);
  (parent ? parent.append(btn) : document.body.append(btn));
  set(false);
  // Remembered "on": start at the first interaction, since browsers need a gesture to play audio.
  if (localStorage.getItem(KEY) === '1') {
    const start = e => { if (e.target !== btn && !on) set(true); removeEventListener('pointerdown', start); removeEventListener('keydown', start); };
    addEventListener('pointerdown', start); addEventListener('keydown', start);
  }

  return { setBeat, ping };
}
