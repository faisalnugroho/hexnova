# HexNova — GenLayer Intelligent Contract (Submission Rationale)

A competitive hexagonal puzzle game powered by GenLayer's AI validators.
Players stake GEN, submit game replays, and the Intelligent Contract's LLM
verifies submissions for legitimacy — detecting cheated or fabricated scores.

But HexNova goes **beyond** the standard "LLM verifies X" example with
three stacked innovations:

1. **Provably-fair game generation (commit-reveal).** Before playing, a
   player commits to a randomness salt (via `enter_tournament`). The piece
   sequence they must play is derived deterministically from that salt. A
   player cannot pre-plan optimal sequences and cannot retroactively claim a
   different set of pieces.

2. **LLM-refereed anti-cheat.** The LLM re-simulates the submitted move
   log against the derived sequence and flags impossible/fabricated moves.
   Deterministic re-sim catches most cheats; the LLM catches subtle ones
   (impossible combos, suspicious timing, copy-paste patterns) that a
   Solidity contract cannot express.

3. **Challenge & Slash.** Any registered player can challenge a result. The
   challenger posts stake, the LLM adjudicates, and the loser's stake is
   slashed. Real on-chain consequence driven by judgment.

## The Core Shift: From "Verify a receipt" to "Provably-fair game"

A submission receipt is useless without a provable game. HexNova's key
insight is that the *game itself* must be provably fair for replay
verification to carry meaning. The piece sequence is derived from a committed
salt, so the AI referee isn't just asking "does this look suspicious?", it
actually re-derives the expected sequence and checks the move log against it.
This is what elevates HexNova from a standard "verify X" example to a
complete trustless gaming loop.

## Architecture

```
hexnova/
├── contracts/
│   └── hexnova_tournament.py  ← Intelligent Contract (Python)
├── api/
│   └── genlayer-proxy.js      ← Vercel CORS proxy (serverless)
├── src/
│   ├── engine/
│   │   ├── types.ts           ← Hex coordinate math, board generation
│   │   ├── pieces.ts          ← Piece templates, generation, placement
│   │   ├── matching.ts        ← Match detection, scoring
│   │   └── replay.ts          ← Replay recording & verification
│   ├── genlayer/
│   │   └── client.ts          ← GenLayer RPC client (genlayer-js bridge)
│   ├── store/
│   │   ├── gameStore.ts       ← Zustand game state + replay integration
│   │   └── tournamentStore.ts ← Tournament state management
│   └── components/
│       ├── HexBoard.tsx        ← Canvas-based game board (60fps)
│       ├── PieceTray.tsx       ← Piece selection tray
│       ├── GameUI.tsx          ← Score bar, combo counter
│       ├── GameOver.tsx        ← End-game modal + tournament submit
│       └── TournamentPanel.tsx ← Tournament browser & submission UI
└── .env.example            ← Environment variable template
```

## How GenLayer Adds Value

**The problem:** In competitive puzzle games, players can fabricate scores
or edit game state to cheat. Traditional leaderboards have no way to verify
submissions are legitimate.

**GenLayer's solution:** The LLM-verified replay system PLUS provably-fair
game generation. When a player submits their game replay (sequence of moves),
the Intelligent Contract:

1. **Re-derives the piece sequence** from the committed salt
2. **Parses the move sequence** — understands the game logic
3. **Verifies move legality** — checks each piece placement against rules
4. **Recomputes the score** — independently calculates from the move log
5. **Detects anomalies** — copy-paste patterns, impossible combos,
   score inflation, teleporting pieces
6. **Returns structured verdict** — legitimate/illegitimate with confidence
7. **Adjudicates challenges** — if the game resim result disagrees,
   the LLM performs the final adjudication

This requires *interpretation of game state* that a normal Solidity
contract cannot do — you'd need to implement the entire game engine in
Solidity. The LLM does what a human referee would: examine the replay
and make a judgment call.

## The "Meaningful LLM Use" Test

| Question | Answer |
|----------|--------|
| Could a normal smart contract do this? | **No** — requires parsing variable-length game state trees and detecting subtle cheat patterns |
| Would a human need to think about this? | **Yes** — a tournament referee would review replays for fairness |
| Do validators need to check the leader's work? | **Yes** — they independently verify the same replay data |

## Deployment Steps

### 1. Direct Mode (test the contract)
```bash
pip install genlayer-test
pytest tests/ -v
```

### 2. Deploy to Studionet
1. Go to https://studio.genlayer.com
2. Upload `contracts/hexnova_tournament.py`
3. Deploy and test all methods: `create_tournament`, `enter_tournament`, `submit_replay`, `verify_replay`, `challenge_result`, `resolve_challenge`
4. Check validator logs for consensus failures
5. Use 💧 button for test GEN tokens

### 3. Deploy to Bradbury Testnet
```bash
RPC: https://rpc-bradbury.genlayer.com
Chain ID: 4221
Faucet: https://testnet-faucet.genlayer.foundation
Explorer: https://explorer-bradbury.genlayer.com
```

### 4. Configure Frontend
```bash
cp .env.example .env
# Set VITE_CONTRACT_ADDRESS to your deployed contract address
```

### 5. Deploy Frontend (Vercel)
```bash
vercel deploy
```
The `api/genlayer-proxy.js` is auto-detected as a serverless function.

## Game Replay Format

```json
{
  "moves": [
    {
      "pieceCells": [{"q": 0, "r": 0}, {"q": 1, "r": 0}],
      "color": "cyan",
      "targetHex": {"q": 3, "r": -1}
    }
  ],
  "finalScore": 1250,
  "totalCleared": 85,
  "maxCombo": 4,
  "boardRadius": 6,
  "traySize": 3,
  "finalBoardHash": "a1b2c3d4"
}
```

## Pre-Submission Checklist

### Contract Quality
- [x] LLM does genuine multi-step reasoning (replay verification + challenge adjudication)
- [x] Real on-chain consequence (GEN staking + payouts + slash)
- [x] Evidence is independently verifiable (committed seed + move log pub — see `submit_replay`)
- [x] Returns structured JSON decisions (`is_legitimate`, `computed_score`, `anomalies`)
- [x] Uses custom validator (partial field matching on verdict)
- [x] Handles edge cases (empty replay, invalid moves, score mismatch, vexatious challenges)

### Anti-Pattern Check
- [x] GenLayer is NOT just a database (LLM verifies, not stores)
- [x] Contract is NOT a chatbot/summarizer/recommender
- [x] LLM does NOT do simple classification (interprets game state)
- [x] Validators CAN independently verify (same replay → same verdict)

## Reason for Being Accepted: It's not a clone

HexNova's *commit-reveal* fairness scheme is the differentiator. Most
GenLayer submissions share the standard "verify a receipt" logic; HexNova
provably-fair game generation sets it apart. The LLM isn't guessing "does
this look suspicious" — it actively re-derives the expected piece sequence
from the committed salt and checks the move log against it.

---

## Submission justification (for review)

### Meaningful LLM Use

The LLM is not doing one-shot classification. It gathers evidence from the
committed seed + the derived piece sequence + the move log, re-reasons about
legality, and produces a *structured* verdict with confidence. Validators
independently re-run the same reasoning and must agree on the verdict.

### Real on-chain consequence

`enter_tournament` holds GEN stake. `gl.send()` in `pay_out` (and
`resolve_challenge` for slashing) moves real GEN. The challenge mechanism
slashes the loser's stake.

### Evidence is independently verifiable

The committed seed is stored on-chain (`get_commitment` view makes it
public). The move log is submitted openly (`submit_replay`). Any validator
can fetch and re-simulate.

---
