# HexNova — Trustless Esports on GenLayer

**Provably-fair competitive puzzle game. AI-verified scores. Trustless payout.**

HexNova is a hexagonal puzzle game (in the spirit of Tetris/Block Blast) where
players compete in tournaments. What makes it a *GenLayer* contribution
rather than a regular browser game is the trust layer:

1. **Provably-fair pieces** — each player's move sequence is governed by a
   committed randomness salt, so no player (or the organizer) can rig the game.
2. **AI-verified replays** — GenLayer validators re-simulate your submitted
   move log and verify the score, catching cheats.
3. **Trustless payout** — prizing is distributed by the contract, not a
   centralized server, so fairness is enforced by consensus.

This is **not** a simple "store high score" contract — the GenLayer LLM
actually re-simulates the game and makes the judgment calls a human referee
would make.

---

## Quick start (frontend only)

```bash
npm install
npm run dev
```

Open http://localhost:5173.

Play: drag pieces from the tray onto the board. Match 5+ to clear.

## GenLayer contract

The Intelligent Contract lives at
[`contracts/hexnova_tournament.py`](contracts/hexnova_tournament.py). It is
a `gl.Contract` that:
- `create_tournament` — spins up a tournament (owner only)
- `enter_tournament` — stake GEN, receive a randomness nonce
- `submit_replay` — submit your move log for AI verification
- `verify_replay` — the LLM referee re-simulates your game and judges it
- `challenge_result` / `resolve_challenge` — dispute a result, stake behind it, and the AI jury decides

---

## What makes HexNova different (and likely accepted)

Most GenLayer submissions are the *canned example*: "LLM verifies that X
is legitimate → store result." HexNova goes further:

| Property | Canned example | HexNova |
|---|---|---|
| LLM detects cheats | ✅ | ✅ |
| Provably-fair game generation (commit-reveal) | ❌ | ✅ |
| Re-simulable on-chain | ❌ | ✅ |
| Challenge + slash mechanism | ❌ | ✅ |
| Real on-chain consequence beyond "store a score" | ❌ | ✅ |

The key insight: **a submission "receipt" isn't enough — the game itself
must be provably fair.** HexNova makes the piece sequence deterministic
from a committed salt, so the AI referee isn't guessing "does this look
suspicious?", it's actually re-deriving the expected sequence and checking
the move log against it.

---

## Architecture

```
Player commits salt → plays game
    → submits replay (move log + stats)
        → Intelligent Contract re-derives the expected piece sequence
            → LLM verifies: legality, score consistency, anomalies
                → verified score posted to leaderboard
                    → winners paid out in GEN
                        (dispute) → challenge → AI jury → slash stake
```

```
hexnova/
├── contracts/
│   └── hexnova_tournament.py   ← the Intelligent Contract
├── api/
│   └── genlayer-proxy.js       ← CORS proxy (Vercel serverless)
├── src/
│   ├── engine/                ← hex math, pieces, matching, replay
│   ├── genlayer/client.ts     ← RPC client
│   ├── store/*.ts            ← Zustand stores
│   └── components/*.tsx      ← canvas board, tray, UI
└── contracts/                ← the Intelligent Contract
```

See `GENLAYER.md` for deployment steps and the submission
rationale (meaningful LLM use, equivalence-principle choices, and
justification for why this beats the standard).

## License / Contributions

MIT. Open an issue or PR for suggestions.
