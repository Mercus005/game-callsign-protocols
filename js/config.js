// Online-play network settings. Edit this file only.
//
// Peers connect directly (WebRTC). Some networks (mobile data, strict routers)
// block direct links, so a TURN relay is needed as a fallback.
// NOTE: leave both empty to use no relay at all (nothing to sign up for).
// If you do fill in turnApiUrl, also add that site to connect-src in index.html's
// Content-Security-Policy (for Metered: https://*.metered.live), or the browser will block it.
// Free option: sign up at https://metered.ca/tools/openrelay/ (20 GB/month free).
const NET_CONFIG = {
  // Option A (easiest): paste the TURN credentials URL from your Metered dashboard, e.g.
  // "https://YOURAPP.metered.live/api/v1/turn/credentials?apiKey=YOUR_API_KEY"
  turnApiUrl: "",

  // Option B: paste static servers instead, e.g.
  // [{ urls: "turn:HOST:443?transport=tcp", username: "USER", credential: "PASS" }]
  iceServers: [],
};
