/**
 * Dynamo contract addresses on Base mainnet (8453), for the UI.
 * Same values as mcp/lib/chainAddresses.ts. `mcp/` is not in the Vercel
 * upload, so the UI keeps its own copy; a test checks they agree.
 */
export const REGISTRY_ADDRESS = '0x1758b2DBf3D050B76FF2B115082bfAdBCA6662d4' as const
export const VORTEX_TOKEN_ADDRESS = '0xEd58Df5a62d6aa24FEC26B5263546d81FE693b28' as const

/** First mainnet registry (933 containers) and its token (56 VRTX). Read-only history. */
export const LEGACY_REGISTRY_ADDRESS = '0xCB418F081D4fDAD6B2b17027294865B26cb26855' as const
export const LEGACY_VORTEX_TOKEN_ADDRESS = '0x7E410f102Cc7320fd8B9601637f5A67AfDF40cF9' as const
