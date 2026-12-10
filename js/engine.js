const TN = { a: "Ion", b: "Nova" };
const BOARD_SIZE = 25;
const DRAFT_PICKS = 17;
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
const guessesText = (n) => (n > 9 ? "Unlimited guesses" : `${n} guess${n === 1 ? "" : "es"} left`);
const captainUp = () => `${TN[S.turn]} Captain is up`;

const fresh = () => ({
  phase: "lobby",
  code: "",
  players: {},
  pack: "Mixed",
  timer: 0,
  cards: [],
  first: "a",
  turn: "a",
  pick: 0,
  clue: null,
  left: 0,
  votes: {},
  dec: {},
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
  S.ev = { id: S.ev.id + 1, k: kind, t: title, s: sub };
  S.log = [...S.log, { t: title, s: sub }].slice(-40);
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
  const first = Math.random() < 0.5 ? "a" : "b";
  Object.assign(S, {
    cards: shuffle(pool)
      .slice(0, BOARD_SIZE)
      .map((w) => ({ w, o: null, r: false })),
    first,
    turn: first,
    pick: 0,
    clue: null,
    left: 0,
    win: null,
    msg: "",
    phase: "draft",
    votes: {},
    log: [],
    round: S.round + 1,
  });
  ev("draft", "Draft phase", `${TN[first]} Captain picks first`);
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

function endTurn() {
  Object.assign(S, { turn: other(S.turn), clue: null, left: 0, votes: {}, dec: {} });
  armTimer(2);
}

function finish(team, message) {
  Object.assign(S, { phase: "over", win: team, msg: message, dl: 0, late: false });
  S.score[team]++;
  ev("over", `${TN[team]} wins round ${S.round}`, message || "Every target found.");
}

function doGuess(i) {
  const card = S.cards[i];
  if (!card || card.r) return;
  card.r = true;
  S.votes = {};
  if (card.o === "x") return finish(other(S.turn), `${TN[S.turn]} crew flew into the black hole.`);
  if (!remaining("a")) return finish("a", "");
  if (!remaining("b")) return finish("b", "");
  if (card.o !== S.turn) {
    endTurn();
    const title = card.o === "n" ? "Lost in the dust" : `${TN[card.o]} scores a word`;
    return ev("bad", title, `${captainUp()}. ${scoreLine()}`);
  }
  if (--S.left > 0) return ev("ok", "Target locked", `${scoreLine()}. ${guessesText(S.left)}`);
  S.dec = {};
  ev("ok", "Clue complete", `${scoreLine()}. Pass the turn or risk another guess`);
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

const tally = (votes, team) => {
  const counts = {};
  Object.entries(votes).forEach(([id, v]) => {
    if (S.players[id] && S.players[id].team === team) counts[v] = (counts[v] || 0) + 1;
  });
  return counts;
};

const who = (pid) => {
  const p = S.players[pid];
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
    S.players[pid] = { name: String(m.name || "Cadet").slice(0, 16), team: null, role: null };
  },
  role(pid, m, w) {
    const allowed = S.phase === "lobby" || (m.role === "crew" && !w.cap);
    if (!allowed || !["a", "b"].includes(m.team) || !["cap", "crew"].includes(m.role)) return false;
    if (m.role === "cap" && members(m.team, "cap").some(([id]) => id !== pid)) return false;
    Object.assign(w.p, { team: m.team, role: m.role });
  },
  pack(pid, m, w) {
    if (!w.host || S.phase !== "lobby" || !(m.v === "Mixed" || packs()[m.v])) return false;
    S.pack = m.v;
  },
  timer(pid, m, w) {
    if (!w.host || S.phase !== "lobby" || ![0, 30, 60, 90].includes(+m.v)) return false;
    S.timer = +m.v;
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
    if (!w.host || S.phase !== "play") return false;
    endTurn();
    ev("turn", captainUp(), `Host skipped the turn. ${scoreLine()}`);
  },
  pick(pid, m, w) {
    if (S.phase !== "draft" || !w.turn || !w.cap) return false;
    doPick(m.i);
  },
  clue(pid, m, w) {
    const word = String(m.w).trim();
    const onBoard = S.cards.some((c) => !c.r && c.w === word.toLowerCase());
    if (S.phase !== "play" || !w.turn || !w.cap || S.clue) return false;
    if (!/^[A-Za-z-]+$/.test(word) || onBoard) return false;
    const n = Math.max(0, Math.min(9, m.n | 0));
    Object.assign(S, { clue: { w: word.slice(0, 24), n }, left: n || 99, votes: {}, dec: {} });
    armTimer(3);
    ev("turn", `Clue: ${S.clue.w} ×${n || "∞"}`, `${TN[S.turn]} crew, vote together`);
  },
  vote(pid, m, w) {
    const card = S.cards[m.i];
    if (!crewTurn(w) || S.left <= 0 || !card || card.r) return false;
    if (S.votes[pid] === m.i) delete S.votes[pid];
    else S.votes[pid] = m.i;
  },
  lock(pid, m, w) {
    if (!crewTurn(w) || S.left <= 0) return false;
    const counts = tally(S.votes, S.turn);
    const lead = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
    if (lead === undefined || !majority(counts[lead], S.turn, "crew")) return false;
    doGuess(+lead);
  },
  decide(pid, m, w) {
    if (!crewTurn(w) || S.left !== 0 || !["pass", "risk"].includes(m.v)) return false;
    S.dec[pid] = m.v;
    const count = Object.keys(S.dec).filter(
      (id) => S.dec[id] === m.v && S.players[id] && S.players[id].team === S.turn,
    ).length;
    if (!majority(count, S.turn, "crew")) return;
    S.dec = {};
    if (m.v === "pass") {
      endTurn();
      ev("turn", captainUp(), `Turn passed. ${scoreLine()}`);
    } else {
      S.left = 1;
      ev("turn", "Risk taken", `One more guess. A miss ends the turn. ${scoreLine()}`);
    }
  },
  end(pid, m, w) {
    if (!crewTurn(w)) return false;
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
  const w = who(pid);
  const handler = ACTIONS[m.t];
  if (!handler || (!w.p && m.t !== "join")) return;
  if (handler(pid, m, w) !== false) broadcast();
}

function viewFor(pid) {
  const sees = (S.players[pid] && S.players[pid].role === "cap") || S.phase === "over";
  return {
    ...S,
    crewN: onlineCount(S.turn, "crew"),
    skipN: onlineCount(other(S.turn)),
    rem: S.dl ? Math.max(0, S.dl - Date.now()) : 0,
    tot: S.dlT,
    cards: S.cards.map((c) => ({ w: c.w, r: c.r, o: c.r || sees ? c.o : null })),
  };
}
