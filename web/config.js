// WardChain deployment config — Stellar TESTNET only.
export const CONFIG = {
  networkPassphrase: "Test SDF Network ; September 2015",
  rpcUrl: "https://soroban-testnet.stellar.org",
  horizonUrl: "https://horizon-testnet.stellar.org",
  friendbotUrl: "https://friendbot.stellar.org",
  contractId: "CB23GA7XXJMKUWD2MJYX4RL5HASUJNYBPFZD4ATJITIVWTP5BLHAV4PQ",
  tokenId: "CAJ5QVU24GWZM54NP5VVWM6BW6YHET6XSNJW7RFZWIGR267HIY4BHPFX",
  // WARD is a Stellar Asset Contract for asset WARD issued by this account.
  wardIssuer: "GCDPKPXKDJMQ5A3X6JPV3LODT2J6KTMLO3EWHPKCSZPJLOU7OCLCVZQL",
  // Funded testnet account used only as the source for read-only
  // simulations (leaderboard). Simulations never need its signature.
  readSource: "GCDPKPXKDJMQ5A3X6JPV3LODT2J6KTMLO3EWHPKCSZPJLOU7OCLCVZQL",
  explorerContract: (id) => `https://stellar.expert/explorer/testnet/contract/${id}`,
  explorerTx: (hash) => `https://stellar.expert/explorer/testnet/tx/${hash}`,
};
