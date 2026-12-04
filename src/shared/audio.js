// Background music: "I think I'd stay (jungle chill)" by Emmntt, CC0 (opengameart.org/content/i-think-id-stay-jungle-chill).
// Off by default (browsers block autoplay); the toggle remembers the choice in localStorage.

const KEY = 'sonar-sound';

export function createAudio({ parent } = {}) {
  const music = new Audio('/audio/jungle.mp3');
  music.loop = true; music.preload = 'none'; music.volume = 0;
  let on = false, fade;

  function fadeTo(v, done) {
    clearInterval(fade);
    fade = setInterval(() => {
      const d = v - music.volume;
      if (Math.abs(d) < 0.02) { music.volume = v; clearInterval(fade); done?.(); }
      else music.volume += Math.sign(d) * 0.02;
    }, 40);
  }

  function set(v) {
    on = v; localStorage.setItem(KEY, v ? '1' : '0');
    btn.textContent = `Music ${v ? 'on' : 'off'}`; btn.setAttribute('aria-pressed', v);
    if (v) { music.play().catch(() => set(false)); fadeTo(0.6); }
    else fadeTo(0, () => music.pause());
  }

  const btn = document.createElement('button');
  btn.className = 'mono'; btn.type = 'button';
  btn.style.cssText = 'font-size:11px;color:#3DFFB4;background:rgba(4,10,7,.6);border:1px solid rgba(61,255,180,.35);padding:8px 12px;cursor:pointer;pointer-events:auto'
    + (parent ? '' : ';position:fixed;left:62px;bottom:22px;z-index:10');
  btn.onclick = () => set(!on);
  (parent ? parent.append(btn) : document.body.append(btn));
  btn.textContent = 'Music off'; btn.setAttribute('aria-pressed', false);
  // Remembered "on": start at the first interaction, since browsers need a gesture to play audio.
  if (localStorage.getItem(KEY) === '1') {
    const start = e => { if (e.target !== btn && !on) set(true); removeEventListener('pointerdown', start); removeEventListener('keydown', start); };
    addEventListener('pointerdown', start); addEventListener('keydown', start);
  }
}
