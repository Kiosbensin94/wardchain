# WardChain

**Every second counts. Every payment should too.**

WardChain is a triage game with a serious core: every shift you play is
settled on the Stellar network, demonstrating how instant, transparent
payments could keep medicine on the shelves of small clinics everywhere.

## The problem everyone recognizes

Walk into almost any small clinic on Earth and you will find the same
scene: a waiting room that fills faster than one nurse can clear it, a
medicine shelf that never looks full enough, and payments that arrive
weeks late. Clinics wait to be reimbursed. Pharmacies hold back stock
because the last invoice is still unpaid. Patients postpone care they
cannot pay for upfront.

The result is a chain of delays where a payment problem becomes a health
problem. WardChain explores the opposite: settlement that is instant and
verifiable between clinics, pharmacies and patients — so the medicine is
there when the patient arrives.

## The game

You are the triage nurse on a 90-second shift. Patients arrive with
everyday emergencies from clinics everywhere — a child with a high fever,
a grandmother who cannot breathe, a factory worker with a sprained wrist,
a mother in labor. For each patient you:

1. **Triage** — RED (life-threatening), YELLOW (urgent), or GREEN (can wait).
2. **Act** — treat now (uses medicine from a limited shelf), stabilize and
   refer, or observe and reassure.

Correct, fast decisions earn points and build your combo. Reach **500
points** in one shift and the contract mints you a badge plus **100 WARD**
tokens. If a patient's patience runs out, they deteriorate — just like the
real waiting room, delay has a cost.

The medicine shelf is the quiet star of the game: treating patients
consumes stock, and periodic pharmacy restocks refill it. That restock
moment is exactly where WardChain's vision lives — a clinic paying a
pharmacy instantly on Stellar, with a receipt anyone can verify, instead
of a 30-day invoice and an empty shelf.

## What runs on Stellar

The `wardchain` Soroban contract (testnet) is the game's source of truth:

| Function | What it does |
| --- | --- |
| `register_player(player, name)` | One-time nurse registration |
| `submit_shift(player, score, treated, accuracy_bps)` | Records a shift, updates best score, mints badge + WARD at 500+ points, emits a `ShiftSubmitted` event |
| `get_player(player)` | Full on-chain record for one nurse |
| `get_top(limit)` | Leaderboard sorted by best score |
| `get_player_count()` | Number of registered nurses |

WARD is a Stellar Asset Contract token whose admin is the WardChain
contract itself, so badge rewards are minted by the contract — not by a
server, not by hand.

### Live testnet deployment

- **WardChain contract:** `CACNWXLVW7LFXHC5NS5BYU7A5X3G5DWRVBQCB2QZEOQL6K3IQXRZHF3L`
  [View on stellar.expert](https://stellar.expert/explorer/testnet/contract/CACNWXLVW7LFXHC5NS5BYU7A5X3G5DWRVBQCB2QZEOQL6K3IQXRZHF3L)
- **WARD token (SAC):** `CAUMI5RZOSIZ4RJ77XOIH7BJMPIMMJ7FCLXDO23GPFWP5UKGGWIIARZZ`
  [View on stellar.expert](https://stellar.expert/explorer/testnet/contract/CAUMI5RZOSIZ4RJ77XOIH7BJMPIMMJ7FCLXDO23GPFWP5UKGGWIIARZZ)
- **Deploy transaction:** `e741017ccb4e988e0eec6381dfa90129b65590b9a4073fd7c720e1220618df20`
- **Example shift submissions:** `787f1d398f89de74af8b36cc50ec2706a9abe4a8746eec16b153f7ccaf5f4dd5`, `39dc313bceeacbf4d710f7ead3d8bb5739e646eaf546a4d1de0ce375004e21fe`

### Verify it yourself (no trust in this README)

```bash
stellar contract invoke \
  --id CACNWXLVW7LFXHC5NS5BYU7A5X3G5DWRVBQCB2QZEOQL6K3IQXRZHF3L \
  --network testnet \
  --source-account YOUR_FUNDED_TESTNET_ACCOUNT \
  -- get_top --limit 10
```

Or open the contract on stellar.expert (link above) and read the
`ShiftSubmitted` events and WARD balances directly.

## Run the game

**Play it live:** https://kiosbensin94.github.io/wardchain/
(deployed from `web/` by GitHub Actions on every push to `main`).

No build step. Clone and serve the `web/` folder:

```bash
git clone <this-repo>
cd wardchain/web
python3 -m http.server 8000
# open http://localhost:8000
```

Opening `web/index.html` directly from disk also works in most browsers;
a local server is recommended so module scripts load cleanly.

**Demo mode:** click *Submit shift on-chain* after a game. The browser
creates a throwaway **testnet** keypair, funds it from the friendbot,
registers your nurse, and signs the submission locally. The leaderboard
is read live from the contract via RPC simulation. The demo key is stored
in your browser's localStorage and must **never** be used on mainnet.

## Run the contract tests

Requires Rust (stable) and the Stellar CLI:

```bash
cd contracts/wardchain
cargo test
```

Tests cover registration, duplicate protection, best-score updates,
badge minting at the 500-point threshold (with a real SAC token),
leaderboard ordering, and input validation.

## Architecture

```
web/                  Browser game (vanilla JS + @stellar/stellar-sdk)
  index.html          Layout, HUD, leaderboard panel
  game.js             Triage gameplay, scoring, combo, medicine stock
  chain.js            Testnet keypair demo mode, contract calls via RPC
  config.js           Contract/token IDs and network endpoints
  vendor/             Vendored @stellar/stellar-sdk 17.5.0 browser build
                      (loaded locally — no CDN dependency; esm.sh is
                      only a fallback if the local file is missing)
contracts/wardchain/  Soroban contract (Rust)
  src/lib.rs          Player registry, shift ledger, leaderboard, WARD minting
  src/test.rs         Unit tests
```

## Where this goes next

WardChain is a playable sketch of a larger system for the millions of
small clinics and pharmacies that run on delayed payments:

- **Instant clinic → pharmacy settlement** for emergency stock, replacing
  30-day invoices with verifiable on-chain receipts.
- **Patient payment plans** where treatment starts immediately and
  settlement follows transparently, instead of care waiting on cash.
- **Agent payments (x402)**: a clinic's inventory agent that automatically
  reorders and pays for medicine the moment stock runs low — the restock
  you see in the game, executed by software.
- **Verifiable quality records**: shift and outcome ledgers that let
  insurers, NGOs and health networks reward good care with evidence, not
  paperwork.

## Built with

Stellar testnet · Soroban smart contracts · Stellar Asset Contract ·
`@stellar/stellar-sdk` · vanilla JS/CSS/SVG. Clinical scenarios were
shaped with input from a practicing ICU nurse; the product is built for
every nurse, patient, and small clinic or pharmacy owner, anywhere.

## License

MIT
