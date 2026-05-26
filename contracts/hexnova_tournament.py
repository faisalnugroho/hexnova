# { "Depends": "py-genlayer:1jb45aa8ynh2a9c9xn3b7qqh8sm5q93hwfp7jqmwsfhh8jpz09h6" }
"""HexNova Tournament Protocol — Intelligent Contract

A competitive hexagonal strategy game where players stake GEN tokens
and submit verified game replays. The LLM validates each submission
to detect cheating — something a normal smart contract cannot do
because it requires interpreting game state, move legality, and
anomaly patterns that need human-level judgment.

Architecture:
  1. Player stakes GEN to enter a tournament
  2. Player plays the hex puzzle game (off-chain React dApp)
  3. Player submits a compact game replay (move log + final state)
  4. LLM verifies: move legality, score consistency, anomaly detection
  5. Verified scores are posted to the leaderboard
  6. At tournament end, top scorers receive GEN payouts

Why the LLM matters:
  - Cannot be done in Solidity: requires parsing complex game state trees
  - Needs human judgment: distinguishing legitimate high scores from cheats
  - Validator consensus: multiple validators independently verify same evidence
"""

from genlayer import *
import json


@allow_storage
class TournamentConfig:
    entry_fee: u256
    max_players: u256
    prize_pool: u256
    start_time: u256
    end_time: u256
    status: str  # "open", "active", "ended", "paid_out"


@allow_storage
class PlayerEntry:
    address: str
    score: u256
    replay_hash: str
    verified: bool


@allow_storage
class ReplaySubmission:
    """A compact game replay that validators can verify."""
    moves: DynArray[str]  # JSON strings per move
    final_score: u256
    final_board_hash: str
    total_cleared: u256
    max_combo: u256
    board_radius: u256
    tray_size: u256


@allow_storage
class VerificationResult:
    is_legitimate: bool
    computed_score: u256
    anomalies: str  # Comma-separated anomaly descriptions
    confidence: u256  # 0-100 scaled by 100


class HexNovaTournament(gl.Contract):
    """On-chain tournament system for HexNova hex puzzle game.

    The contract manages tournament lifecycle, holds GEN stakes,
    and uses LLM verification to ensure fair competition by
    detecting cheated or fabricated game replays.
    """

    owner: Address
    tournaments: TreeMap[u256, str]  # tn_id -> TournamentConfig JSON
    leaderboards: TreeMap[u256, str]  # tn_id -> DynArray JSON
    submissions: TreeMap[u256, str]  # submission_id -> ReplaySubmission JSON
    verification_results: TreeMap[u256, str]  # submission_id -> result JSON
    next_tournament_id: u256
    next_submission_id: u256

    def __init__(self):
        self.owner = gl.message.sender_address
        self.tournaments = TreeMap()
        self.leaderboards = TreeMap()
        self.submissions = TreeMap()
        self.verification_results = TreeMap()
        self.next_tournament_id = u256(1)
        self.next_submission_id = u256(1)

    # ── Tournament Management ────────────────────────────────────────

    @gl.public.write
    def create_tournament(
        self,
        entry_fee: u256,
        max_players: u256,
        duration_hours: u256,
    ) -> u256:
        """Create a new tournament with specified entry fee and duration."""
        assert gl.message.sender_address == self.owner, "Only owner"

        tn_id = self.next_tournament_id
        now = u256(gl.nondet.timestamp())
        config = TournamentConfig(
            entry_fee=entry_fee,
            max_players=max_players,
            prize_pool=u256(0),
            start_time=now,
            end_time=now + duration_hours * u256(3600),
            status="open",
        )
        self.tournaments[tn_id] = json.dumps(config.__dict__)
        self.leaderboards[tn_id] = json.dumps([])
        self.next_tournament_id = tn_id + u256(1)
        return tn_id

    @gl.public.write.payable
    def enter_tournament(self, tn_id: u256):
        """Player stakes GEN to enter a tournament."""
        config_data = json.loads(self.tournaments[tn_id])
        config = TournamentConfig(**config_data)

        assert config["status"] in ("open", "active"), "Tournament not accepting entries"
        assert gl.message.value >= config["entry_fee"], "Insufficient entry fee"

        leaderboard = json.loads(self.leaderboards[tn_id])
        assert u256(len(leaderboard)) < config["max_players"], "Tournament full"

        # Check player hasn't already entered
        player_addr = str(gl.message.sender_address)
        for entry in leaderboard:
            if entry["address"] == player_addr:
                assert False, "Already entered"

        entry = PlayerEntry(
            address=player_addr,
            score=u256(0),
            replay_hash="",
            verified=False,
        )
        leaderboard.append(entry.__dict__)

        # Update prize pool
        config["prize_pool"] = config["prize_pool"] + config["entry_fee"]

        self.leaderboards[tn_id] = json.dumps(leaderboard)
        self.tournaments[tn_id] = json.dumps(config)

    @gl.public.write
    def start_tournament(self, tn_id: u256):
        """Transition tournament from 'open' to 'active'."""
        config_data = json.loads(self.tournaments[tn_id])
        assert config_data["status"] == "open", "Tournament not open"
        config_data["status"] = "active"
        self.tournaments[tn_id] = json.dumps(config_data)

    @gl.public.write
    def end_tournament(self, tn_id: u256):
        """Transition tournament from 'active' to 'ended'."""
        config_data = json.loads(self.tournaments[tn_id])
        assert config_data["status"] == "active", "Tournament not active"
        config_data["status"] = "ended"
        self.tournaments[tn_id] = json.dumps(config_data)

    # ── Replay Submission ────────────────────────────────────────────

    @gl.public.write
    def submit_replay(
        self,
        tn_id: u256,
        moves_json: str,
        final_score: u256,
        final_board_hash: str,
        total_cleared: u256,
        max_combo: u256,
        board_radius: u256,
        tray_size: u256,
    ) -> u256:
        """Submit a game replay for verification.

        Args:
            tn_id: Tournament ID
            moves_json: Compact JSON array of moves, each move:
                {"pieceCells": [[q,r],...], "color": "...", "targetHex": {"q":...,"r":...}}
            final_score: Player's claimed final score
            final_board_hash: Hash of final board state for integrity check
            total_cleared: Total cells cleared
            max_combo: Maximum combo achieved
            board_radius: Board radius used (typically 6)
            tray_size: Tray size (typically 3)
        """
        config_data = json.loads(self.tournaments[tn_id])
        assert config_data["status"] == "active", "Tournament not active"

        sub_id = self.next_submission_id
        submission = ReplaySubmission(
            moves=DynArray(json.loads(moves_json)),
            final_score=final_score,
            final_board_hash=final_board_hash,
            total_cleared=total_cleared,
            max_combo=max_combo,
            board_radius=board_radius,
            tray_size=tray_size,
        )
        self.submissions[sub_id] = json.dumps(submission.__dict__)

        # Update leaderboard entry
        leaderboard = json.loads(self.leaderboards[tn_id])
        player_addr = str(gl.message.sender_address)
        found = False
        for entry in leaderboard:
            if entry["address"] == player_addr:
                entry["replay_hash"] = str(sub_id)
                found = True
                break
        assert found, "Not registered for this tournament"

        self.leaderboards[tn_id] = json.dumps(leaderboard)
        self.next_submission_id = sub_id + u256(1)
        return sub_id

    # ── LLM Verification (THE KEY CONTRIBUTION) ──────────────────────

    @gl.public.view
    def verify_replay(self, sub_id: u256) -> str:
        """LLM verifies a game replay for legitimacy.

        This is the core Intelligent Contract value: the LLM must:
        1. Parse the move sequence and initial empty board
        2. Verify piece placement rules (cells exist, are empty, piece fits)
        3. Recompute score deterministically
        4. Detect anomalies: impossible combos, fabricated scores,
           teleporting pieces, impossible piece shapes
        5. Produce a structured verdict with confidence level

        A normal Solidity contract CANNOT do this — it requires
        interpreting variable-length game state, detecting subtle cheat
        patterns, and evaluating consistency like a human referee would.
        """
        submission_data = json.loads(self.submissions[sub_id])
        moves = submission_data["moves"]
        claimed_score = int(submission_data["final_score"])
        board_radius = int(submission_data["board_radius"])

        def leader_fn():
            # Build the verification prompt with the full replay
            moves_summary = ""
            for i, move_str in enumerate(moves):
                move = json.loads(move_str) if isinstance(move_str, str) else move_str
                piece = move.get("pieceCells", [])
                color = move.get("color", "unknown")
                target = move.get("targetHex", {})
                moves_summary += f"\nMove {i+1}: Place {color} piece (shape of {len(piece)} cells) at ({target.get('q','?')},{target.get('r','?')}). "
                moves_summary += f"Piece cells: {piece}"

            prompt = f"""
            You are a game replay verifier for HexNova, a competitive
            hexagonal puzzle game. Your job is to detect cheating in
            submitted game replays.

            GAME RULES:
            - Board is hexagonal with radius {board_radius}
            - Players place colored pieces (1-5 connected hex cells)
            - Pieces must be placed on EMPTY cells within the board
            - When 5+ same-color cells connect after placement, they clear
            - Score: 10 points per cell cleared, multiplied by combo level
            - Combo multiplier: 1x (no combo), 1.5x, 2x, 3x, then +1.5x per level
            - Game ends when no piece can be legally placed

            SUBMISSION:
            - Claimed final score: {claimed_score}
            - Total cells cleared: {submission_data["total_cleared"]}
            - Max combo: {submission_data["max_combo"]}
            {moves_summary}

            VERIFICATION TASKS:
            1. Score consistency: Does the claimed score match the move sequence?
               A single cell clear = 10 points. If 50 cells cleared with
               no combo = 500 points. Check for impossible score inflation.
            2. Move legality: Are pieces placed on cells that were empty
               and within the board? Are piece shapes plausible (1-5 cells)?
            3. Anomaly detection: Look for suspicious patterns:
               - Same piece repeated identically (copy-paste cheat)
               - Impossible combos (combo claimed without matches)
               - Score-to-cleared ratio violations
               - Move sequences that don't form connected groups

            Return ONLY valid JSON:
            {{"is_legitimate": true/false,
             "computed_score": <estimated score>,
             "anomalies": ["<description>", ...],
             "reasoning": "<brief explanation>",
             "confidence": <0-100>}}
            """
            return gl.nondet.exec_prompt(prompt, response_format="json")

        def validator_fn(leaders_res) -> bool:
            if not isinstance(leaders_res, gl.vm.Return):
                return False
            leader_data = leaders_res.calldata
            # Validator runs the SAME verification independently
            my_result = leader_fn()
            # Compare the verdict, not the reasoning
            return (
                leader_data.get("is_legitimate") == my_result.get("is_legitimate")
            )

        result = gl.vm.run_nondet(leader_fn, validator_fn)
        result_dict = json.loads(result) if isinstance(result, str) else result

        # Store verification result
        verif = VerificationResult(
            is_legitimate=result_dict.get("is_legitimate", False),
            computed_score=u256(result_dict.get("computed_score", 0)),
            anomalies=",".join(result_dict.get("anomalies", [])),
            confidence=u256(result_dict.get("confidence", 0)),
        )
        self.verification_results[sub_id] = json.dumps(verif.__dict__)

        return json.dumps(result_dict)

    # ── Leaderboard & Payout ─────────────────────────────────────────

    @gl.public.view
    def get_leaderboard(self, tn_id: u256) -> str:
        """Return the current leaderboard with verification status."""
        return self.leaderboards[tn_id]

    @gl.public.view
    def get_verification(self, sub_id: u256) -> str:
        """Get verification result for a submission."""
        return self.verification_results[sub_id]

    @gl.public.write
    def pay_out(self, tn_id: u256):
        """Distribute prizes to top verified players.

        Payout structure:
          - 1st place: 50% of prize pool
          - 2nd place: 30% of prize pool
          - 3rd place: 20% of prize pool

        Only verified submissions are eligible.
        """
        config_data = json.loads(self.tournaments[tn_id])
        assert config_data["status"] == "ended", "Tournament not ended"

        leaderboard = json.loads(self.leaderboards[tn_id])

        # Filter and sort verified submissions by computed score
        verified_scores = []
        for entry in leaderboard:
            sub_id_str = entry.get("replay_hash", "")
            if sub_id_str:
                try:
                    sub_id = u256(int(sub_id_str))
                    verif_data = json.loads(
                        self.verification_results.get(sub_id, "{}")
                    )
                    if verif_data.get("is_legitimate", False):
                        verified_scores.append({
                            "address": entry["address"],
                            "score": int(verif_data.get("computed_score", 0)),
                        })
                except:
                    pass

        if len(verified_scores) == 0:
            return

        verified_scores.sort(key=lambda x: x["score"], reverse=True)
        prize_pool = int(config_data["prize_pool"])

        # Payout distribution
        payouts = [
            (verified_scores[0], prize_pool * 50 // 100),
        ]
        if len(verified_scores) > 1:
            payouts.append((verified_scores[1], prize_pool * 30 // 100))
        if len(verified_scores) > 2:
            payouts.append((verified_scores[2], prize_pool * 20 // 100))

        for player, amount in payouts:
            if amount > 0:
                gl.send(Address(player["address"]), u256(amount))

        config_data["status"] = "paid_out"
        self.tournaments[tn_id] = json.dumps(config_data)

    # ── Views ────────────────────────────────────────────────────────

    @gl.public.view
    def get_tournament(self, tn_id: u256) -> str:
        return self.tournaments[tn_id]

    @gl.public.view
    def list_tournaments(self) -> str:
        result = []
        for i in range(1, int(self.next_tournament_id)):
            tid = u256(i)
            try:
                config = json.loads(self.tournaments[tid])
                config["id"] = i
                result.append(config)
            except:
                pass
        return json.dumps(result)
