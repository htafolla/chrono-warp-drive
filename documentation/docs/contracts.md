---
sidebar_position: 11
---

# Contracts

Dynamo writes to two contracts on Base mainnet (chain id 8453). They were redeployed on 2026-12-02. The first pair stays on chain as read-only history.

## Current

| Contract | Address |
|----------|---------|
| TemporalContainerRegistry (chained `storeContainer`, selector `0xb6e98127`) | [`0xd078f53e5EE578CE1c2Bc04209a6d29448358f91`](https://basescan.org/address/0xd078f53e5EE578CE1c2Bc04209a6d29448358f91) |
| VortexTokenV41 (VRTX) | [`0x7ab38D352A21d8c3B57d440BbC14d72707f463bd`](https://basescan.org/address/0x7ab38D352A21d8c3B57d440BbC14d72707f463bd) |

The registry checks each container hash on chain and links every container to the previous one. The token is bound to this registry and mints one VRTX per container. The vortex treasury and deployer is [`0xd45CcF98D6db5A36E7CdD10ffae0b685BF27CE43`](https://basescan.org/address/0xd45CcF98D6db5A36E7CdD10ffae0b685BF27CE43).

`GET /vortex/info` on the MCP server returns the registry, the token, the supply and the treasury.

## Legacy (read-only history)

| Contract | Address | Contents |
|----------|---------|----------|
| Registry, first mainnet deploy | [`0xCB418F081D4fDAD6B2b17027294865B26cb26855`](https://basescan.org/address/0xCB418F081D4fDAD6B2b17027294865B26cb26855) | 933 containers |
| VortexToken for that registry | [`0x7E410f102Cc7320fd8B9601637f5A67AfDF40cF9`](https://basescan.org/address/0x7E410f102Cc7320fd8B9601637f5A67AfDF40cF9) | 56 VRTX |

These are not written to any more. Their records stay readable on Basescan. An unused VortexToken v1 at [`0x6cf3Dd84BE2b688b28d515B93b44FA15A191e70C`](https://basescan.org/address/0x6cf3Dd84BE2b688b28d515B93b44FA15A191e70C) was deployed by mistake and is not used.

## Proof of the redeploy

| Step | Transaction |
|------|-------------|
| Registry deployed | [`0xe05c8a26e153c85c1f7249a1feebb25baf05cc6a0c8d675322cd6f286cac0e8f`](https://basescan.org/tx/0xe05c8a26e153c85c1f7249a1feebb25baf05cc6a0c8d675322cd6f286cac0e8f) |
| VortexTokenV41 deployed | [`0x48a9a40aeac0fcaa690dde2b1f4186ca3958f9e670598cbca27f73c7c47f165c`](https://basescan.org/tx/0x48a9a40aeac0fcaa690dde2b1f4186ca3958f9e670598cbca27f73c7c47f165c) |
| Test container `0xaf92b714a98c96b1e4c2aea50bf4b25a4183cde5a29d3d22968277f3b6f67dc6` stored | [`0x331bf7ebcb8a4ce0d3c100ba1e01cf563b7328ffda7df9bcba4377a4411795e4`](https://basescan.org/tx/0x331bf7ebcb8a4ce0d3c100ba1e01cf563b7328ffda7df9bcba4377a4411795e4) |
| VRTX #1 minted for that container | [`0x13557927a534dc5075a784b4fb9d923e1c39d474b09ecc6c4c15a600c943333f`](https://basescan.org/tx/0x13557927a534dc5075a784b4fb9d923e1c39d474b09ecc6c4c15a600c943333f) |

After the test, the registry reports one container and the token reports a supply of 1.
