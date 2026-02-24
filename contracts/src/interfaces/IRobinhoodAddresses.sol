// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title RobinhoodAddresses — All on-chain contract addresses for Robinhood Chain Testnet
library RobinhoodAddresses {

    // ── Stock Tokens ───────────────────────────────────────────
    address constant TSLA = 0xC9f9c86933092BbbfFF3CCb4b105A4A94bf3Bd4E;
    address constant AMZN = 0x5884aD2f920c162CFBbACc88C9C51AA75eC09E02;
    address constant PLTR = 0x1FBE1a0e43594b3455993B5dE5Fd0A7A266298d0;
    address constant NFLX = 0x3b8262A63d25f0477c4DDE23F83cfe22Cb768C93;
    address constant AMD  = 0x71178BAc73cBeb415514eB542a8995b82669778d;

    // ── L2 Tokens ──────────────────────────────────────────────
    address constant WETH = 0x7943e237c7F95DA44E0301572D358911207852Fa;

    // ── L2 Bridge ──────────────────────────────────────────────
    address constant GATEWAY_ROUTER     = 0x77bF00A6A90c600f214b34BAFBB7918c0cF113A8;
    address constant ERC20_GATEWAY      = 0x8689aFB9086734e12beA6b5DF541a1da252Ea32a;
    address constant ARB_CUSTOM_GATEWAY = 0xE4EE9C15e2cA44136796342e31b67d953E67a70b;
    address constant WETH_GATEWAY       = 0x5A8F55202A625D12FFCb76F857FE4563bC8Ce413;
    address constant MULTICALL          = 0xa432504b6F04Cafe775b09D8AA92e8dbe41Ec7a8;

    // ── L2 Precompiles ─────────────────────────────────────────
    address constant ARB_SYS            = 0x0000000000000000000000000000000000000064;
    address constant ARB_GAS_INFO       = 0x000000000000000000000000000000000000006C;
    address constant ARB_RETRYABLE_TX   = 0x000000000000000000000000000000000000006E;
    address constant NODE_INTERFACE     = 0x00000000000000000000000000000000000000C8;
}
