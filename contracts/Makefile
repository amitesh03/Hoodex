-include .env

.PHONY: build test-local test-fork deploy verify interact-tsla clean

# ── Build ────────────────────────────────────────────────
build:
	wsl -d Ubuntu -- bash -lc "export PATH=\$$HOME/.foundry/bin:\$$PATH && cd /mnt/c/Users/umapa/Desktop/Hoodex/contracts && forge build"

# ── Local Unit Tests (no network) ────────────────────────
test-local:
	wsl -d Ubuntu -- bash -lc "export PATH=\$$HOME/.foundry/bin:\$$PATH && cd /mnt/c/Users/umapa/Desktop/Hoodex/contracts && forge test --match-path 'test/unit/*' -vv"

# ── Fork Integration Tests (Robinhood Testnet) ───────────
test-fork:
	wsl -d Ubuntu -- bash -lc "export PATH=\$$HOME/.foundry/bin:\$$PATH && cd /mnt/c/Users/umapa/Desktop/Hoodex/contracts && source .env && forge test --match-path 'test/integration/*' --fork-url \$$RH_RPC_URL -vv"

# ── Deploy to Robinhood Testnet ──────────────────────────
deploy:
	wsl -d Ubuntu -- bash -lc "export PATH=\$$HOME/.foundry/bin:\$$PATH && cd /mnt/c/Users/umapa/Desktop/Hoodex/contracts && source .env && forge script script/Deploy.s.sol:DeployScript --rpc-url \$$RH_RPC_URL --private-key \$$PRIVATE_KEY --broadcast --slow -vvvv"

# ── Verify Contract on Explorer ──────────────────────────
# Usage: make verify ADDR=0x... CONTRACT=src/MyContract.sol:MyContract
verify:
	wsl -d Ubuntu -- bash -lc "export PATH=\$$HOME/.foundry/bin:\$$PATH && cd /mnt/c/Users/umapa/Desktop/Hoodex/contracts && forge verify-contract $(ADDR) $(CONTRACT) --chain-id 46630 --verifier-url https://explorer.testnet.chain.robinhood.com/api"

# ── Query TSLA Balance ───────────────────────────────────
# Usage: make interact-tsla WALLET=0x...
interact-tsla:
	wsl -d Ubuntu -- bash -lc "export PATH=\$$HOME/.foundry/bin:\$$PATH && cd /mnt/c/Users/umapa/Desktop/Hoodex/contracts && source .env && cast call 0xC9f9c86933092BbbfFF3CCb4b105A4A94bf3Bd4E 'balanceOf(address)(uint256)' $(WALLET) --rpc-url \$$RH_RPC_URL"

# ── Clean ────────────────────────────────────────────────
clean:
	wsl -d Ubuntu -- bash -lc "export PATH=\$$HOME/.foundry/bin:\$$PATH && cd /mnt/c/Users/umapa/Desktop/Hoodex/contracts && forge clean"
