const icon = (p) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const sndIcon = () =>
  icon(
    '<path d="M4 9v6h4l5 4V5L8 9z"/>' +
      (mute
        ? '<path d="M17 9l5 6M22 9l-5 6"/>'
        : '<path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>'),
  );
const ICON = {
  a: [
    '<circle cx="12" cy="12" r="2.5"/><ellipse cx="12" cy="12" rx="10" ry="4.5" transform="rotate(-30 12 12)"/>',
    '<circle cx="12" cy="12" r="2"/><path d="M7 7a7 7 0 0 0 0 10M17 7a7 7 0 0 1 0 10M4 4a11 11 0 0 0 0 16M20 4a11 11 0 0 1 0 16"/>',
    '<circle cx="12" cy="12" r="6"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>',
  ],
  b: [
    '<path d="M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z"/>',
    '<path d="M12 3v5M12 16v5M3 12h5M16 12h5M5.6 5.6l3.5 3.5M14.9 14.9l3.5 3.5M18.4 5.6l-3.5 3.5M9.1 14.9l-3.5 3.5"/>',
    '<path d="M12 3l7 9h-4v9H9v-9H5z"/>',
  ],
  n: ['<path d="M5 12h14"/>', '<circle cx="12" cy="12" r="5" stroke-dasharray="2 3"/>'],
  x: [
    '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5" fill="currentColor"/><path d="M3 12h3M18 12h3"/>',
  ],
};
function homeHTML() {
  return `<div class="home"><div class="hero"><div class="tag">Mission control / multiplayer</div><h1>Callsign<br>Protocols</h1><p>Ground Patrol to Rocky, question?</p></div><div><div class="panel"><label>Your callsign<input id="nm" maxlength="15" value="${esc(me.name)}" placeholder="Name"></label>
 <button class="btn go" data-a="host">Open a room</button>
 <div class="row"><input id="cd" maxlength="4" placeholder="Room code" autocapitalize="characters" value="${esc((new URLSearchParams(location.search).get("room") || "").toUpperCase().slice(0, 4))}"><button class="btn" data-a="join">Join room</button></div></div>
 <details class="panel"><summary>How to play</summary><p style="text-align:left">Each team has one Captain and a Crew. Captains take turns drafting 17 words from the board in secret: 9 for the team that goes first, 8 for the other. Then Captains give one-word clues plus a number. Crew members mark the words they like, and any one of them can lock a marked word in to flip it. A clue allows its number of guesses plus one bonus guess. The Crew must make at least one guess each turn and can stop after that. The host can switch on a rule twist in the lobby. Find all your team's words first, and avoid the black hole.</p></details></div></div>`;
}
function teamCol(t) {
  const ps = Object.entries(V.players).filter(([, p]) => p.team === t);
  const cap = ps.find(([, p]) => p.role === "cap"),
    crew = ps.filter(([, p]) => p.role === "crew");
  const nm = ([id, p]) =>
    `<li>${esc(p.name)}${id === me.id ? " (you)" : ""}${isHost && id !== me.id ? ` <button class="x" data-a="kick" data-id="${esc(id)}" data-tip="Remove this player" aria-label="Remove this player">${icon('<path d="M6 6l12 12M18 6L6 18"/>')}</button>` : ""}</li>`;
  return `<aside class="side ${t}"><div class="tag">Team ${TN[t]}</div><h3>Captain</h3>
 ${cap ? `<ul>${nm(cap)}</ul>` : `<button class="btn" data-a="role" data-t="${t}" data-r="cap" data-tip="Captains see the key and give clues">Take captain seat</button>`}
 <h3>Crew</h3><ul>${crew.map(nm).join("")}</ul>
 <button class="btn" data-a="role" data-t="${t}" data-r="crew" data-tip="Crew members guess words from the Captain's clues">Join crew</button></aside>`;
}
function packsHTML() {
  const list = Object.keys(custom)
    .map(
      (k) =>
        `<li class="row"><span>${esc(k)} (${custom[k].split(",").length})</span><button class="btn" data-a="editpack" data-k="${esc(k)}" data-tip="Load this pack into the editor">Edit</button><button class="btn" data-a="delpack" data-k="${esc(k)}" data-tip="Delete this pack">Delete</button></li>`,
    )
    .join("");
  return `<details class="panel" id="pm"${packsOpen ? " open" : ""}><summary data-tip="Create, import and export word packs">Custom packs</summary>
 <ul>${list || "<li>No custom packs yet.</li>"}</ul>
 <input id="pn" maxlength="24" placeholder="Pack name" value="${esc(form.name)}" title="Saving with an existing custom name replaces that pack">
 <textarea id="pw" rows="5" placeholder="At least 25 words, separated by commas or new lines">${esc(form.words)}</textarea>
 <div class="row"><button class="btn" data-a="savepack" data-tip="Save this pack on this device">Save pack</button><button class="btn" data-a="exppack" data-tip="Download your custom packs as a JSON file">Export</button><button class="btn" data-a="imppack" data-tip="Load packs from a JSON file">Import</button></div>
 <input type="file" id="pf" accept=".json,application/json" hidden></details>`;
}
function lobbyHTML() {
  const idle = Object.entries(V.players)
    .filter(([, p]) => !p.team)
    .map(([, p]) => esc(p.name))
    .join(", ");
  const opts = ["Mixed", ...Object.keys(packs())]
    .map((k) => `<option${k === V.pack ? " selected" : ""}>${esc(k)}</option>`)
    .join("");
  const hostUI = isHost
    ? `<div class="panel"><label>Word pack<select id="pk" title="Mixed combines every pack">${opts}</select></label>
 <label>Turn timer<select id="tm" title="Draft picks get this long, clues twice as long, guessing three times. When it runs out, the other team can vote to skip the turn (a skipped draft turn drafts a random word).">${[0, 30, 60, 90].map((v) => `<option value="${v}"${V.timer === v ? " selected" : ""}>${v ? v + "s base" : "Off"}</option>`).join("")}</select></label>
 <label>Twist<select id="tw" title="Optional rule twist">${Object.entries(TWISTS)
   .map(([v, [name]]) => `<option value="${v}"${V.twist === v ? " selected" : ""}>${name}</option>`)
   .join("")}</select></label>
 <p>${TWISTS[V.twist][1]}</p>
 <button class="btn go" data-a="start" data-tip="Deal the board and start the captains' draft"${ready(V) ? "" : " disabled"}>Launch round</button>
 <p>${["a", "b"].map((t) => (!has(V, t, "cap") ? TN[t] + " needs a Captain" : !has(V, t, "crew") ? TN[t] + " needs a Crew member" : "")).filter(Boolean)[0] || "All set. Launch when ready."}</p>${V.round ? '<button class="btn" data-a="reset" data-tip="Set both scores and the round counter back to zero">Reset scores</button>' : ""}</div>${packsHTML()}`
    : `<p>Waiting for the host to launch.</p>`;
  return `<div class="shell">${header("Hangar")}
 ${teamCol("a")}<main class="main"><div class="panel"><div class="tag">Room code</div><div class="code">${esc(V.code)}</div><div class="row"><button class="btn" data-a="copycode" data-tip="Copy just the 4-letter code">Copy code</button><button class="btn" data-a="copy" data-tip="Copy a link that fills in the code for your friends">Copy invite link</button></div></div>${idle ? `<p>Unassigned: ${idle}</p>` : ""}${hostUI}</main>${teamCol("b")}</div>`;
}

let seen = new Set(),
  seenRound = 0;

const header = (meta) => {
  const warn = V && V.build !== BUILD ? ' <b class="warn">version mismatch, hard refresh</b>' : "";
  const stop =
    isHost && V.phase !== "lobby"
      ? '<button class="btn leave" data-a="back" data-tip="End this game and return everyone to the lobby">Stop game</button>'
      : "";
  const leave = `<button class="btn leave" data-a="leave" data-tip="${isHost ? "Closes the room for everyone" : "Return to the home screen"}">${isHost ? "Close room" : "Leave"}</button>`;
  return `<header class="top"><span class="mark">CALLSIGN<b>/</b>PROTOCOLS</span><span class="meta">${meta} / v${BUILD}${warn}${stop}${leave}</span></header>`;
};
const roleLabel = (P) =>
  P.team ? `${TN[P.team]} ${P.role === "cap" ? "Captain" : "Crew"}` : "Observer";
const targetCount = (t) => (V.first === t ? 9 : 8);
const foundCount = (t) => V.cards.filter((c) => c.r && c.o === t).length;
const isActive = (t) => V.phase !== "over" && V.turn === t;

function sideHTML(t) {
  const names = (role) =>
    Object.entries(V.players)
      .filter(([, p]) => p.team === t && p.role === role)
      .map(([id, p]) => {
        const voted =
          V.phase === "play" && V.turn === t && role === "crew" && (V.votes[id] || []).length > 0;
        return `<li>${esc(p.name)}${id === me.id ? " <em>you</em>" : ""}${voted ? ' <b class="ok">VOTED</b>' : ""}</li>`;
      })
      .join("") || "<li>-</li>";
  const drafted = V.first === t ? Math.ceil(V.pick / 2) : Math.floor(V.pick / 2);
  const base =
    V.phase === "draft"
      ? `${drafted}/${targetCount(t)} drafted`
      : `${targetCount(t) - foundCount(t)} to find`;
  const shield =
    V.twist === "shield" && V.phase !== "draft"
      ? ` · shield ${V.shield[t] ? "ready" : "used"}`
      : "";
  const progress = base + shield;
  return `<div class="tag">Team ${TN[t]}${isActive(t) ? " / active" : ""}</div><div class="big" data-tip="Rounds won this session">${V.score[t]}</div><div class="rem" data-tip="Words this team still has to find">${progress}</div><div class="roster"><h3>Captain</h3><ul>${names("cap")}</ul><h3>Crew</h3><ul>${names("crew")}</ul></div>`;
}

function statusHTML() {
  if (V.phase === "draft")
    return `<strong>${TN[V.turn]} Captain</strong> is drafting. Pick ${V.pick + 1} of ${DRAFT_PICKS}.`;
  if (V.phase === "over")
    return `<strong>${TN[V.win]} wins round ${esc(V.round)}.</strong><br>${esc(V.msg)}`;
  if (!V.clue) return `<strong>${TN[V.turn]} Captain</strong> is composing a clue.`;
  const left = guessesText(V.left);
  return `<span class="pill ${V.turn}">${esc(V.clue.w)} ×${V.clue.n}</span><br>${left}`;
}

const timerHTML = () =>
  V.dl && V.phase !== "over"
    ? '<div class="timer" data-tip="Time left for this step"><i id="tb"></i><span id="tn"></span></div>'
    : "";

function cardTip(c, voters, P) {
  if (c.r) return "";
  if (c.o)
    return c.o === "x"
      ? "Black hole. Avoid it."
      : c.o === "n"
        ? "Neutral dust"
        : `${TN[c.o]} target`;
  const mine = P.team === V.turn;
  if (V.phase === "draft" && P.role === "cap" && mine) return "Draft this word for your crew";
  if (V.phase === "play" && V.clue && V.left > 0 && P.role === "crew" && mine)
    return (
      "Mark this word for your crew" + (voters.length ? `. Marked by: ${voters.join(", ")}` : "")
    );
  return "";
}

const voterTag = (names) =>
  names.slice(0, 2).join(", ") + (names.length > 2 ? ` +${names.length - 2}` : "");

function cardHTML(c, i, P) {
  const flip = c.r && !seen.has(i);
  if (c.r) seen.add(i);
  const voters = Object.entries(V.votes)
    .filter(([, marks]) => marks.includes(i))
    .map(([id]) => (V.players[id] ? V.players[id].name : ""));
  const mine = (V.votes[me.id] || []).includes(i) ? " mine" : "";
  const state = c.r ? `r ${c.o}${flip ? " flip" : ""}` : (c.o ? `hint ${c.o}` : "") + mine;
  const tip = cardTip(c, voters, P);
  const art = ICON[c.o] ? icon(ICON[c.o][i % ICON[c.o].length]) : "";
  const badge = voters.length ? `<i class="vote">${esc(voterTag(voters))}</i>` : "";
  return `<button class="card ${state}" data-i="${i}"${tip ? ` data-tip="${esc(tip)}"` : ""}${c.r ? " disabled" : ""}><span class="fr"><i class="ix">${String(i + 1).padStart(2, "0")}</i><span class="w">${esc(c.w)}</span>${badge}</span><span class="bk">${art}<span class="w">${esc(c.w)}</span></span></button>`;
}

function boardHTML(P) {
  if (seenRound !== V.round) {
    seenRound = V.round;
    seen = new Set(V.cards.flatMap((c, i) => (c.r ? [i] : [])));
  }
  return V.cards.map((c, i) => cardHTML(c, i, P)).join("");
}

const clueFormHTML = () =>
  `<div class="panel row"><input id="cw" placeholder="One-word clue" maxlength="24" autocomplete="off"><select id="cn" style="max-width:80px" title="How many words the clue links to. Your crew gets that many guesses plus one bonus guess.">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<option>${n}</option>`).join("")}</select><button class="btn go" data-a="clue" style="flex:1" data-tip="Send the clue to your crew">Transmit</button></div>`;

function voteHTML() {
  const locks = (V.votes[me.id] || [])
    .map(
      (i) =>
        `<button class="btn go" data-a="lock" data-card="${i}" data-tip="Reveal this word now. The rest of the crew does not need to agree">Lock in ${esc(V.cards[i].w)}</button>`,
    )
    .join("");
  const idle = '<button class="btn go" disabled>Lock in</button>';
  return `<p>Tap words to mark them for your crew. Marks stay until the turn ends. Any crew member can lock in one of their own marks.</p><div class="row locks">${locks || idle}<button class="btn" data-a="end"${V.used ? "" : " disabled"} data-tip="${V.used ? "Stop guessing and pass the turn" : "Make at least one guess first"}">End turn</button></div>`;
}

function toolHTML(P) {
  const mine = P.team === V.turn;
  if (V.phase === "draft") {
    if (P.role === "cap") return mine ? "<p>Tap a word to claim it for your crew.</p>" : "";
    return "<p>Captains are drafting their targets in secret.</p>";
  }
  if (V.phase === "over") {
    return isHost
      ? '<div class="row"><button class="btn go" data-a="next" data-tip="Deal a new board and redraft">Next round</button><button class="btn" data-a="back" data-tip="Return to the lobby to change teams or packs">Back to hangar</button></div>'
      : "<p>Waiting for the host.</p>";
  }
  if (!V.clue) return P.role === "cap" && mine ? clueFormHTML() : "";
  if (P.role === "crew" && mine) return voteHTML();
  return "";
}

function lateHTML(P) {
  if (!V.late || !["draft", "play"].includes(V.phase)) return "";
  if (!P.team || P.team === V.turn)
    return `<p>Time is up for ${TN[V.turn]}. ${TN[other(V.turn)]} is voting on whether to skip.</p>`;
  const votes = V.skipV || {};
  return `<div class="panel"><p>Time is up for ${TN[V.turn]}. Vote to skip their turn. ${Object.keys(votes).length}/${V.skipN} voted.</p><button class="btn go" data-a="skipvote" data-tip="The turn is skipped once most of your team agrees">${votes[me.id] ? "Withdraw skip vote" : "Vote to skip"}</button></div>`;
}

function controlsHTML(P) {
  const host =
    isHost && V.phase !== "over"
      ? `<details class="panel" id="hc"${hostOpen ? " open" : ""}><summary data-tip="Moderation tools">Host controls</summary><div class="row"><button class="btn" data-a="skip" data-tip="Pass the turn, or auto-pick a word during the draft">Skip turn</button><button class="btn" data-a="back" data-tip="Abandon this round and return to the lobby">End round</button></div></details>`
      : "";
  const join = P.team
    ? ""
    : '<div class="row"><button class="btn" data-a="role" data-t="a" data-r="crew">Join Ion crew</button><button class="btn" data-a="role" data-t="b" data-r="crew">Join Nova crew</button></div>';
  return host + join;
}

const logHTML = () =>
  `<aside class="logcol"><h3>Transmission log</h3><ul class="log">${V.log
    .slice()
    .reverse()
    .map((l) => `<li><b>${esc(l.t)}</b>${esc(l.s)}</li>`)
    .join("")}</ul></aside>`;

function gameHTML() {
  const P = V.players[me.id] || {};
  return `<div class="shell">${header(`Room ${esc(V.code)} / Round ${esc(V.round)} / ${roleLabel(P)}${V.twist !== "none" ? ` / ${TWISTS[V.twist][0]}` : ""}`)}
 <aside class="teams"><section class="side a${isActive("a") ? " on" : ""}">${sideHTML("a")}</section><section class="side b${isActive("b") ? " on" : ""}">${sideHTML("b")}</section></aside>
 <main class="main"><div class="status">${statusHTML()}</div>${timerHTML()}<div class="board">${boardHTML(P)}</div><div class="tool">${lateHTML(P)}${toolHTML(P)}${controlsHTML(P)}</div></main>
 ${logHTML()}</div>`;
}
