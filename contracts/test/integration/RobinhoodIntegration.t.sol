// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "forge-std/Test.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "../../src/interfaces/IRobinhoodAddresses.sol";

/// @title Robinhood Chain Testnet Integration Tests
/// @notice Run with: forge test --match-path test/integration/* --fork-url $RH_RPC_URL -vv
contract RobinhoodIntegrationTest is Test {
    address public signer;

    function setUp() public {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        signer = vm.addr(pk);
    }

    // ═══════════════════════════════════════════════════════════
    //  Group A — Basic Connectivity
    // ═══════════════════════════════════════════════════════════

    function test_signerHasETH() public view {
        uint256 balance = signer.balance;
        console.log("Signer ETH balance:", balance);
        assertTrue(balance > 0, "Signer must have ETH for gas");
    }

    function test_wethContractExists() public view {
        uint256 codeSize;
        address weth = RobinhoodAddresses.WETH;
        assembly { codeSize := extcodesize(weth) }
        console.log("WETH code size:", codeSize);
        assertTrue(codeSize > 0, "WETH contract should exist on chain");
    }

    function test_wethBalanceOf() public view {
        IERC20 weth = IERC20(RobinhoodAddresses.WETH);
        uint256 balance = weth.balanceOf(signer);
        console.log("Signer WETH balance:", balance);
        // Just checking the call doesn't revert
    }

    // ═══════════════════════════════════════════════════════════
    //  Group B — Stock Token Read Tests (all 5 tokens)
    // ═══════════════════════════════════════════════════════════

    function test_tslaContractExists() public view {
        _assertContractExists(RobinhoodAddresses.TSLA, "TSLA");
    }

    function test_amznContractExists() public view {
        _assertContractExists(RobinhoodAddresses.AMZN, "AMZN");
    }

    function test_pltrContractExists() public view {
        _assertContractExists(RobinhoodAddresses.PLTR, "PLTR");
    }

    function test_nflxContractExists() public view {
        _assertContractExists(RobinhoodAddresses.NFLX, "NFLX");
    }

    function test_amdContractExists() public view {
        _assertContractExists(RobinhoodAddresses.AMD, "AMD");
    }

    function test_tslaBalanceOf() public view {
        _logBalance(RobinhoodAddresses.TSLA, "TSLA");
    }

    function test_amznBalanceOf() public view {
        _logBalance(RobinhoodAddresses.AMZN, "AMZN");
    }

    function test_pltrBalanceOf() public view {
        _logBalance(RobinhoodAddresses.PLTR, "PLTR");
    }

    function test_nflxBalanceOf() public view {
        _logBalance(RobinhoodAddresses.NFLX, "NFLX");
    }

    function test_amdBalanceOf() public view {
        _logBalance(RobinhoodAddresses.AMD, "AMD");
    }

    // ═══════════════════════════════════════════════════════════
    //  Group C — Conditional Token Interaction
    // ═══════════════════════════════════════════════════════════

    function test_tslaInteraction() public {
        IERC20 tsla = IERC20(RobinhoodAddresses.TSLA);
        uint256 balance = tsla.balanceOf(signer);

        if (balance > 0) {
            console.log("TSLA balance > 0, testing approve...");
            vm.prank(signer);
            tsla.approve(address(this), balance);
            uint256 allowance = tsla.allowance(signer, address(this));
            assertEq(allowance, balance, "Approve should set allowance");
            console.log("TSLA approve succeeded, allowance:", allowance);
        } else {
            console.log("=================================================");
            console.log("TSLA balance is 0. To get test tokens, visit:");
            console.log("https://faucet.testnet.chain.robinhood.com");
            console.log("=================================================");
        }
    }

    // ═══════════════════════════════════════════════════════════
    //  Group D — Bridge & Precompile Existence
    // ═══════════════════════════════════════════════════════════

    function test_gatewayRouterExists() public view {
        _assertContractExists(RobinhoodAddresses.GATEWAY_ROUTER, "GatewayRouter");
    }

    function test_multicallExists() public view {
        _assertContractExists(RobinhoodAddresses.MULTICALL, "Multicall");
    }

    // ── Helpers ───────────────────────────────────────────────

    function _assertContractExists(address addr, string memory name) internal view {
        uint256 codeSize;
        assembly { codeSize := extcodesize(addr) }
        console.log(string.concat(name, " code size:"), codeSize);
        assertTrue(codeSize > 0, string.concat(name, " contract should exist"));
    }

    function _logBalance(address token, string memory name) internal view {
        IERC20 erc20 = IERC20(token);
        uint256 bal = erc20.balanceOf(signer);
        console.log(string.concat(name, " balance of signer:"), bal);
    }
}
