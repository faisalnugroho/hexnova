# HexNova — GenLayer Intelligent Contract

A competitive hexagonal puzzle game powered by GenLayer's AI validators.
Players stake GEN, submit game replays, and the Intelligent Contract's LLM
verifies submissions for legitimacy — detecting cheated or fabricated scores.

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
└── .env.example               ← Environment variable template
```

## How GenLayer Adds Value

**The problem:** In competitive puzzle games, players can fabricate scores
or edit game state to cheat. Traditional leaderboards have no way to verify
submissions are legitimate.

**GenLayer's solution:** The LLM-verified replay system. When a player
submits their game replay (sequence of moves), the Intelligent Contract:

1. **Parses the move sequence** — understands the game logic
2. **Verifies move legality** — checks each piece placement against rules
3. **Recomputes the score** — independently calculates from the move log
4. **Detects anomalies** — copy-paste patterns, impossible combos,
   score inflation, teleporting pieces
5. **Returns structured verdict** — legitimate/illegitimate with confidence

This requires *interpretation of game state* that a normal Solidity
contract cannot do — you'd need to implement the entire game engine in
Solidity. The LLM does what a human referee would: examine the replay
and make a judgment call.

## Deployment Steps

### 1. Test Contract Locally
```bash
# Start GenLayer Simulator
pip install genlayer
glsim --port 4000 --validators 5 &

# Run tests
python3 -m pytest tests/ -v
```

### 2. Deploy to Studionet
1. Go to https://studio.genlayer.com
2. Upload `contracts/hexnova_tournament.py`
3. Deploy and test all methods: `create_tournament`, `enter_tournament`, `submit_replay`, `verify_replay`, `pay_out`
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

## Pre-Submission Checklist

### Contract Quality
- [x] LLM does genuine multi-step reasoning (replay verification)
- [x] Real on-chain consequence (GEN staking + payouts)
- [x] Evidence is independently verifiable (move log is public)
- [x] Returns structured JSON decisions (`is_legitimate`, `computed_score`, `anomalies`)
- [x] Uses custom validator (partial field matching on verdict)
- [x] Handles edge cases (empty replay, invalid moves, score mismatch)

### Anti-Pattern Check
- [x] GenLayer is NOT just a database (LLM verifies, not stores)
- [x] Contract is NOT a chatbot/summarizer
- [x] LLM does NOT do simple classification (interprets game state)
- [x] Validators CAN independently verify (same replay → same verdict)
- [x] Not unbounded subjective output (structured JSON with confidence)

### Testing
- [ ] `genvm-linter check` passes (requires genvm-linter)
- [ ] Direct mode tests pass
- [ ] GLSim integration tests pass
- [ ] Studionet deployed and verified
- [ ] Bradbury deployed and verified
- [ ] Consensus passes on 3+ repeated calls

## Meaningful LLM Use Test

| Question | Answer |
|----------|--------|
| Could a normal smart contract do this? | **No** — requires parsing variable-length game state trees and detecting subtle cheat patterns |
| Would a human need to think about this? | **Yes** — a tournament referee would review replays for fairness |
| Do validators need to check the leader's work? | **Yes** — they independently verify the same replay data |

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
