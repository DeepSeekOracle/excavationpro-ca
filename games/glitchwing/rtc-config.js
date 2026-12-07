/* Optional WebRTC relay config, loaded before the game modules.

   The browser build runs on public STUN only, which connects most players. Strict/carrier NATs need a
   TURN relay; drop one in here and the game picks it up with no code change:

     window.GLITCHWING_TURN = {
       urls: 'turn:relay.example.com:3478',
       username: 'player',
       credential: 'secret'
     };

   or an array of such objects for several relays.

   WARNING: a browser TURN credential is visible to every player. Use short-lived credentials minted by
   a small token service, or a relay with per-session auth. The desktop/Steam build can inject the same
   object from desktop/turn.json (see desktop/README.md) without touching this file.

   Nothing is configured by default. */
window.GLITCHWING_TURN = window.GLITCHWING_TURN || null;
