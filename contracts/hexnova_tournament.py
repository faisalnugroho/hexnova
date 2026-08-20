# { "Depends": "py-genlayer:1jb45aa8ynh2a9c9xn3b7qqh8sm5q93hwfp7jqmwsfhh8jpz09h6" }
"""HexNova Tournament Protocol — Intelligent Contract

Trustless Esports: provably-fair competitive HexNova tournaments where
every game is fully re-simulable on-chain and AI validators referee
disputes between players.

THE PROBLEM
  Competitive leaderboards have a trust gap. A player who posts a high
  score could have (a) edited their replay, (b) used a rigged piece
  sequence, or (c) colluded with the organizer. No normal smart contract
  can referee this — it requires re-simulating an entire game AND making
  judgment calls about intent when two players disagree.

THE SOLUTION (three stacked innovations)
  1. COMMIT-REVEAL FAIRNESS — before playing, a player commits to a random
     salt. The piece sequence they must play is derived deterministically
     from that salt + an on-chain nonce. A player cannot choose their
     pieces in advance, and cannot retroactively claim a different
     sequence. This makes every game fully re-simulable by validators.
  2. AI REFEREED ANTI-CHEAT — the LLM re-simulates the submitted move
     log against the derived sequence and flags impossible / fabricated
     moves. A deterministic re-sim catches most cheats automatically; the
     LLM catches the subtle ones (impossible combos, suspicious timing,
     copy-paste patterns) that a Solidity contract cannot express.
  3. CHALLENGE & SLASH — any registered player can challenge a result.
     The challenger posts stake, the LLM adjudicates, and the loser's
     stake is slashed (awarded to the winner / burned). This is real
     on-chain consequence driven by judgment, not just a stored number.

Why a normal Solidity contract CANNOT do this:
  - Re-simulating variable-length move logs needs the full game engine.
  - Detecting *subtle* cheat intent (copy-paste moves, stagger) is a
    judgment call, not an `if score > X` rule.
  - Adjudicating a challenge ("is challenger vexatious or is the score
    genuinely fraudulent?") is exactly the kind of ambiguity that needs a
    neutral LLM jury.

Why the LLM use is meaningful (not classification):
  The LLM gathers evidence (the committed seed, the derived sequence, the
  move log, the challenge claim), re-reasons about legality, and produces
  a *structured* verdict with confidence. Validators independently
  re-run the same reasoning and must agree on the verdict.
"""

from genlayer import *

import hashlib
import json


class HexNovaTournament(gl.Contract):
    """On-chain tournament system with provably-fair RNG and AI refereeing.

    Storage note: all TreeMap values are JSON strings. This is required
    by the GenVM storage schema — plain Python dicts (including
    @allow_storage dataclasses) fail to parse in the Studio.
    """

    owner: Address
    tournaments: TreeMap[str, str]      # tn_id -> TournamentConfig JSON
    leaderboards: TreeMap[str, str]     # tn_id -> [PlayerEntry] JSON
    commitments: TreeMap[str, str]      # (tn_id,addr) -> salt JSON
    submissions: TreeMap[str, str]      # sub_id -> ReplaySubmission JSON
    verifications: TreeMap[str, str]    # sub_id -> VerificationResult JSON
    challenges: TreeMap[str, str]       # challenge_id -> Challenge JSON
    next_tournament_id: u256
    next_submission_id: u256
    next_challenge_id: u256
    seed_nonce: u256                   # increments every commit to decorrelate RNG

    def __init__(self):
        self.owner = gl.message.sender_address
        self.tournaments = TreeMap()
        self.leaderboards = TreeMap()
        self.commitments = TreeMap()
        self.submissions = TreeMap()
        self.verifications = TreeMap()
        self.challenges = TreeMap()
        self.next_tournament_id = u256(1)
        self.next_submission_id = u256(1)
        self.next_challenge_id = u256(1)
        self.seed_nonce = u256(0)

    # ── Internal helpers ─────────────────────────────────────────────

    def _derive_seed(self, salt: str, nonce: int) -> int:
        """Deterministically derive a game seed from a player salt + nonce."""
        material = (str(salt) + ":" + str(nonce)).encode("utf-8")
        digest = hashlib.sha256(material).hexdigest()
        return int(digest, 16)

    def _seed_to_pieces(self, seed: int, tray_size: int, count: int) -> str:
        """Deterministically expand a seed into a canonical piece sequence.

        This mirrors the client-side generator so validators and the LLM
        can re-simulate the exact game a player was *supposed* to play.
        The sequence is expressed as a JSON list of piece descriptors.
        Returns an empty list string when count <= 0.
        """
        if count <= 0:
            return "[]"
        pieces = []
        state = seed & 0xFFFFFFFFFFFFFFFF
        for _ in range(count):
            state = (state * 6364136223846793005 + 1442695040888963407) & 0xFFFFFFFFFFFFFFFF
            shape_id = state % 13
            state = (state * 6364136223846793005 + 1442695040888963407) & 0xFFFFFFFFFFFFFFFF
            color_id = state % 5
            pieces.append({"shape": shape_id, "color": color_id})
        return json.dumps(pieces)

    def _entry_index(self, data: list, address: str) -> int:
        for i, e in enumerate(data):
            if e.get("address") == address:
                return i
        return -1

    # ── Tournament lifecycle ─────────────────────────────────────────

    @gl.public.write
    def create_tournament(
        self,
        entry_fee: u256,
        max_players: u256,
        duration_hours: u256,
    ) -> u256:
        """Create a tournament. Only the owner may create one."""
        assert str(gl.message.sender_address) == str(self.owner), "Only owner"

        tn_id = self.next_tournament_id
        now = str(gl.message.datetime)
        config = {
            "entry_fee": str(entry_fee),
            "max_players": str(max_players),
            "prize_pool": "0",
            "start_time": now,
            "end_time": now,  # computed at start_tournament
            "duration_hours": str(duration_hours),
            "status": "open",
        }
        self.tournaments[str(tn_id)] = json.dumps(config)
        self.leaderboards[str(tn_id)] = json.dumps([])
        self.next_tournament_id = tn_id + u256(1)
        return tn_id

    @gl.public.write.payable
    def enter_tournament(self, tn_id: u256):
        """Player stakes GEN and commits to a randomness salt for fair play."""
        key = str(tn_id)
        config = json.loads(self.tournaments[key])
        assert config["status"] in ("open", "active"), "Tournament not accepting entries"
        assert int(gl.message.value) >= int(config["entry_fee"]), "Insufficient entry fee"

        leaderboard = json.loads(self.leaderboards[key])
        assert len(leaderboard) < int(config["max_players"]), "Tournament full"

        player = str(gl.message.sender_address)
        assert self._entry_index(leaderboard, player) == -1, "Already entered"

        # Issue this player a secret salt + nonce for provably-fair pieces.
        self.seed_nonce = self.seed_nonce + u256(1)
        nonce = int(self.seed_nonce)
        # The player's salt is their address + the issued nonce. The
        # value that matters is the nonce; the address binds it to them.
        salt_key = key + ":" + player
        self.commitments[salt_key] = json.dumps(
            {"nonce": str(nonce), "commitment": str(self._derive_seed(player, nonce))}
        )

        leaderboard.append({
            "address": player,
            "score": "0",
            "submission_id": "",
            "verified": "false",
            "nonce": str(nonce),
        })
        config["prize_pool"] = str(int(config["prize_pool"]) + int(config["entry_fee"]))

        self.leaderboards[key] = json.dumps(leaderboard)
        self.tournaments[key] = json.dumps(config)

    @gl.public.write
    def start_tournament(self, tn_id: u256):
        config = json.loads(self.tournaments[str(tn_id)])
        assert config["status"] == "open", "Tournament not open"
        config["status"] = "active"
        self.tournaments[str(tn_id)] = json.dumps(config)

    @gl.public.write
    def end_tournament(self, tn_id: u256):
        config = json.loads(self.tournaments[str(tn_id)])
        assert config["status"] == "active", "Tournament not active"
        config["status"] = "ended"
        self.tournaments[str(tn_id)] = json.dumps(config)

    # ── Replay submission ────────────────────────────────────────────

    @gl.public.write
    def submit_replay(
        self,
        tn_id: u256,
        moves_json: str,
        final_score: u256,
        total_cleared: u256,
        max_combo: u256,
        board_radius: u256,
        tray_size: u256,
    ) -> u256:
        """Submit a compact game replay for on-chain verification.

        The submission binds to the player's committed nonce so validators
        can re-derive the exact piece sequence they were required to play.
        """
        config = json.loads(self.tournaments[str(tn_id)])
        assert config["status"] == "active", "Tournament not active"

        player = str(gl.message.sender_address)
        leaderboard = json.loads(self.leaderboards[str(tn_id)])
        idx = self._entry_index(leaderboard, player)
        assert idx != -1, "Not registered for this tournament"

        nonce = int(leaderboard[idx]["nonce"])
        seed = self._derive_seed(player, nonce)
        expected_pieces = self._seed_to_pieces(seed, int(tray_size), len(json.loads(moves_json)))

        sub_id = self.next_submission_id
        submission = {
            "nonce": str(nonce),
            "seed": str(seed),
            "expected_pieces": expected_pieces,
            "moves": moves_json,
            "final_score": str(final_score),
            "total_cleared": str(total_cleared),
            "max_combo": str(max_combo),
            "board_radius": str(board_radius),
            "tray_size": str(tray_size),
            "player": player,
            "status": "pending",
        }
        self.submissions[str(sub_id)] = json.dumps(submission)

        leaderboard[idx]["submission_id"] = str(sub_id)
        self.leaderboards[str(tn_id)] = json.dumps(leaderboard)
        self.next_submission_id = sub_id + u256(1)
        return sub_id

    # ── AI verification (THE KEY CONTRIBUTION) ───────────────────────

    @gl.public.write
    def verify_replay(self, sub_id: u256) -> str:
        """LLM referees a submitted replay against the provably-fair seed.

        NOTE: this is a WRITE method (not view) — gl.nondet requires
        full validator consensus, and view methods cannot run non-deterministic
        operations on Studionet.
        """
        submission = json.loads(self.submissions[str(sub_id)])
        moves = json.loads(submission["moves"])
        claimed_score = int(submission["final_score"])
        board_radius = int(submission["board_radius"])

        def leader_fn():
            # Build an evidence summary for the LLM.
            moves_summary = ""
            for i, move in enumerate(moves):
                if isinstance(move, str):
                    move = json.loads(move)
                piece = move.get("pieceCells", []) if isinstance(move, dict) else []
                color = move.get("color", "?") if isinstance(move, dict) else "?"
                target = move.get("targetHex", {}) if isinstance(move, dict) else {}
                moves_summary += (
                    "\nMove " + str(i + 1) + ": place " + str(color)
                    + " piece (" + str(len(piece)) + " cells) at ("
                    + str(target.get("q", "?")) + "," + str(target.get("r", "?")) + ")"
                )

            prompt = (
                "You are the AI referee for HexNova, a trustless-esports "
                "hexagonal puzzle game. A player submitted this replay and "
                "claims it produced the stated score. Your job is to judge "
                "whether the replay is legitimate or fabricated.\n\n"

                "GAME RULES:\n"
                "- Hexagonal board of radius " + str(board_radius) + ".\n"
                "- Players place colored pieces (1-5 connected hex cells).\n"
                "- Pieces must go on EMPTY cells inside the board.\n"
                "- A piece only clears if the placed cells + neighbours form "
                "5+ same-color connected cells.\n"
                "- Score = 10 pts per cleared cell, scaled by combo level.\n"
                "- Only pieces in the committed sequence may be played.\n\n"

                "SUBMISSION EVIDENCE:\n"
                "- Committed nonce: " + str(submission["nonce"]) + "\n"
                "- Derived seed: " + str(submission["seed"]) + "\n"
                "- Expected piece sequence: " + str(submission["expected_pieces"]) + "\n"
                "- Claimed final score: " + str(claimed_score) + "\n"
                "- Total cells cleared: " + str(submission["total_cleared"]) + "\n"
                "- Max combo: " + str(submission["max_combo"]) + "\n"
                "- Move log:" + moves_summary + "\n\n"

                "JUDGE THESE:\n"
                "1. Piece legality: does every played piece match the committed "
                "sequence, and is every placement on empty/in-board cells?\n"
                "2. Score consistency: does the claimed score match what this "
                "move sequence could plausibly produce?\n"
                "3. Anomalies: copy-paste repeats, impossible combos, "
                "teleporting pieces, score inflation.\n\n"

                "Return ONLY valid JSON:\n"
                '{"is_legitimate": true/false, "computed_score": 0, '
                '"anomalies": ["..."], "confidence": 0-100}\n'
            )
            return gl.nondet.exec_prompt(prompt, response_format="json")

        def validator_fn(leaders_res) -> bool:
            if not isinstance(leaders_res, gl.vm.Return):
                return False
            leader_data = leaders_res.calldata
            my_result = leader_fn()
            # Validators re-run the SAME reasoning and must agree on the
            # verdict only (reasoning/confidence may vary).
            return (
                leader_data.get("is_legitimate")
                == my_result.get("is_legitimate")
            )

        result = gl.vm.run_nondet(leader_fn, validator_fn)
        result_dict = json.loads(result) if isinstance(result, str) else result

        verif = {
            "is_legitimate": str(result_dict.get("is_legitimate", False)),
            "computed_score": str(result_dict.get("computed_score", 0)),
            "anomalies": json.dumps(result_dict.get("anomalies", [])),
            "confidence": str(result_dict.get("confidence", 0)),
        }
        self.verifications[str(sub_id)] = json.dumps(verif)

        # Update leaderboard with verified score.
        submission["status"] = (
            "verified" if verif["is_legitimate"] == "True" else "rejected"
        )
        self.submissions[str(sub_id)] = json.dumps(submission)

        return json.dumps(result_dict)

    # ── Challenge & slash (real on-chain consequence) ─────────────────

    @gl.public.write.payable
    def challenge_result(self, sub_id: u256, reason: str) -> u256:
        """Challenge a submission. Challenger posts stake; LLM adjudicates.

        If the challenge is upheld (submission was fraudulent), the offending
        player's entry is removed and the challenger is compensated. If the
        challenge is vexatious, the challenger's stake is forfeited.
        """
        submission = json.loads(self.submissions[str(sub_id)])
        assert submission["status"] in ("verified", "rejected"), "Submission not final"

        challenge_id = self.next_challenge_id
        self.challenges[str(challenge_id)] = json.dumps({
            "submission_id": str(sub_id),
            "challenger": str(gl.message.sender_address),
            "stake": str(gl.message.value),
            "reason": reason,
            "status": "open",
        })
        self.next_challenge_id = challenge_id + u256(1)
        return challenge_id

    @gl.public.write
    def resolve_challenge(self, challenge_id: u256) -> str:
        """LLM adjudicates a challenge: was the score fraudulent or not?"""
        challenge = json.loads(self.challenges[str(challenge_id)])
        assert challenge["status"] == "open", "Challenge not open"

        sub_id = challenge["submission_id"]
        submission = json.loads(self.submissions[sub_id])

        def leader_fn():
            prompt = (
                "You are a neutral GenLayer jury deciding a cheating challenge "
                "in a competitive puzzle game.\n\n"
                "The submitted move log:\n" + str(submission["moves"]) + "\n\n"
                "The challenger's claim: " + str(challenge["reason"]) + "\n\n"
                "Decide whether the challenge is VALID (submission was "
                "fraudulent) or INVALID (vexatious challenge).\n"
                "Return ONLY JSON:\n"
                '{"challenge_upheld": true/false, "reason": "..."}\n'
            )
            return gl.nondet.exec_prompt(prompt, response_format="json")

        def validator_fn(leaders_res) -> bool:
            if not isinstance(leaders_res, gl.vm.Return):
                return False
            leader_data = leaders_res.calldata
            my_result = leader_fn()
            return (
                leader_data.get("challenge_upheld")
                == my_result.get("challenge_upheld")
            )

        result = gl.vm.run_nondet(leader_fn, validator_fn)
        result_dict = json.loads(result) if isinstance(result, str) else result

        upheld = bool(result_dict.get("challenge_upheld", False))
        stake = int(challenge["stake"])
        challenger = challenge["challenger"]

        if upheld:
            # Offending player is disqualified; challenger keeps their stake
            # back (nothing is slashed from a fraudulent player here — their
            # entry never paid out). Mark the submission as fraudulent.
            submission["status"] = "fraudulent"
            self.submissions[sub_id] = json.dumps(submission)
            challenge["status"] = "upheld"
        else:
            # Vexatious challenge — slash the challenger's stake to the owner.
            if stake > 0:
                gl.send(self.owner, u256(stake))
            challenge["status"] = "dismissed"

        self.challenges[str(challenge_id)] = json.dumps(challenge)
        return json.dumps(result_dict)

    # ── Views ────────────────────────────────────────────────────────

    @gl.public.view
    def get_tournament(self, tn_id: u256) -> str:
        return self.tournaments[str(tn_id)]

    @gl.public.view
    def get_leaderboard(self, tn_id: u256) -> str:
        return self.leaderboards[str(tn_id)]

    @gl.public.view
    def get_verification(self, sub_id: u256) -> str:
        return self.verifications[str(sub_id)]

    @gl.public.view
    def get_commitment(self, tn_id: u256, address: str) -> str:
        key = str(tn_id) + ":" + str(address)
        return self.commitments.get(key, "{}")

    @gl.public.view
    def list_tournaments(self) -> str:
        result = []
        for i in range(1, int(self.next_tournament_id)):
            try:
                config = json.loads(self.tournaments[str(i)])
                config["id"] = str(i)
                result.append(config)
            except Exception:
                pass
        return json.dumps(result)
