/**
 * Dynamo contract addresses on Base mainnet (8453), for the UI.
 * Same values as mcp/lib/chainAddresses.ts. `mcp/` is not in the Vercel
 * upload, so the UI keeps its own copy; a test checks they agree.
 */
export const REGISTRY_ADDRESS = '0xd078f53e5EE578CE1c2Bc04209a6d29448358f91' as const
export const VORTEX_TOKEN_ADDRESS = '0x7ab38D352A21d8c3B57d440BbC14d72707f463bd' as const

/** First mainnet registry (933 containers) and its token (56 VRTX). Read-only history. */
export const LEGACY_REGISTRY_ADDRESS = '0xCB418F081D4fDAD6B2b17027294865B26cb26855' as const
export const LEGACY_VORTEX_TOKEN_ADDRESS = '0x7E410f102Cc7320fd8B9601637f5A67AfDF40cF9' as const
