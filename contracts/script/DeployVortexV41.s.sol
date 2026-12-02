// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Script.sol";
import "../VortexTokenV41.sol";

/// @notice Deploy only VortexTokenV41 against an existing registry. V41 is the
///         token the MCP server mints against (mcp/lib/abi/VortexTokenV41.json).
///         admin + minter = deployer, treasury = deployer, same as Deploy.s.sol.
///
///   REGISTRY_ADDRESS=0x... forge script script/DeployVortexV41.s.sol --rpc-url base --broadcast --verify
contract DeployVortexV41 is Script {
    function run() external {
        uint256 deployerPrivateKey = vm.envUint("DEPLOYER_PRIVATE_KEY");
        address registry = vm.envAddress("REGISTRY_ADDRESS");
        address treasury = vm.addr(deployerPrivateKey);

        vm.startBroadcast(deployerPrivateKey);
        VortexTokenV41 token = new VortexTokenV41(registry, treasury);
        console.log("VortexTokenV41 deployed at:", address(token));
        console.log("registry:", registry);
        console.log("treasury:", treasury);
        vm.stopBroadcast();
    }
}
