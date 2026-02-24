import { ethers } from "ethers";
import { config } from "../config";

// Minimal ABIs for keeper operations
const PERP_ENGINE_ABI = [
    "function getUserPositionKeys(address user) view returns (bytes32[])",
    "function positions(bytes32) view returns (address trader, address indexToken, bool isLong, uint256 collateral, uint256 size, uint256 entryPrice, uint256 entryFundingRate, uint256 openedAt)",
    "function isLiquidatable(bytes32 key) view returns (bool)",
    "function liquidatePosition(bytes32 key)",
    "function updateFundingRate(address token)",
    "function getMarket(address token) view returns (uint256 longOI, uint256 shortOI, int256 fundingRate, uint256 lastUpdate)",
    "function getSupportedTokens() view returns (address[])",
    "function positionCount() view returns (uint256)",
    "event PositionOpened(bytes32 indexed key, address indexed trader, address token, bool isLong, uint256 collateral, uint256 size, uint256 entryPrice)",
    "event PositionLiquidated(bytes32 indexed key, address indexed trader, address indexed keeper, uint256 remainingCollateral)",
];

const ORACLE_ABI = [
    "function getPrice(address token) view returns (uint256)",
    "function isStale(address token) view returns (bool)",
];

export function getProvider(): ethers.JsonRpcProvider {
    return new ethers.JsonRpcProvider(config.rpcUrl);
}

export function getWallet(): ethers.Wallet {
    const provider = getProvider();
    return new ethers.Wallet(config.privateKey, provider);
}

export function getPerpEngine(signerOrProvider?: ethers.Signer | ethers.Provider): ethers.Contract {
    return new ethers.Contract(
        config.perpEngineAddress,
        PERP_ENGINE_ABI,
        signerOrProvider || getProvider()
    );
}

export function getOracleRouter(signerOrProvider?: ethers.Signer | ethers.Provider): ethers.Contract {
    return new ethers.Contract(
        config.oracleRouterAddress,
        ORACLE_ABI,
        signerOrProvider || getProvider()
    );
}
