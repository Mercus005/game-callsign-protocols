const WORDS = {
  Cosmos:
    "comet,nebula,orbit,quasar,pulsar,eclipse,meteor,galaxy,void,rocket,lander,probe,airlock,thruster,satellite,telescope,rover,crater,asteroid,gravity,warp,hull,cargo,beacon,solar,lunar,plasma,station,capsule,booster,dock,flare,aurora,horizon,relay,sensor,reactor,drone,saturn,mars,europa,titan,apollo,voyager,hubble,cassini",
  Earthside:
    "anchor,bridge,candle,castle,desert,engine,forest,garden,harbor,island,jungle,kettle,ladder,market,needle,ocean,piano,quarter,river,saddle,tunnel,umbrella,village,window,yacht,zebra,bottle,button,camera,diamond,feather,glove,hammer,igloo,jacket,knight,lemon,mirror,nurse,onion,pirate,rabbit,spider,tiger,violin,whale,wizard,pepper",
  Signals:
    "agent,battery,bolt,cable,chip,code,cipher,crown,dragon,echo,fire,ghost,gold,ice,key,laser,magnet,mask,pulse,robot,shadow,signal,spy,storm,switch,tower,virus,wave,wire,vault,radar,static,orbit,trace",
};

let custom = {};
try {
  custom = JSON.parse(localStorage.csp || "{}");
} catch (_) {}
const packs = () => ({ ...WORDS, ...custom });
const parseWords = (t) => [
  ...new Set(
    String(t)
      .split(/[\n,;]+/)
      .map((w) => w.trim().toLowerCase().replace(/\s+/g, " "))
      .filter((w) => w && w.length <= 20),
  ),
];
function addPack(name, words) {
  name = String(name).trim().slice(0, 24);
  const w = parseWords(Array.isArray(words) ? words.join(",") : words);
  if (!name) return "Give the pack a name.";
  if (name === "Mixed" || WORDS[name]) return "That name is taken by a built-in pack.";
  if (w.length < 25) return '"' + name + '" needs at least 25 unique words (has ' + w.length + ").";
  custom[name] = w.join(",");
  return "";
}
function savePacks() {
  try {
    localStorage.csp = JSON.stringify(custom);
  } catch (_) {
    toast("Could not store packs on this device.");
  }
}
