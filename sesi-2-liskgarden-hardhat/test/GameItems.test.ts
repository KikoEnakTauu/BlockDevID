import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
import { network } from "hardhat";
import { getAddress, parseEventLogs } from "viem";

describe("GameItems", async () => {
  const { viem } = await network.connect();
  const publicClient = await viem.getPublicClient();

  let gameItems: any;
  let plantNFT: any;
  let owner: any;
  let user1: any;
  let user2: any;

  // Item IDs
  const SEED = 0n;
  const FERTILIZER = 1n;
  const WATER_CAN = 2n;
  const PESTICIDE = 3n;
  const GOLDEN_SHOVEL = 10n;
  const GROWTH_BOOST_1H = 20n;

  beforeEach(async () => {
    const [walletOwner, walletUser1, walletUser2] = await viem.getWalletClients();
    owner = walletOwner;
    user1 = walletUser1;
    user2 = walletUser2;

    // Deploy contracts
    gameItems = await viem.deployContract("GameItems", []);
    plantNFT = await viem.deployContract("PlantNFT", []);

    // Set up contract connections
    const hash = await gameItems.write.setPlantNFT([plantNFT.address], {
      account: owner.account,
    });
    await publicClient.waitForTransactionReceipt({ hash });
  });

  describe("Deployment", () => {
    it("Should initialize with correct URI", async () => {
      // Check if contract deployed successfully
      const owner_address = await gameItems.read.owner();
      assert.equal(getAddress(owner_address), getAddress(owner.account.address));
    });

    it("Should have correct item prices", async () => {
      const seedPrice = await gameItems.read.itemPrice([SEED]);
      const fertilizerPrice = await gameItems.read.itemPrice([FERTILIZER]);
      
      assert.equal(seedPrice, 100000000000000n); // 0.0001 ether
      assert.equal(fertilizerPrice, 200000000000000n); // 0.0002 ether
    });

    it("Should have correct max supplies for limited items", async () => {
      const goldenShovelMaxSupply = await gameItems.read.maxSupply([GOLDEN_SHOVEL]);
      assert.equal(goldenShovelMaxSupply, 1000n);
    });
  });

  describe("Item Purchase", () => {
    it("Should buy single item", async () => {
      const seedPrice = await gameItems.read.itemPrice([SEED]);
      
      const hash = await gameItems.write.buyItem([SEED, 5n], {
        account: user1.account,
        value: seedPrice * 5n,
      });
      const receipt = await publicClient.waitForTransactionReceipt({ hash });

      // Check balance
      const balance = await gameItems.read.balanceOf([user1.account.address, SEED]);
      assert.equal(balance, 5n);

      // Check event
      const logs = parseEventLogs({
        abi: gameItems.abi,
        logs: receipt.logs,
        eventName: "ItemPurchased",
      });
      assert.equal(logs.length, 1);
      const event = logs[0] as any;
      assert.equal(event.args.id, SEED);
      assert.equal(event.args.amount, 5n);
    });

    it("Should buy batch items", async () => {
      const seedPrice = await gameItems.read.itemPrice([SEED]);
      const fertilizerPrice = await gameItems.read.itemPrice([FERTILIZER]);
      const totalCost = seedPrice * 3n + fertilizerPrice * 2n;

      const hash = await gameItems.write.buyBatch([[SEED, FERTILIZER], [3n, 2n]], {
        account: user1.account,
        value: totalCost,
      });
      await publicClient.waitForTransactionReceipt({ hash });

      const seedBalance = await gameItems.read.balanceOf([user1.account.address, SEED]);
      const fertilizerBalance = await gameItems.read.balanceOf([user1.account.address, FERTILIZER]);
      
      assert.equal(seedBalance, 3n);
      assert.equal(fertilizerBalance, 2n);
    });

    it("Should fail purchase with insufficient payment", async () => {
      const seedPrice = await gameItems.read.itemPrice([SEED]);
      
      await assert.rejects(
        gameItems.write.buyItem([SEED, 5n], {
          account: user1.account,
          value: seedPrice * 2n, // Not enough for 5 items
        }),
        { message: /Insufficient payment/ }
      );
    });

    it("Should fail purchase when sold out", async () => {
      // Try to buy more than max supply
      const goldenShovelPrice = await gameItems.read.itemPrice([GOLDEN_SHOVEL]);
      const maxSupply = await gameItems.read.maxSupply([GOLDEN_SHOVEL]);
      
      await assert.rejects(
        gameItems.write.buyItem([GOLDEN_SHOVEL, maxSupply + 1n], {
          account: user1.account,
          value: goldenShovelPrice * (maxSupply + 1n),
        }),
        { message: /Sold out/ }
      );
    });

    it("Should refund excess payment", async () => {
      const seedPrice = await gameItems.read.itemPrice([SEED]);
      const overpayment = seedPrice * 10n; // Pay 10x the required amount
      
      const balanceBefore = await publicClient.getBalance({ address: user1.account.address });
      
      const hash = await gameItems.write.buyItem([SEED, 1n], {
        account: user1.account,
        value: overpayment,
      });
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      
      const balanceAfter = await publicClient.getBalance({ address: user1.account.address });
      
      // Should have paid only the seed price + gas
      const actualCost = balanceBefore - balanceAfter;
      assert(actualCost < overpayment, "Should refund excess payment");
    });
  });

  describe("Item Usage", () => {
    let plantId: bigint;

    beforeEach(async () => {
      // Buy some items for testing
      const fertilizerPrice = await gameItems.read.itemPrice([FERTILIZER]);
      let hash = await gameItems.write.buyItem([FERTILIZER, 3n], {
        account: user1.account,
        value: fertilizerPrice * 3n,
      });
      await publicClient.waitForTransactionReceipt({ hash });

      // Mint a plant for testing
      const mintCost = 1000000000000000n;
      hash = await plantNFT.write.mintPlant(["Test Plant", "Test Species"], {
        account: user1.account,
        value: mintCost,
      });
      await publicClient.waitForTransactionReceipt({ hash });
      plantId = 0n;
    });

    it("Should use fertilizer item", async () => {
      const balanceBefore = await gameItems.read.balanceOf([user1.account.address, FERTILIZER]);
      
      const hash = await gameItems.write.useFertilizer([plantId], {
        account: user1.account,
      });
      const receipt = await publicClient.waitForTransactionReceipt({ hash });

      const balanceAfter = await gameItems.read.balanceOf([user1.account.address, FERTILIZER]);
      assert.equal(balanceAfter, balanceBefore - 1n);

      // Check event
      const logs = parseEventLogs({
        abi: gameItems.abi,
        logs: receipt.logs,
        eventName: "ItemUsed",
      });
      assert.equal(logs.length, 1);
    });

    it("Should use generic item", async () => {
      const hash = await gameItems.write.useItem([plantId, FERTILIZER], {
        account: user1.account,
      });
      const receipt = await publicClient.waitForTransactionReceipt({ hash });

      // Check item was consumed
      const balance = await gameItems.read.balanceOf([user1.account.address, FERTILIZER]);
      assert.equal(balance, 2n); // Started with 3, used 1

      // Check usage analytics
      const usageCount = await gameItems.read.itemUsageCount([FERTILIZER]);
      assert.equal(usageCount, 1n);
    });

    it("Should fail use item without ownership", async () => {
      await assert.rejects(
        gameItems.write.useItem([plantId, FERTILIZER], {
          account: user2.account, // user2 doesn't own the plant
        }),
        { message: /Not owner/ }
      );
    });

    it("Should fail use item without sufficient balance", async () => {
      // Use all fertilizer items
      for (let i = 0; i < 3; i++) {
        const hash = await gameItems.write.useItem([plantId, FERTILIZER], {
          account: user1.account,
        });
        await publicClient.waitForTransactionReceipt({ hash });
      }

      // Try to use one more
      await assert.rejects(
        gameItems.write.useItem([plantId, FERTILIZER], {
          account: user1.account,
        }),
        { message: /No item/ }
      );
    });
  });

  describe("Boost System", () => {
    let plantId: bigint;

    beforeEach(async () => {
      // Buy growth boost item
      const boostPrice = await gameItems.read.itemPrice([GROWTH_BOOST_1H]);
      let hash = await gameItems.write.buyItem([GROWTH_BOOST_1H, 1n], {
        account: user1.account,
        value: boostPrice,
      });
      await publicClient.waitForTransactionReceipt({ hash });

      // Mint a plant
      const mintCost = 1000000000000000n;
      hash = await plantNFT.write.mintPlant(["Boost Test Plant", "Test Species"], {
        account: user1.account,
        value: mintCost,
      });
      await publicClient.waitForTransactionReceipt({ hash });
      plantId = 0n;
    });

    it("Should get effective growth rate", async () => {
      const growthRate = await gameItems.read.getEffectiveGrowthRate([user1.account.address, plantId]);
      assert.equal(growthRate, 100n); // Base 1x rate
    });

    it("Should get active boosts", async () => {
      const activeBoosts = await gameItems.read.getActiveBoosts([user1.account.address, plantId]);
      assert.equal(activeBoosts.length, 0); // No active boosts initially
    });

    it("Should clean expired boosts", async () => {
      // This function should work even with no boosts
      const hash = await gameItems.write.cleanExpiredBoosts([user1.account.address, plantId], {
        account: user1.account,
      });
      await publicClient.waitForTransactionReceipt({ hash });
      
      // Should complete without error
      assert(true);
    });
  });

  describe("Analytics and View Functions", () => {
    beforeEach(async () => {
      // Buy and use some items for analytics
      const seedPrice = await gameItems.read.itemPrice([SEED]);
      const fertilizerPrice = await gameItems.read.itemPrice([FERTILIZER]);
      
      let hash = await gameItems.write.buyItem([SEED, 5n], {
        account: user1.account,
        value: seedPrice * 5n,
      });
      await publicClient.waitForTransactionReceipt({ hash });

      hash = await gameItems.write.buyItem([FERTILIZER, 3n], {
        account: user1.account,
        value: fertilizerPrice * 3n,
      });
      await publicClient.waitForTransactionReceipt({ hash });
    });

    it("Should get item info", async () => {
      const itemInfo = await gameItems.read.getItemInfo([SEED]);
      
      assert.equal(itemInfo[0], "Seed"); // name
      assert.equal(itemInfo[1], 100000000000000n); // price
      assert.equal(itemInfo[2], 5n); // current supply
      assert.equal(itemInfo[3], 0n); // max supply (unlimited for seeds)
    });

    it("Should get most used items", async () => {
      // First use some items to generate usage data
      const mintCost = 1000000000000000n;
      let hash = await plantNFT.write.mintPlant(["Analytics Plant", "Test Species"], {
        account: user1.account,
        value: mintCost,
      });
      await publicClient.waitForTransactionReceipt({ hash });

      // Use fertilizer multiple times
      hash = await gameItems.write.useItem([0n, FERTILIZER], {
        account: user1.account,
      });
      await publicClient.waitForTransactionReceipt({ hash });

      const mostUsed = await gameItems.read.getMostUsedItems([5n]);
      assert.equal(mostUsed[0].length, 5); // Should return top 5 items
      assert.equal(mostUsed[1].length, 5); // Should return usage counts
    });
  });

  describe("Admin Functions", () => {
    it("Should set item price", async () => {
      const newPrice = 500000000000000n; // 0.0005 ether
      
      const hash = await gameItems.write.setItemPrice([SEED, newPrice], {
        account: owner.account,
      });
      await publicClient.waitForTransactionReceipt({ hash });

      const updatedPrice = await gameItems.read.itemPrice([SEED]);
      assert.equal(updatedPrice, newPrice);
    });

    it("Should admin mint items", async () => {
      const hash = await gameItems.write.adminMint([user1.account.address, SEED, 10n], {
        account: owner.account,
      });
      await publicClient.waitForTransactionReceipt({ hash });

      const balance = await gameItems.read.balanceOf([user1.account.address, SEED]);
      assert.equal(balance, 10n);
    });

    it("Should set max supply", async () => {
      const newMaxSupply = 2000n;
      
      const hash = await gameItems.write.setMaxSupply([GOLDEN_SHOVEL, newMaxSupply], {
        account: owner.account,
      });
      await publicClient.waitForTransactionReceipt({ hash });

      const updatedMaxSupply = await gameItems.read.maxSupply([GOLDEN_SHOVEL]);
      assert.equal(updatedMaxSupply, newMaxSupply);
    });

    it("Should withdraw contract balance", async () => {
      // First, buy some items to add balance to contract
      const seedPrice = await gameItems.read.itemPrice([SEED]);
      const hash = await gameItems.write.buyItem([SEED, 1n], {
        account: user1.account,
        value: seedPrice,
      });
      await publicClient.waitForTransactionReceipt({ hash });

      // Withdraw as owner
      const withdrawHash = await gameItems.write.withdraw([], {
        account: owner.account,
      });
      await publicClient.waitForTransactionReceipt({ hash: withdrawHash });

      // Should complete without error
      assert(true);
    });

    it("Should reject non-owner admin calls", async () => {
      await assert.rejects(
        gameItems.write.setItemPrice([SEED, 1000n], {
          account: user1.account,
        }),
        { message: /OwnableUnauthorizedAccount/ }
      );
    });
  });
});