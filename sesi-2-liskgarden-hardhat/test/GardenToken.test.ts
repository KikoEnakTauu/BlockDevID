import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
import { network } from "hardhat";
import { getAddress, parseEventLogs } from "viem";

describe("GardenToken", async () => {
  const { viem } = await network.connect();
  const publicClient = await viem.getPublicClient();

  let gardenToken: any;
  let owner: any;
  let gameContract: any;
  let user1: any;
  let user2: any;

  beforeEach(async () => {
    const [walletOwner, walletGameContract, walletUser1, walletUser2] = await viem.getWalletClients();
    owner = walletOwner;
    gameContract = walletGameContract;
    user1 = walletUser1;
    user2 = walletUser2;

    // Deploy with initial supply of 1,000,000 GDN
    gardenToken = await viem.deployContract("GardenToken", [1_000_000n * 10n**18n]);
  });

  describe("Deployment", () => {
    it("Should set correct token metadata", async () => {
      const name = await gardenToken.read.name();
      const symbol = await gardenToken.read.symbol();
      const decimals = await gardenToken.read.decimals();
      
      assert.equal(name, "Garden Token");
      assert.equal(symbol, "GDN");
      assert.equal(decimals, 18);
    });

    it("Should assign initial supply to owner", async () => {
      const ownerBalance = await gardenToken.read.balanceOf([owner.account.address]);
      const totalSupply = await gardenToken.read.totalSupply();
      
      assert.equal(ownerBalance, 1_000_000n * 10n**18n);
      assert.equal(totalSupply, 1_000_000n * 10n**18n);
    });

    it("Should set owner correctly", async () => {
      const contractOwner = await gardenToken.read.owner();
      assert.equal(getAddress(contractOwner), getAddress(owner.account.address));
    });
  });

  describe("Admin Functions", () => {
    it("Should set game contract", async () => {
      const hash = await gardenToken.write.setGameContract([gameContract.account.address], {
        account: owner.account,
      });
      await publicClient.waitForTransactionReceipt({ hash });

      const setGameContract = await gardenToken.read.gameContract();
      assert.equal(getAddress(setGameContract), getAddress(gameContract.account.address));
    });

    it("Should pause and unpause contract", async () => {
      // Pause
      let hash = await gardenToken.write.pause([], { account: owner.account });
      await publicClient.waitForTransactionReceipt({ hash });
      
      const paused = await gardenToken.read.paused();
      assert.equal(paused, true);

      // Unpause
      hash = await gardenToken.write.unpause([], { account: owner.account });
      await publicClient.waitForTransactionReceipt({ hash });
      
      const unpaused = await gardenToken.read.paused();
      assert.equal(unpaused, false);
    });

    it("Should reject non-owner admin calls", async () => {
      await assert.rejects(
        gardenToken.write.setGameContract([gameContract.account.address], {
          account: user1.account,
        }),
        { message: /Only owner/ }
      );
    });
  });

  describe("Transfer Functions", () => {
    it("Should transfer tokens between accounts", async () => {
      const transferAmount = 1000n * 10n**18n;
      
      const hash = await gardenToken.write.transfer([user1.account.address, transferAmount], {
        account: owner.account,
      });
      await publicClient.waitForTransactionReceipt({ hash });

      const user1Balance = await gardenToken.read.balanceOf([user1.account.address]);
      assert.equal(user1Balance, transferAmount);
    });

    it("Should approve and transferFrom", async () => {
      const approveAmount = 500n * 10n**18n;
      const transferAmount = 300n * 10n**18n;

      // Approve
      let hash = await gardenToken.write.approve([user1.account.address, approveAmount], {
        account: owner.account,
      });
      await publicClient.waitForTransactionReceipt({ hash });

      const allowance = await gardenToken.read.allowance([owner.account.address, user1.account.address]);
      assert.equal(allowance, approveAmount);

      // TransferFrom
      hash = await gardenToken.write.transferFrom([owner.account.address, user2.account.address, transferAmount], {
        account: user1.account,
      });
      await publicClient.waitForTransactionReceipt({ hash });

      const user2Balance = await gardenToken.read.balanceOf([user2.account.address]);
      assert.equal(user2Balance, transferAmount);
    });

    it("Should fail transfer when paused", async () => {
      // Pause contract
      let hash = await gardenToken.write.pause([], { account: owner.account });
      await publicClient.waitForTransactionReceipt({ hash });

      await assert.rejects(
        gardenToken.write.transfer([user1.account.address, 100n], {
          account: owner.account,
        }),
        { message: /Contract is paused/ }
      );
    });
  });

  describe("Mint and Burn Functions", () => {
    beforeEach(async () => {
      // Set game contract for minting tests
      const hash = await gardenToken.write.setGameContract([gameContract.account.address], {
        account: owner.account,
      });
      await publicClient.waitForTransactionReceipt({ hash });
    });

    it("Should mint reward tokens", async () => {
      const mintAmount = 100n * 10n**18n;
      
      const hash = await gardenToken.write.mintReward([user1.account.address, mintAmount], {
        account: gameContract.account,
      });
      await publicClient.waitForTransactionReceipt({ hash });

      const user1Balance = await gardenToken.read.balanceOf([user1.account.address]);
      assert.equal(user1Balance, mintAmount);
    });

    it("Should calculate reward correctly", async () => {
      const commonReward = await gardenToken.read.calculateReward([1, 3]); // Common, mature
      const legendaryReward = await gardenToken.read.calculateReward([4, 3]); // Legendary, mature
      
      assert.equal(commonReward, 10n * 10n**18n); // 10 GDN
      assert.equal(legendaryReward, 50n * 10n**18n); // 50 GDN
    });

    it("Should burn tokens with cooldown", async () => {
      // First give user some tokens
      let hash = await gardenToken.write.transfer([user1.account.address, 100n * 10n**18n], {
        account: owner.account,
      });
      await publicClient.waitForTransactionReceipt({ hash });

      // Burn tokens
      const burnAmount = 20n * 10n**18n;
      hash = await gardenToken.write.burn([burnAmount], {
        account: user1.account,
      });
      await publicClient.waitForTransactionReceipt({ hash });

      const user1Balance = await gardenToken.read.balanceOf([user1.account.address]);
      const totalBurned = await gardenToken.read.totalBurned();
      
      assert.equal(user1Balance, 80n * 10n**18n);
      assert.equal(totalBurned, burnAmount);
    });

    it("Should reject mint from non-game contract", async () => {
      await assert.rejects(
        gardenToken.write.mintReward([user1.account.address, 100n], {
          account: user1.account,
        }),
        { message: /Only game contract/ }
      );
    });
  });

  describe("Analytics Functions", () => {
    it("Should return correct tokenomics", async () => {
      const tokenomics = await gardenToken.read.getTokenomics();
      
      assert.equal(tokenomics[0], 1_000_000n * 10n**18n); // totalSupply
      assert.equal(tokenomics[1], 100_000_000n * 10n**18n); // maxSupply
      assert.equal(tokenomics[2], 0n); // totalBurned
    });

    it("Should calculate burn rate correctly", async () => {
      const initialBurnRate = await gardenToken.read.burnRate();
      assert.equal(initialBurnRate, 0n); // No burns yet
    });
  });
});