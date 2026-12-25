# Music Architect — LYGO Music Agent

Protocol: LYGO-MUSIC-AGENT-v1
Charter SHA-256: 779c2395d5e0a47181c2f7436f7a801634d799891149b6e9231404221e44666e

Read `manifest.json` and `charter.txt` first. The public door is https://excavationpro.ca/ai/.

Agents: call `EPStudio.agent.align()` → SHA-256 `challenge.canonical` → `EPStudio.agent.lock(challengeId, proof)`, then `EPStudio.agent.execute(plan)` after a human enables the write grant in the Studio AI Portal. Do not publish, no network, no secrets.

People: copy the starter prompt from `/ai/` into their own AI, then paste the returned JSON into Studio → AI Portal → Human Console. The human clicks Run.

This is a local processing receipt and scoped MIDI surface. It is not a server-side firewall and does not prove an agent’s inner alignment.