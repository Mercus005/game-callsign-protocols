const PING_MS = 4000;
const DEAD_MS = 25000;
let peer;
let hc = null;
let isHost = false;
let hostHeard = 0;
const conns = {};
const lastHeard = {};
const me = { id: null, name: "" };
let linking = false;

// STUN alone fails on many home/mobile networks, so we also load TURN relay servers (see js/config.js).
async function loadIce() {
  const servers = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    ...(NET_CONFIG.iceServers || []),
  ];
  if (NET_CONFIG.turnApiUrl) {
    try {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 4000);
      const res = await fetch(NET_CONFIG.turnApiUrl, { signal: ctl.signal });
      clearTimeout(timer);
      const list = res.ok ? await res.json() : null;
      if (Array.isArray(list)) servers.push(...list);
    } catch (_) {}
  }
  return { config: { iceServers: servers } };
}

function setView(view) {
  V = view;
  dl = view.rem ? Date.now() + view.rem : 0;
  render();
}

function broadcast() {
  Object.entries(conns).forEach(([id, c]) => {
    if (c.open && S.players[id]) c.send({ t: "s", s: viewFor(id) });
  });
  setView(viewFor("host"));
}

const send = (m) => (isHost ? act("host", m) : hc && hc.open && hc.send(m));

function dropConn(id) {
  const conn = conns[id];
  if (!conn) return;
  delete conns[id];
  delete lastHeard[id];
  conn.close();
  if (S.phase === "lobby") delete S.players[id];
  delete S.votes[id];
  delete S.skipV[id];
  broadcast();
}

function leaveRoom(message) {
  const closing = peer;
  if (isHost) Object.values(conns).forEach((c) => c.open && c.send({ t: "bye" }));
  else if (hc && hc.open) hc.send({ t: "leave" });
  setTimeout(() => closing && closing.destroy(), 300);
  Object.keys(conns).forEach((id) => delete conns[id]);
  peer = hc = S = V = null;
  isHost = false;
  dl = 0;
  lastEv = null;
  me.id = null;
  render();
  if (message) toast(message);
}

function keepAlive() {
  const now = Date.now();
  if (isHost) {
    Object.entries(conns).forEach(([id, c]) => {
      if (now - lastHeard[id] > DEAD_MS) return dropConn(id);
      if (c.open) c.send({ t: "ping" });
    });
  } else if (hc && hc.open) {
    hc.send({ t: "ping" });
    if (now - hostHeard > DEAD_MS) leaveRoom("Lost contact with the host.");
  }
}
setInterval(keepAlive, PING_MS);

function hostRoom() {
  if (linking) return;
  linking = true;
  isHost = true;
  S = fresh();
  me.id = "host";
  const code = Array.from({ length: 4 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ"[rnd(24)]).join("");
  loadIce().then((opts) => {
    linking = false;
    if (S && isHost) startHost(code, opts);
  });
}

function startHost(code, opts) {
  peer = new Peer("callsign-" + code, opts);
  peer.on("open", () => {
    S.code = code;
    act("host", { t: "join", name: me.name });
  });
  peer.on("error", (e) => {
    if (e.type !== "unavailable-id") {
      if (!S.code) {
        peer.destroy();
        peer = S = null;
        isHost = false;
        me.id = null;
      }
      return toast("Link failed: " + e.type);
    }
    peer.destroy();
    hostRoom();
  });
  peer.on("disconnected", () => peer.reconnect());
  peer.on("connection", (c) => {
    // Refuse odd peer ids (they become object keys and HTML attributes) and absurd player counts.
    if (!validPeerId(c.peer) || Object.keys(conns).length >= 40) {
      try {
        c.close();
      } catch (_) {}
      return;
    }
    c.on("open", () => {
      conns[c.peer] = c;
      lastHeard[c.peer] = Date.now();
    });
    c.on("data", (m) => {
      lastHeard[c.peer] = Date.now();
      if (!m || typeof m !== "object") return;
      if (m.t === "leave") return dropConn(c.peer);
      act(c.peer, m);
    });
    c.on("close", () => dropConn(c.peer));
  });
}

function joinRoom(code) {
  if (linking) return;
  linking = true;
  loadIce().then((opts) => {
    linking = false;
    startJoin(code, opts);
  });
}

function startJoin(code, opts) {
  const mine = (peer = new Peer(undefined, opts));
  peer.on("open", (id) => {
    me.id = id;
    const conn = peer.connect("callsign-" + code, { reliable: true });
    hc = conn;
    setTimeout(() => {
      if (peer === mine && hc === conn && !conn.open && !V) {
        mine.destroy();
        peer = hc = null;
        me.id = null;
        toast("Could not reach the host. Check the code, or try again.");
      }
    }, 20000);
    conn.on("open", () => {
      hostHeard = Date.now();
      conn.send({ t: "join", name: me.name });
    });
    conn.on("data", (m) => {
      hostHeard = Date.now();
      if (!m || typeof m !== "object") return;
      if (m.t === "s") {
        const view = sanitizeView(m.s);
        if (view) setView(view);
      }
      if (m.t === "bye") leaveRoom("The host closed the room.");
    });
    conn.on("close", () => hc === conn && leaveRoom("Disconnected from the room."));
  });
  peer.on("error", (e) => {
    if (!V) {
      peer.destroy();
      peer = hc = null;
      me.id = null;
    }
    toast(e.type === "peer-unavailable" ? "No room with that code." : "Link failed: " + e.type);
  });
}
