// Input hardening. Everything that arrives over the network is untrusted:
// joiners can be modified clients, and the host can be a modified client too.

// Peer ids become object keys and HTML attribute values, so only plain ids are accepted.
// Names like "constructor" or "__proto__" are rejected so they can't hit inherited properties.
const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;
const validPeerId = (id) => typeof id === "string" && SAFE_ID.test(id) && !(id in Object.prototype);

const safeInt = (v, lo, hi, d = lo) => {
  v = Math.trunc(Number(v));
  return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
};
const safeStr = (v, n) => (typeof v === "string" ? v.slice(0, n) : "");
const matches = (re, v) => typeof v === "string" && re.test(v);
const safeTeam = (v) => (v === "a" || v === "b" ? v : null);
const asObj = (v) => (v && typeof v === "object" ? v : {});

// Rebuilds the game view received from the host from scratch, keeping only known fields
// with the right types. Anything unexpected is dropped, so a modified host cannot inject
// markup through numbers, ids or class names. Returns null if the view is unusable.
function sanitizeView(s) {
  if (!s || typeof s !== "object" || Array.isArray(s)) return null;
  if (!["lobby", "draft", "play", "over"].includes(s.phase)) return null;

  const cards = (Array.isArray(s.cards) ? s.cards : []).slice(0, BOARD_SIZE).map((c) => ({
    w: safeStr(asObj(c).w, 24),
    r: Boolean(asObj(c).r),
    o: ["a", "b", "n", "x"].includes(asObj(c).o) ? c.o : null,
  }));

  const players = Object.create(null);
  Object.entries(asObj(s.players))
    .slice(0, 64)
    .forEach(([id, p]) => {
      if (!validPeerId(id)) return;
      players[id] = {
        name: safeStr(asObj(p).name, MAX_NAME),
        team: safeTeam(asObj(p).team),
        role: ["cap", "crew"].includes(asObj(p).role) ? p.role : null,
      };
    });

  const votes = Object.create(null);
  Object.entries(asObj(s.votes))
    .slice(0, 64)
    .forEach(([id, marks]) => {
      if (!validPeerId(id)) return;
      votes[id] = (Array.isArray(marks) ? marks : [])
        .slice(0, BOARD_SIZE)
        .map((i) => safeInt(i, -1, BOARD_SIZE - 1, -1))
        .filter((i) => i >= 0 && i < cards.length);
    });

  const skipV = Object.create(null);
  Object.keys(asObj(s.skipV))
    .slice(0, 64)
    .forEach((id) => validPeerId(id) && (skipV[id] = true));

  const c = asObj(s.clue);
  const clue = s.clue && typeof s.clue === "object" ? { w: matches(/^[A-Za-z-]{1,24}$/, c.w) ? c.w : "", n: safeInt(c.n, 1, 9, 1) } : null;
  const e = asObj(s.ev);
  const sc = asObj(s.score);
  const sh = asObj(s.shield);

  return {
    phase: s.phase,
    build: safeInt(s.build, 0, 1e6),
    code: matches(/^[A-Z]{4}$/, s.code) ? s.code : "????",
    pack: safeStr(s.pack, 24),
    twist: Object.hasOwn(TWISTS, s.twist) ? s.twist : "none",
    shield: { a: Boolean(sh.a), b: Boolean(sh.b) },
    used: safeInt(s.used, 0, 99),
    timer: [0, 30, 60, 90].includes(Number(s.timer)) ? Number(s.timer) : 0,
    cards,
    players,
    first: safeTeam(s.first) || "a",
    turn: safeTeam(s.turn) || "a",
    pick: safeInt(s.pick, 0, 99),
    clue,
    left: safeInt(s.left, 0, 99),
    votes,
    late: Boolean(s.late),
    skipV,
    skipN: safeInt(s.skipN, 0, 64),
    dl: safeInt(s.dl, 0, 8.64e15),
    rem: safeInt(s.rem, 0, 1e8),
    tot: safeInt(s.tot, 0, 1e8),
    score: { a: safeInt(sc.a, 0, 9999), b: safeInt(sc.b, 0, 9999) },
    round: safeInt(s.round, 0, 9999),
    win: safeTeam(s.win),
    msg: safeStr(s.msg, 300),
    ev: {
      id: safeInt(e.id, 0, 1e9),
      k: matches(/^[a-z]{1,12}$/, e.k) ? e.k : "",
      t: safeStr(e.t, 120),
      s: safeStr(e.s, 300),
    },
    log: (Array.isArray(s.log) ? s.log : []).slice(-120).map((l) => ({ t: safeStr(asObj(l).t, 120), s: safeStr(asObj(l).s, 300) })),
  };
}
