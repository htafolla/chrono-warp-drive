// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Script.sol";
import "../TemporalContainer.sol";
import "../VortexTokenV41.sol";

/// Deploys a fresh registry that can store the v2 sky proof, and a Vortex
/// token bound to that registry. The previous registry stays where it is.
contract DeployRegistryV2 is Script {
    function run() external {
        uint256 deployerPrivateKey = vm.envUint("DEPLOYER_PRIVATE_KEY");
        address treasury = vm.addr(deployerPrivateKey);

        vm.startBroadcast(deployerPrivateKey);

        TemporalContainerRegistry registry = new TemporalContainerRegistry();
        new VortexTokenV41(address(registry), treasury);

        vm.stopBroadcast();
    }
}
