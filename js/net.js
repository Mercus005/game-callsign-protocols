let peer;
let hc = null;
let isHost = false;
const conns = {};
const me = { id: null, name: "" };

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

function hostRoom() {
  isHost = true;
  S = fresh();
  me.id = "host";
  const code = Array.from({ length: 4 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ"[rnd(24)]).join("");
  peer = new Peer("callsign-" + code);
  peer.on("open", () => {
    S.code = code;
    act("host", { t: "join", name: me.name });
  });
  peer.on("error", (e) => {
    if (e.type !== "unavailable-id") return toast("Link failed: " + e.type);
    peer.destroy();
    hostRoom();
  });
  peer.on("disconnected", () => peer.reconnect());
  peer.on("connection", (c) => {
    c.on("open", () => (conns[c.peer] = c));
    c.on("data", (m) => act(c.peer, m));
    c.on("close", () => {
      delete conns[c.peer];
      if (S.phase !== "lobby") return;
      delete S.players[c.peer];
      broadcast();
    });
  });
}

function joinRoom(code) {
  peer = new Peer();
  peer.on("open", (id) => {
    me.id = id;
    hc = peer.connect("callsign-" + code, { reliable: true });
    hc.on("open", () => hc.send({ t: "join", name: me.name }));
    hc.on("data", (m) => m.t === "s" && setView(m.s));
    hc.on("close", () => {
      V = null;
      render();
      toast("Disconnected from the room.");
    });
  });
  peer.on("error", (e) =>
    toast(e.type === "peer-unavailable" ? "No room with that code." : "Link failed: " + e.type),
  );
}
