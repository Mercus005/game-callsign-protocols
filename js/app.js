let V = null;
let dl = 0;
let lastEv = null;
let popupTimer;
let hostOpen = false;
let packsOpen = false;
let form = { name: "", words: "" };

const store = (key, value) => {
  try {
    localStorage[key] = value;
  } catch (_) {}
};
const inviteLink = () => location.href.split(/[?#]/)[0] + "?room=" + V.code;

function popup() {
  const e = V.ev;
  if (lastEv !== null && e.id !== lastEv && e.k) {
    const el = $("#pop");
    el.className = "pop " + e.k;
    el.innerHTML = `<b>${esc(e.t)}</b><span>${esc(e.s)}</span>`;
    beep(e.k);
    el.hidden = false;
    el.style.animation = "none";
    void el.offsetWidth;
    el.style.animation = "";
    clearTimeout(popupTimer);
    popupTimer = setTimeout(() => (el.hidden = true), 2300);
  }
  lastEv = e.id;
}

function render() {
  if (V) popup();
  $("#app").innerHTML = !V ? homeHTML() : V.phase === "lobby" ? lobbyHTML() : gameHTML();
}

function tick() {
  if (!V) return;
  const left = Math.max(0, dl - Date.now());
  const bar = $("#tb");
  if (bar && dl) {
    bar.style.width = (V.tot ? (left / V.tot) * 100 : 0) + "%";
    $("#tn").textContent = Math.ceil(left / 1000) + "s";
    bar.parentNode.classList.toggle("low", left <= 10000);
  }
  const running = isHost && S && S.dl && Date.now() >= S.dl;
  if (running && (S.phase === "draft" || S.phase === "play")) expire();
}

function enter(connect) {
  if (typeof Peer === "undefined")
    return toast("Could not load the networking library. Check your connection.");
  if (peer) return toast("Already connecting. Give it a moment.");
  me.name = ($("#nm").value.trim() || "Cadet").slice(0, MAX_NAME);
  store("csn", me.name);
  connect();
  toast("Establishing link...");
}

function copyValue(text, done) {
  copyText(text).then((ok) =>
    toast(ok ? done : "Copy blocked by the browser. Select the code and copy it by hand."),
  );
}

function submitClue() {
  const word = $("#cw").value.trim().toLowerCase();
  if (!/^[a-z-]+$/.test(word)) return toast("One word, letters only.");
  if (V.cards.some((c) => !c.r && c.w === word)) return toast("That word is on the board.");
  send({ t: "clue", w: word, n: +$("#cn").value });
}

function savePack() {
  const error = addPack($("#pn").value, $("#pw").value);
  if (error) return toast(error);
  savePacks();
  form = { name: "", words: "" };
  render();
  toast("Pack saved.");
}

function exportPacks() {
  if (!Object.keys(custom).length) return toast("Make a pack first.");
  const data = Object.fromEntries(Object.entries(custom).map(([k, v]) => [k, v.split(",")]));
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 1)], { type: "application/json" }),
  );
  link.download = "callsign-packs.json";
  link.click();
}

function importPacks(file) {
  file
    .text()
    .then((text) => {
      const parsed = JSON.parse(text);
      const entries = Object.entries(parsed.packs || parsed);
      const errors = entries.map(([name, words]) => addPack(name, words)).filter(Boolean);
      const added = entries.length - errors.length;
      if (added) savePacks();
      broadcast();
      toast(
        `Imported ${added} pack${added === 1 ? "" : "s"}${errors.length ? ". " + errors[0] : "."}`,
      );
    })
    .catch(() => toast("That file is not a valid pack file."));
}

function toggleMute() {
  mute = !mute;
  store("csm", mute ? "1" : "0");
  $("#snd").innerHTML = sndIcon();
}

const CLICK = {
  host: () => enter(hostRoom),
  join() {
    const code = $("#cd").value.trim().toUpperCase();
    if (code.length !== 4) return toast("Enter the 4-letter room code.");
    enter(() => joinRoom(code));
  },
  role: (d) => send({ t: "role", team: d.t, role: d.r }),
  copy: () => copyValue(inviteLink(), "Invite link copied."),
  copycode: () => copyValue(V.code, "Code copied."),
  savepack: savePack,
  editpack(d) {
    form = { name: d.k, words: custom[d.k].split(",").join("\n") };
    packsOpen = true;
    render();
  },
  delpack(d) {
    delete custom[d.k];
    if (S.pack === d.k) S.pack = "Mixed";
    savePacks();
    broadcast();
  },
  exppack: exportPacks,
  imppack: () => $("#pf").click(),
  kick: (d) => send({ t: "kick", id: d.id }),
  lock: (d) => send({ t: "lock", i: +d.card }),
  leave() {
    if (!isHost || confirm("Close the room for everyone?")) leaveRoom();
  },
  back() {
    if (V.phase === "over" || confirm("Stop the game and return everyone to the lobby?"))
      send({ t: "back" });
  },
  mute: toggleMute,
  clue: submitClue,
};

document.addEventListener("click", (e) => {
  const target = e.target.closest("[data-a],[data-i]");
  if (!target || target.disabled) return;
  const d = target.dataset;
  if (d.i !== undefined) {
    if (V && V.players[me.id]) send({ t: V.phase === "draft" ? "pick" : "vote", i: +d.i });
    return;
  }
  (CLICK[d.a] || (() => send({ t: d.a })))(d);
});

document.addEventListener("change", (e) => {
  const { id, value, files } = e.target;
  if (id === "pk") send({ t: "pack", v: value });
  if (id === "tm") send({ t: "timer", v: +value });
  if (id === "tw") send({ t: "twist", v: value });
  if (id === "pf" && files[0]) importPacks(files[0]);
});

document.addEventListener("input", (e) => {
  if (e.target.id === "pn") form.name = e.target.value;
  if (e.target.id === "pw") form.words = e.target.value;
});

document.addEventListener(
  "toggle",
  (e) => {
    if (e.target.id === "pm") packsOpen = e.target.open;
    if (e.target.id === "hc") hostOpen = e.target.open;
  },
  true,
);

document.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" || e.target.id !== "cw") return;
  const button = $("[data-a=clue]");
  if (button) button.click();
});

try {
  me.name = localStorage.csn || "";
  mute = localStorage.csm === "1";
} catch (_) {}
window.addEventListener("pagehide", (e) => !e.persisted && peer && leaveRoom());
setInterval(tick, 250);
$("#snd").innerHTML = sndIcon();
render();
