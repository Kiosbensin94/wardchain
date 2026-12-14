// WardChain deployment config — Stellar TESTNET only.
export const CONFIG = {
  networkPassphrase: "Test SDF Network ; September 2015",
  rpcUrl: "https://soroban-testnet.stellar.org",
  horizonUrl: "https://horizon-testnet.stellar.org",
  friendbotUrl: "https://friendbot.stellar.org",
  contractId: "CACNWXLVW7LFXHC5NS5BYU7A5X3G5DWRVBQCB2QZEOQL6K3IQXRZHF3L",
  tokenId: "CAUMI5RZOSIZ4RJ77XOIH7BJMPIMMJ7FCLXDO23GPFWP5UKGGWIIARZZ",
  // WARD is a Stellar Asset Contract for asset WARD issued by this account.
  wardIssuer: "GC6YORWHF2W6FZ5KQPV7BIUFX6CM26EEKRYGTJUHPSBCZ67UKBA6GCF5",
  // Funded testnet account used only as the source for read-only
  // simulations (leaderboard). Simulations never need its signature.
  readSource: "GC6YORWHF2W6FZ5KQPV7BIUFX6CM26EEKRYGTJUHPSBCZ67UKBA6GCF5",
  explorerContract: (id) => `https://stellar.expert/explorer/testnet/contract/${id}`,
  explorerTx: (hash) => `https://stellar.expert/explorer/testnet/tx/${hash}`,
};
