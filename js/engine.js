const TN = { a: "Ion", b: "Nova" };
const BOARD_SIZE = 25;
const DRAFT_PICKS = 17;
const MAX_NAME = 15;
const DRIFT_CHANCE = 1 / 3;
const TWISTS = {
  none: ["None", "Standard Codenames rules."],
  shield: [
    "Deflector shield",
    "Each crew can absorb one neutral word per round. It still uses a guess, but the turn goes on.",
  ],
  drift: [
    "Drifting black hole",
    "After a turn ends, the black hole may jump to another neutral word. Captains see the key update.",
  ],
};
let S = null;

const other = (t) => (t === "a" ? "b" : "a");
const has = (s, t, r) => Object.values(s.players).some((p) => p.team === t && p.role === r);
const ready = (s) => ["a", "b"].every((t) => has(s, t, "cap") && has(s, t, "crew"));
const isOnline = (id) => id === "host" || Boolean(conns[id] && conns[id].open);
const members = (team, role) =>
  Object.entries(S.players).filter(([, p]) => p.team === team && (!role || p.role === role));
const onlineCount = (team, role) => members(team, role).filter(([id]) => isOnline(id)).length;
const majority = (count, team, role) => count * 2 > onlineCount(team, role);
const remaining = (t) => S.cards.filter((c) => c.o === t && !c.r).length;
const scoreLine = () => `Ion ${remaining("a")} · Nova ${remaining("b")} left`;
const guessesText = (left) =>
  left === 1
    ? "Only the bonus guess is left"
    : `${left - 1} guess${left - 1 === 1 ? "" : "es"} left, plus 1 bonus`;
const idx = (m) => (Number.isInteger(m.i) ? m.i : -1);
const captainUp = () => `${TN[S.turn]} Captain is up`;

const fresh = () => ({
  phase: "lobby",
  build: BUILD,
  code: "",
  players: {},
  pack: "Mixed",
  twist: "none",
  shield: { a: true, b: true },
  drifted: false,
  used: 0,
  timer: 0,
  cards: [],
  first: "a",
  turn: "a",
  pick: 0,
  clue: null,
  left: 0,
  votes: {},
  late: false,
  skipV: {},
  dl: 0,
  dlT: 0,
  score: { a: 0, b: 0 },
  round: 0,
  win: null,
  msg: "",
  ev: { id: 0 },
  log: [],
});

function ev(kind, title, sub) {
  const note = S.drifted ? " The black hole drifted. Captains, check your key." : "";
  S.drifted = false;
  S.ev = { id: S.ev.id + 1, k: kind, t: title, s: sub + note };
  S.log = [...S.log, { t: title, s: sub + note }].slice(-120);
}

function armTimer(multiplier) {
  S.late = false;
  S.skipV = {};
  S.dlT = S.timer * 1000 * multiplier;
  S.dl = S.timer ? Date.now() + S.dlT : 0;
}

function startRound() {
  const all = packs();
  const pool =
    S.pack === "Mixed" || !all[S.pack]
      ? [...new Set(Object.values(all).flatMap((w) => w.split(",")))]
      : all[S.pack].split(",");
  const first = S.round === 0 ? (Math.random() < 0.5 ? "a" : "b") : other(S.first);
  Object.assign(S, {
    cards: shuffle(pool)
      .slice(0, BOARD_SIZE)
      .map((w) => ({ w, o: null, r: false })),
    first,
    turn: first,
    pick: 0,
    clue: null,
    left: 0,
    used: 0,
    shield: { a: true, b: true },
    win: null,
    msg: "",
    phase: "draft",
    votes: {},
    log: [],
    round: S.round + 1,
  });
  const twist = S.twist === "none" ? "" : `. Twist: ${TWISTS[S.twist][0]}`;
  ev("draft", "Draft phase", `${TN[first]} Captain picks first${twist}`);
  armTimer(1);
}

function doPick(i) {
  const card = S.cards[i];
  if (!card || card.o) return;
  card.o = S.turn;
  S.pick++;
  if (S.pick < DRAFT_PICKS) {
    S.turn = other(S.turn);
    armTimer(1);
    return;
  }
  const blackHole = shuffle(S.cards.filter((c) => !c.o))[0];
  S.cards.forEach((c) => {
    if (!c.o) c.o = "n";
  });
  blackHole.o = "x";
  Object.assign(S, { phase: "play", turn: S.first });
  ev("turn", "Mission live", `${TN[S.first]} Captain transmits first`);
  armTimer(2);
}

function driftBlackHole() {
  const hole = S.cards.find((c) => c.o === "x");
  const dust = S.cards.filter((c) => c.o === "n" && !c.r);
  if (!hole || !dust.length) return;
  hole.o = "n";
  shuffle(dust)[0].o = "x";
  S.drifted = true;
}

function endTurn() {
  Object.assign(S, { turn: other(S.turn), clue: null, left: 0, used: 0, votes: {} });
  if (S.twist === "drift" && S.phase === "play" && Math.random() < DRIFT_CHANCE) driftBlackHole();
  armTimer(2);
}

function finish(team, message) {
  Object.assign(S, { phase: "over", win: team, msg: message, dl: 0, late: false });
  S.score[team]++;
  ev("over", `${TN[team]} wins round ${S.round}`, message || "Every target found.");
}

const dropMarks = (i) =>
  Object.keys(S.votes).forEach((id) => {
    S.votes[id] = S.votes[id].filter((x) => x !== i);
  });

function doGuess(i) {
  const card = S.cards[i];
  if (!card || card.r) return;
  card.r = true;
  S.used++;
  dropMarks(i);
  if (card.o === "x") return finish(other(S.turn), `${TN[S.turn]} crew flew into the black hole.`);
  if (!remaining("a")) return finish("a", "");
  if (!remaining("b")) return finish("b", "");
  const own = card.o === S.turn;
  const shielded = !own && card.o === "n" && S.twist === "shield" && S.shield[S.turn];
  if (!own && !shielded) {
    endTurn();
    const title = card.o === "n" ? "Lost in the dust" : `${TN[card.o]} scores a word`;
    return ev("bad", title, `${captainUp()}. ${scoreLine()}`);
  }
  if (shielded) S.shield[S.turn] = false;
  const kind = shielded ? "turn" : "ok";
  if (--S.left > 0) {
    const title = shielded ? "Shield absorbed the hit" : "Target locked";
    return ev(kind, title, `${scoreLine()}. ${guessesText(S.left)}`);
  }
  endTurn();
  ev(kind, "Out of guesses", `${captainUp()}. ${scoreLine()}`);
}

function expire() {
  Object.assign(S, { dl: 0, late: true, skipV: {} });
  ev("turn", "Time is up", `${TN[other(S.turn)]} can vote to skip the ${TN[S.turn]} turn`);
  broadcast();
}

function skipTurn() {
  if (S.phase === "draft") {
    const team = S.turn;
    doPick(S.cards.indexOf(shuffle(S.cards.filter((c) => !c.o))[0]));
    if (S.phase === "draft") ev("draft", "Turn skipped", `Random word drafted for ${TN[team]}`);
    return;
  }
  endTurn();
  ev("turn", captainUp(), `Skipped by vote. ${scoreLine()}`);
}

const who = (pid) => {
  const p = Object.hasOwn(S.players, pid) ? S.players[pid] : undefined;
  return {
    p,
    host: pid === "host",
    turn: Boolean(p) && p.team === S.turn,
    cap: Boolean(p) && p.role === "cap",
    crew: Boolean(p) && p.role === "crew",
  };
};
const crewTurn = (w) => S.phase === "play" && w.turn && w.crew && S.clue;

const ACTIONS = {
  join(pid, m, w) {
    if (w.p) return false;
    S.players[pid] = {
      name:
        String(m.name || "Cadet")
          .trim()
          .slice(0, MAX_NAME) || "Cadet",
      team: null,
      role: null,
    };
  },
  role(pid, m, w) {
    const allowed = S.phase === "lobby" || (m.role === "crew" && !w.cap);
    if (!allowed || !["a", "b"].includes(m.team) || !["cap", "crew"].includes(m.role)) return false;
    if (m.role === "cap" && members(m.team, "cap").some(([id]) => id !== pid)) return false;
    Object.assign(w.p, { team: m.team, role: m.role });
    delete S.votes[pid];
  },
  pack(pid, m, w) {
    if (!w.host || S.phase !== "lobby" || !(m.v === "Mixed" || Object.hasOwn(packs(), m.v)))
      return false;
    S.pack = m.v;
  },
  timer(pid, m, w) {
    if (!w.host || S.phase !== "lobby" || ![0, 30, 60, 90].includes(+m.v)) return false;
    S.timer = +m.v;
  },
  twist(pid, m, w) {
    if (!w.host || S.phase !== "lobby" || !Object.hasOwn(TWISTS, m.v)) return false;
    S.twist = m.v;
  },
  reset(pid, m, w) {
    if (!w.host || S.phase !== "lobby") return false;
    Object.assign(S, { score: { a: 0, b: 0 }, round: 0 });
  },
  start(pid, m, w) {
    if (!w.host || S.phase !== "lobby" || !ready(S)) return false;
    startRound();
  },
  next(pid, m, w) {
    if (!w.host || S.phase !== "over") return false;
    startRound();
  },
  back(pid, m, w) {
    if (!w.host || S.phase === "lobby") return false;
    Object.assign(S, { phase: "lobby", dl: 0, late: false });
    Object.keys(S.players).forEach((id) => {
      if (!isOnline(id)) delete S.players[id];
    });
  },
  kick(pid, m, w) {
    if (!w.host || m.id === "host" || !S.players[m.id]) return false;
    const conn = conns[m.id];
    [S.players, S.votes, S.skipV, conns].forEach((table) => delete table[m.id]);
    if (conn) conn.close();
  },
  skip(pid, m, w) {
    if (!w.host || !["draft", "play"].includes(S.phase)) return false;
    if (S.phase === "draft") return skipTurn();
    endTurn();
    ev("turn", captainUp(), `Host skipped the turn. ${scoreLine()}`);
  },
  pick(pid, m, w) {
    if (S.phase !== "draft" || !w.turn || !w.cap) return false;
    doPick(idx(m));
  },
  clue(pid, m, w) {
    const word = String(m.w).trim();
    const onBoard = S.cards.some((c) => !c.r && c.w === word.toLowerCase());
    if (S.phase !== "play" || !w.turn || !w.cap || S.clue) return false;
    if (!/^[A-Za-z-]+$/.test(word) || onBoard) return false;
    const n = Math.max(1, Math.min(9, m.n | 0));
    Object.assign(S, { clue: { w: word.slice(0, 24), n }, left: n + 1, used: 0, votes: {} });
    armTimer(3);
    ev("turn", `Clue: ${S.clue.w} ×${n}`, `${TN[S.turn]} crew, vote together`);
  },
  vote(pid, m, w) {
    const i = idx(m);
    const card = S.cards[i];
    if (!crewTurn(w) || !card || card.r) return false;
    const marks = S.votes[pid] || [];
    S.votes[pid] = marks.includes(i) ? marks.filter((x) => x !== i) : [...marks, i];
  },
  lock(pid, m, w) {
    const i = idx(m);
    const card = S.cards[i];
    const marked = (S.votes[pid] || []).includes(i);
    if (!crewTurn(w) || !card || card.r || !marked) return false;
    doGuess(i);
  },
  end(pid, m, w) {
    if (!crewTurn(w) || !S.used) return false;
    endTurn();
    ev("turn", captainUp(), scoreLine());
  },
  skipvote(pid, m, w) {
    const opposing = other(S.turn);
    if (!S.late || !["draft", "play"].includes(S.phase) || w.p.team !== opposing) return false;
    if (S.skipV[pid]) delete S.skipV[pid];
    else S.skipV[pid] = 1;
    const count = Object.keys(S.skipV).filter(
      (id) => S.players[id] && S.players[id].team === opposing,
    ).length;
    if (majority(count, opposing)) skipTurn();
  },
};

function act(pid, m) {
  if (!m || typeof m !== "object" || !Object.hasOwn(ACTIONS, m.t)) return;
  const w = who(pid);
  const handler = ACTIONS[m.t];
  if (!w.p && m.t !== "join") return;
  if (handler(pid, m, w) !== false) broadcast();
}

function viewFor(pid) {
  const sees = (S.players[pid] && S.players[pid].role === "cap") || S.phase === "over";
  return {
    ...S,
    skipN: onlineCount(other(S.turn)),
    rem: S.dl ? Math.max(0, S.dl - Date.now()) : 0,
    tot: S.dlT,
    cards: S.cards.map((c) => ({ w: c.w, r: c.r, o: c.r || sees ? c.o : null })),
  };
}
