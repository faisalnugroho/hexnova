/**
 * GenLayer RPC Client — browser-compatible client for HexNova Intelligent Contract.
 *
 * GenLayer's RPC endpoint blocks browser CORS, so we proxy through Vercel.
 * The Vercel proxy forwards JSON-RPC calls to the GenLayer Bradbury testnet.
 *
 * Configuration:
 *   VITE_GENLAYER_RPC_URL — RPC endpoint (default: https://rpc-bradbury.genlayer.com)
 *   VITE_GENLAYER_PROXY_URL — Vercel proxy URL (default: /api/genlayer-proxy)
 *   VITE_CONTRACT_ADDRESS — Deployed contract address
 */
import type { GameReplay } from '../engine/replay';
import { ReplayManager } from '../engine/replay';

const RPC_URL = import.meta.env.VITE_GENLAYER_RPC_URL || 'https://rpc-bradbury.genlayer.com';
const PROXY_URL = import.meta.env.VITE_GENLAYER_PROXY_URL || '/api/genlayer-proxy';
const CONTRACT_ADDRESS = import.meta.env.VITE_CONTRACT_ADDRESS || '';

let nonce = 0;

async function rpcCall(method: string, params: unknown[]): Promise<unknown> {
  const id = ++nonce;
  const body = {
    jsonrpc: '2.0',
    method,
    params,
    id,
  };

  const url = PROXY_URL.startsWith('http') ? PROXY_URL : `${window.location.origin}${PROXY_URL}`;
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(`RPC error: ${response.status} ${response.statusText}`);
  }

  const data = await response.json();
  if (data.error) {
    throw new Error(`RPC error: ${data.error.message}`);
  }
  return data.result;
}

/** Call a view method (read-only, no gas) */
async function callView(method: string, ...args: unknown[]): Promise<unknown> {
  const callData = `${method}(${args.map(a => JSON.stringify(a)).join(',')})`;
  return rpcCall('eth_call', [
    {
      to: CONTRACT_ADDRESS,
      data: '0x' + Buffer.from(callData).toString('hex'),
    },
    'latest',
  ]);
}

/**
 * Call a write method (requires wallet signature, spends gas).
 * In production, this would use MetaMask / WalletConnect.
 * For now, returns the call data for the user to sign.
 */
async function callWrite(method: string, ...args: unknown[]): Promise<unknown> {
  const callData = `${method}(${args.map(a => JSON.stringify(a)).join(',')})`;
  return rpcCall('eth_sendTransaction', [
    {
      to: CONTRACT_ADDRESS,
      data: '0x' + Buffer.from(callData).toString('hex'),
    },
  ]);
}

// ── Public API ────────────────────────────────────────────────────

export interface Tournament {
  id: number;
  entry_fee: string;
  max_players: number;
  prize_pool: string;
  start_time: number;
  end_time: number;
  status: 'open' | 'active' | 'ended' | 'paid_out';
}

export interface LeaderboardEntry {
  address: string;
  score: number;
  replay_hash: string;
  verified: boolean;
}

export interface VerificationResult {
  is_legitimate: boolean;
  computed_score: number;
  anomalies: string[];
  confidence: number;
}

/** List all tournaments */
export async function fetchTournaments(): Promise<Tournament[]> {
  try {
    const result = await callView('list_tournaments');
    const parsed = typeof result === 'string' ? JSON.parse(result) : result;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** Get a tournament's leaderboard */
export async function fetchLeaderboard(tnId: number): Promise<LeaderboardEntry[]> {
  try {
    const result = await callView('get_leaderboard', tnId);
    const parsed = typeof result === 'string' ? JSON.parse(result) : result;
    return Array.isArray(parsed) ? parsed.map((e: Record<string, unknown>) => ({
      ...e,
      score: Number(e.score),
      verified: Boolean(e.verified),
    })) : [];
  } catch {
    return [];
  }
}

/** Get verification result for a submission */
export async function fetchVerification(subId: number): Promise<VerificationResult | null> {
  try {
    const result = await callView('get_verification', subId);
    const parsed = typeof result === 'string' ? JSON.parse(result) : result;
    return {
      is_legitimate: Boolean(parsed.is_legitimate),
      computed_score: Number(parsed.computed_score),
      anomalies: Array.isArray(parsed.anomalies)
        ? parsed.anomalies
        : String(parsed.anomalies || '').split(',').filter(Boolean),
      confidence: Number(parsed.confidence),
    };
  } catch {
    return null;
  }
}

/** Submit a game replay for tournament verification */
export async function submitReplay(
  tnId: number,
  replay: GameReplay,
): Promise<number> {
  const movesJSON = JSON.stringify(replay.moves.map(m => ({
    pieceCells: m.pieceCells,
    color: m.color,
    targetHex: m.targetHex,
  })));
  const submissionJSON = ReplayManager.toSubmissionJSON(replay);
  const parsed = JSON.parse(submissionJSON);

  const result = await callWrite(
    'submit_replay',
    tnId,
    movesJSON,
    parsed.finalScore,
    parsed.finalBoardHash,
    parsed.totalCleared,
    parsed.maxCombo,
    parsed.boardRadius,
    parsed.traySize,
  );
  return Number(result);
}

/** Verify a replay on-chain (triggers LLM verification) */
export async function verifyReplay(subId: number): Promise<VerificationResult | null> {
  try {
    const result = await callView('verify_replay', subId);
    const parsed = typeof result === 'string' ? JSON.parse(result) : result;
    return {
      is_legitimate: Boolean(parsed.is_legitimate),
      computed_score: Number(parsed.computed_score),
      anomalies: Array.isArray(parsed.anomalies)
        ? parsed.anomalies
        : String(parsed.anomalies || '').split(',').filter(Boolean),
      confidence: Number(parsed.confidence),
    };
  } catch (err) {
    console.error('Verification failed:', err);
    return null;
  }
}

/** Enter a tournament (requires wallet to send GEN) */
export async function enterTournament(tnId: number, entryFee: string): Promise<boolean> {
  try {
    await callWrite('enter_tournament', tnId);
    return true;
  } catch (err) {
    console.error('Tournament entry failed:', err);
    return false;
  }
}

/** Check if contract is configured */
export function isContractReady(): boolean {
  return CONTRACT_ADDRESS.length > 0;
}

/** Get contract address */
export function getContractAddress(): string {
  return CONTRACT_ADDRESS;
}
