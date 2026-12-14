// WardChain ↔ Stellar testnet integration.
//
// Demo mode: the browser generates a throwaway testnet keypair, funds it
// from the friendbot, and signs contract calls locally. This is testnet
// only and the key must never be used on mainnet. Judges can verify every
// result independently from the contract ID and transaction hashes.

// Load the Stellar SDK from the vendored local copy first (no CDN
// dependency, works on any static host); fall back to esm.sh if the
// local file is missing.
async function loadSdk() {
  try {
    await new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "./vendor/stellar-sdk.min.js";
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
    if (window.StellarSdk) return window.StellarSdk;
    throw new Error("vendored SDK did not expose StellarSdk");
  } catch {
    return import("https://esm.sh/@stellar/stellar-sdk@17.5.0");
  }
}
const {
  Keypair,
  Contract,
  TransactionBuilder,
  BASE_FEE,
  rpc,
  nativeToScVal,
  scValToNative,
  Address,
  Asset,
  Operation,
} = await loadSdk();

import { CONFIG } from "./config.js";

const server = new rpc.Server(CONFIG.rpcUrl);
const contract = new Contract(CONFIG.contractId);
const LS_KEY = "wardchain-testnet-demo-key";

export function getDemoKeypair() {
  const saved = localStorage.getItem(LS_KEY);
  if (saved) return Keypair.fromSecret(saved);
  const kp = Keypair.random();
  localStorage.setItem(LS_KEY, kp.secret());
  return kp;
}

async function accountExists(publicKey) {
  const res = await fetch(`${CONFIG.horizonUrl}/accounts/${publicKey}`);
  return res.ok;
}

export async function ensureFunded(kp, onStatus = () => {}) {
  if (await accountExists(kp.publicKey())) return;
  onStatus("Funding your testnet demo account from the friendbot…");
  const res = await fetch(`${CONFIG.friendbotUrl}/?addr=${encodeURIComponent(kp.publicKey())}`);
  if (!res.ok) throw new Error("Friendbot funding failed — please retry in a moment.");
  for (let i = 0; i < 20; i++) {
    if (await accountExists(kp.publicKey())) return;
    await new Promise((r) => setTimeout(r, 1500));
  }
  throw new Error("Account funding is taking long — please retry.");
}

async function buildTx(sourceKp, operation) {
  const account = await server.getAccount(sourceKp.publicKey());
  const tx = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: CONFIG.networkPassphrase,
  })
    .addOperation(operation)
    .setTimeout(120)
    .build();
  return server.prepareTransaction(tx);
}

async function sendAndWait(tx, kp) {
  tx.sign(kp);
  const sent = await server.sendTransaction(tx);
  if (sent.status === "ERROR") {
    throw new Error(`Transaction rejected: ${JSON.stringify(sent.errorResult ?? sent)}`);
  }
  let result = await server.getTransaction(sent.hash);
  for (let i = 0; i < 40 && result.status === "NOT_FOUND"; i++) {
    await new Promise((r) => setTimeout(r, 1500));
    result = await server.getTransaction(sent.hash);
  }
  if (result.status !== "SUCCESS") {
    throw new Error(`Transaction did not succeed (status: ${result.status}).`);
  }
  return { hash: sent.hash, returnValue: result.returnValue };
}

/** Read-only leaderboard via simulation — no signature needed. */
export async function fetchLeaderboard(limit = 10) {
  const source = await server.getAccount(CONFIG.readSource);
  const tx = new TransactionBuilder(source, {
    fee: BASE_FEE,
    networkPassphrase: CONFIG.networkPassphrase,
  })
    .addOperation(contract.call("get_top", nativeToScVal(limit, { type: "u32" })))
    .setTimeout(60)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) {
    throw new Error(`Leaderboard read failed: ${sim.error}`);
  }
  const entries = scValToNative(sim.result.retval);
  return entries.map((e) => ({
    player: e.player,
    name: e.name,
    bestScore: Number(e.best_score),
    badges: Number(e.badges),
    totalShifts: Number(e.total_shifts),
  }));
}

export async function fetchPlayer(publicKey) {
  const source = await server.getAccount(CONFIG.readSource);
  const tx = new TransactionBuilder(source, {
    fee: BASE_FEE,
    networkPassphrase: CONFIG.networkPassphrase,
  })
    .addOperation(contract.call("get_player", new Address(publicKey).toScVal()))
    .setTimeout(60)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) return null;
  const value = scValToNative(sim.result.retval);
  return value ?? null;
}

/** The contract mints WARD badge rewards, which requires a trustline. */
async function ensureWardTrustline(kp, onStatus) {
  const account = await server.getAccount(kp.publicKey());
  const has = account.balances?.some(
    (b) => b.asset_code === "WARD" && b.asset_issuer === CONFIG.wardIssuer,
  );
  if (has) return null;
  onStatus("Adding a WARD trustline so badge rewards can reach you…");
  const tx = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: CONFIG.networkPassphrase,
  })
    .addOperation(Operation.changeTrust({ asset: new Asset("WARD", CONFIG.wardIssuer) }))
    .setTimeout(120)
    .build();
  tx.sign(kp);
  const res = await fetch(`${CONFIG.horizonUrl}/transactions`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ tx: tx.toXDR() }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error("WARD trustline failed — please retry.");
  return body.hash;
}

/** Register (once) then submit a shift. Returns tx hashes for each step. */
export async function registerAndSubmit({ name, score, treated, accuracyBps }, onStatus = () => {}) {
  const kp = getDemoKeypair();
  await ensureFunded(kp, onStatus);
  const hashes = {};
  const trustHash = await ensureWardTrustline(kp, onStatus);
  if (trustHash) hashes.trustline = trustHash;

  const existing = await fetchPlayer(kp.publicKey());
  if (!existing) {
    onStatus("Registering your nurse on-chain…");
    const tx = await buildTx(
      kp,
      contract.call(
        "register_player",
        new Address(kp.publicKey()).toScVal(),
        nativeToScVal(name || "Demo Nurse", { type: "string" }),
      ),
    );
    const res = await sendAndWait(tx, kp);
    hashes.register = res.hash;
  }

  onStatus("Submitting your shift to the contract…");
  const tx = await buildTx(
    kp,
    contract.call(
      "submit_shift",
      new Address(kp.publicKey()).toScVal(),
      nativeToScVal(score, { type: "u32" }),
      nativeToScVal(treated, { type: "u32" }),
      nativeToScVal(accuracyBps, { type: "u32" }),
    ),
  );
  const res = await sendAndWait(tx, kp);
  hashes.submit = res.hash;
  const record = res.returnValue ? scValToNative(res.returnValue) : null;
  return { publicKey: kp.publicKey(), hashes, record };
}
