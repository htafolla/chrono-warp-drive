/**
 * Dynamo contract addresses on Base mainnet (8453). One source for the MCP
 * server and the UI.
 *
 * Current: v2 sky-proof registry, deployed 2026-12-15. `storeContainerV2`
 * seals the snapshot hash. The token is bound to this registry.
 *
 * Previous chained registry, deployed Dec 2, 2026 (52d5d714), selector
 * 0xb6e98127: 0xd078f53e5EE578CE1c2Bc04209a6d29448358f91 and token
 * 0x7ab38D352A21d8c3B57d440BbC14d72707f463bd. It stays readable.
 *
 * Legacy: the first mainnet registry (933 containers, selector 0x7e789762) and
 * the token bound to it (56 VRTX).
 *
 * Unused: VortexToken v1 at 0x6cf3Dd84BE2b688b28d515B93b44FA15A191e70C was
 * deployed with the registry by the old Deploy.s.sol. The server mints against
 * V41, so v1 is left alone. Both stay readable at these addresses.
 */
export const REGISTRY_ADDRESS = '0x1758b2DBf3D050B76FF2B115082bfAdBCA6662d4' as const
export const VORTEX_TOKEN_ADDRESS = '0xEd58Df5a62d6aa24FEC26B5263546d81FE693b28' as const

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

/**
 * Redis state that belongs to one contract. `base` is the legacy key. The legacy
 * address keeps it unchanged, so old history stays where it is. Any other address
 * gets its own key, and none of the legacy rows are read for it.
 */
function scoped(base: string, address: string, legacy: string): string {
  return address.toLowerCase() === legacy.toLowerCase() ? base : `${base}:${address.toLowerCase()}`
}

/** Bases of the registry-scoped keys (the legacy names). */
export const CONTAINER_LIST_BASE = 'dynamo:containers'
export const CONTAINER_ORIGIN_BASE = 'dynamo:containers:origin'

/** Bases of the token-scoped mint keys (the legacy names). */
export const MINT_BACKLOG_BASE = 'vortex:mint:backlog'
export const MINT_BACKLOG_DEAD_BASE = 'vortex:mint:backlog:dead'
export const MINT_BACKLOG_LOCK_BASE = 'vortex:mint:backlog:lock'
export const MINT_PENDING_BASE = 'vortex:mint:pending'
export const MINT_PRESEND_BASE = 'vortex:mint:presend'
export const MINT_SEND_BASE = 'vortex:mint:send'

/** The container list that /containers serves and boot restores, per registry. */
export function containersKey(registry: string): string {
  return scoped(CONTAINER_LIST_BASE, registry, LEGACY_REGISTRY_ADDRESS)
}

/** Origin tags (seed or real) for that list, per registry. */
export function containerOriginKey(registry: string): string {
  return scoped(CONTAINER_ORIGIN_BASE, registry, LEGACY_REGISTRY_ADDRESS)
}

export function mintBacklogKey(token: string): string {
  return scoped(MINT_BACKLOG_BASE, token, LEGACY_VORTEX_TOKEN_ADDRESS)
}
export function mintBacklogDeadKey(token: string): string {
  return scoped(MINT_BACKLOG_DEAD_BASE, token, LEGACY_VORTEX_TOKEN_ADDRESS)
}
export function mintBacklogLockKey(token: string): string {
  return scoped(MINT_BACKLOG_LOCK_BASE, token, LEGACY_VORTEX_TOKEN_ADDRESS)
}
export function mintPendingKey(token: string): string {
  return scoped(MINT_PENDING_BASE, token, LEGACY_VORTEX_TOKEN_ADDRESS)
}
export function mintPresendKey(token: string): string {
  return scoped(MINT_PRESEND_BASE, token, LEGACY_VORTEX_TOKEN_ADDRESS)
}
/** Prefix for the per-hash send claim. The legacy form is `vortex:mint:send:`. */
export function mintSendPrefix(token: string): string {
  return `${scoped(MINT_SEND_BASE, token, LEGACY_VORTEX_TOKEN_ADDRESS)}:`
}

/** Prefix of the chain-save ledger rows (proposal hash -> tx), per registry. Legacy form: `vortex:chain-save:`. */
export function chainSavePrefix(registry: string): string {
  return `${scoped('vortex:chain-save', registry, LEGACY_REGISTRY_ADDRESS)}:`
}

/** Base of the cached token image keys (`<base>:<tokenId>`), per token. Legacy form: `dynamo:vortex:token-image`. */
export function tokenImageKeyBase(token: string): string {
  return scoped('dynamo:vortex:token-image', token, LEGACY_VORTEX_TOKEN_ADDRESS)
}
