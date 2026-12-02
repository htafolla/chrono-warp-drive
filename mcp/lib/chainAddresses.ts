/**
 * Dynamo contract addresses on Base mainnet (8453). One source for the MCP
 * server and the UI.
 *
 * Current: deployed Dec 2, 2026 from main (52d5d714). The registry has the
 * chained `storeContainer` (selector 0xb6e98127) and checks the container hash
 * on chain. The token is bound to that registry.
 *
 * Legacy: the first mainnet registry (933 containers, selector 0x7e789762) and
 * the token bound to it (56 VRTX).
 *
 * Unused: VortexToken v1 at 0x6cf3Dd84BE2b688b28d515B93b44FA15A191e70C was
 * deployed with the registry by the old Deploy.s.sol. The server mints against
 * V41, so v1 is left alone. Both stay readable at these addresses.
 */
export const REGISTRY_ADDRESS = '0xd078f53e5EE578CE1c2Bc04209a6d29448358f91' as const
export const VORTEX_TOKEN_ADDRESS = '0x7ab38D352A21d8c3B57d440BbC14d72707f463bd' as const

export const LEGACY_REGISTRY_ADDRESS = '0xCB418F081D4fDAD6B2b17027294865B26cb26855' as const
export const LEGACY_VORTEX_TOKEN_ADDRESS = '0x7E410f102Cc7320fd8B9601637f5A67AfDF40cF9' as const

export const BASESCAN = 'https://basescan.org' as const

/** Redis hash containerId -> tokenId for one token contract. */
export function vortexMintKey(token: string): string {
  return token.toLowerCase() === LEGACY_VORTEX_TOKEN_ADDRESS.toLowerCase()
    ? 'dynamo:vortex:mint'
    : `dynamo:vortex:mint:${token.toLowerCase()}`
}

/** Redis set of container ids registered on one registry. */
export function vortexRegisteredKey(registry: string): string {
  return registry.toLowerCase() === LEGACY_REGISTRY_ADDRESS.toLowerCase()
    ? 'dynamo:vortex:registered'
    : `dynamo:vortex:registered:${registry.toLowerCase()}`
}
