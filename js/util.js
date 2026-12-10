const BUILD = 5;
const $ = (s) => document.querySelector(s);
let mute = false,
  audio,
  toastTimer;
const rnd = (n) => Math.floor(Math.random() * n);
const shuffle = (a) => {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rnd(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const esc = (s) =>
  String(s).replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
  );
function copyText(t) {
  const fb = () => {
    try {
      const a = document.createElement("textarea");
      a.value = t;
      a.style.cssText = "position:fixed;opacity:0";
      document.body.appendChild(a);
      a.select();
      const ok = document.execCommand("copy");
      a.remove();
      return ok;
    } catch (_) {
      return false;
    }
  };
  return navigator.clipboard
    ? navigator.clipboard.writeText(t).then(
        () => true,
        () => fb(),
      )
    : Promise.resolve(fb());
}
function toast(m) {
  const t = $("#toast");
  t.textContent = m;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 2800);
}
const beep = (k) => {
  if (mute) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === "suspended") audio.resume();
    const f = {
      ok: [660, 880],
      bad: [220, 150],
      turn: [440, 520],
      draft: [330, 495],
      over: [523, 659, 784],
    }[k] || [440];
    f.forEach((hz, i) => {
      const o = audio.createOscillator(),
        g = audio.createGain(),
        t = audio.currentTime + i * 0.12;
      o.type = "triangle";
      o.frequency.value = hz;
      g.gain.setValueAtTime(0.08, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      o.connect(g);
      g.connect(audio.destination);
      o.start(t);
      o.stop(t + 0.3);
    });
  } catch (_) {}
};
