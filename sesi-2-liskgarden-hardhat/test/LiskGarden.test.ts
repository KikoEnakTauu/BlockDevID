import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
import { network } from "hardhat";
import { getAddress, parseEventLogs } from "viem";

describe("LiskGarden", async () => {
  const { viem } = await network.connect();
  const publicClient = await viem.getPublicClient();

  let liskGarden: any;
  let gardenToken: any;
  let plantNFT: any;
  let gameItems: any;
  let owner: any;
  let user1: any;
  let user2: any;

  beforeEach(async () => {
    const [walletOwner, walletUser1, walletUser2] = await viem.getWalletClients();
    owner = walletOwner;
    user1 = walletUser1;
    user2 = walletUser2;

    // Deploy all contracts
    gardenToken = await viem.deployContract("GardenToken", [1_000_000n * 10n**18n]);
    plantNFT = await viem.deployContract("PlantNFT", []);
    gameItems = await viem.deployContract("GameItems", []);
    
    liskGarden = await viem.deployContract("LiskGarden", [
      gardenToken.address,
      plantNFT.address,
      gameItems.address
    ] as const);

    // Set up contract connections
    let hash = await gardenToken.write.setGameContract([liskGarden.address], {
      account: owner.account,
    });
    await publicClient.waitForTransactionReceipt({ hash });

    hash = await plantNFT.write.setGameContract([liskGarden.address], {
      account: owner.account,
    });
    await publicClient.waitForTransactionReceipt({ hash });

    hash = await plantNFT.write.setGardenToken([gardenToken.address], {
      account: owner.account,
    });
    await publicClient.waitForTransactionReceipt({ hash });

    // Give users some seed items for testing
    hash = await gameItems.write.adminMint([user1.account.address, 0n, 10n], {
      account: owner.account,
    });
    await publicClient.waitForTransactionReceipt({ hash });

    hash = await gameItems.write.adminMint([user2.account.address, 0n, 5n], {
      account: owner.account,
    });
    await publicClient.waitForTransactionReceipt({ hash });
  });

  describe("Deployment", () => {
    it("Should set correct contract addresses", async () => {
      const addresses = await liskGarden.read.getContractAddresses();
      
      assert.equal(getAddress(addresses[0]), getAddress(gardenToken.address));
      assert.equal(getAddress(addresses[1]), getAddress(plantNFT.address));
      assert.equal(getAddress(addresses[2]), getAddress(gameItems.address));
    });

    it("Should set owner correctly", async () => {
      const contractOwner = await liskGarden.read.owner();
      assert.equal(getAddress(contractOwner), getAddress(owner.account.address));
    });

    it("Should have correct game constants", async () => {
      const plantCost = await liskGarden.read.PLANT_COST();
      const seedItemId = await liskGarden.read.SEED_ITEM_ID();
      const waterCanItemId = await liskGarden.read.WATER_CAN_ITEM_ID();
      const fertilizerItemId = await liskGarden.read.FERTILIZER_ITEM_ID();
      
      assert.equal(plantCost, 1000000000000000n); // 0.001 ether
      assert.equal(seedItemId, 0n);
      assert.equal(waterCanItemId, 2n);
      assert.equal(fertilizerItemId, 1n);
    });
  });

  describe("Plant Seeding", () => {
    it("Should plant seed successfully", async () => {
      const plantCost = await liskGarden.read.PLANT_COST();
      
      const hash = await liskGarden.write.plantSeed(["Rose Garden", "Red Rose"], {
        account: user1.account,
        value: plantCost,
      });
      const receipt = await publicClient.waitForTransactionReceipt({ hash });

      // Check stats updated
      const totalPlantsMinted = await liskGarden.read.totalPlantsMinted();
      const userPlantsOwned = await liskGarden.read.totalPlantsOwned([user1.account.address]);
      const treasuryBalance = await liskGarden.read.treasuryBalance();
      
      assert.equal(totalPlantsMinted, 1n);
      assert.equal(userPlantsOwned, 1n);
      assert.equal(treasuryBalance, plantCost);

      // Check event emitted
      const logs = parseEventLogs({
        abi: liskGarden.abi,
        logs: receipt.logs,
        eventName: "PlantSeeded",
      });
      assert.equal(logs.length, 1);
      const event = logs[0] as any;
      assert.equal(event.args.name, "Rose Garden");
      assert.equal(event.args.species, "Red Rose");
    });

    it("Should fail plant seed without payment", async () => {
      await assert.rejects(
        liskGarden.write.plantSeed(["Rose Garden", "Red Rose"], {
          account: user1.account,
          value: 100n, // Too low
        }),
        { message: /Insufficient payment/ }
      );
    });

    it("Should fail plant seed without seed item", async () => {
      const plantCost = await liskGarden.read.PLANT_COST();
      
      // Use all seed items first
      for (let i = 0; i < 10; i++) {
        const hash = await liskGarden.write.plantSeed([`Plant ${i}`, "Test Species"], {
          account: user1.account,
          value: plantCost,
        });
        await publicClient.waitForTransactionReceipt({ hash });
      }

      // Try to plant without seed items
      await assert.rejects(
        liskGarden.write.plantSeed(["Final Plant", "Test Species"], {
          account: user1.account,
          value: plantCost,
        }),
        { message: /No seed item/ }
      );
    });

    it("Should trigger first plant achievement", async () => {
      const plantCost = await liskGarden.read.PLANT_COST();
      
      const hash = await liskGarden.write.plantSeed(["Achievement Plant", "Test Species"], {
        account: user1.account,
        value: plantCost,
      });
      const receipt = await publicClient.waitForTransactionReceipt({ hash });

      // Check achievement unlocked
      const hasAchievement = await liskGarden.read.achievements([user1.account.address, 0n]); // FIRST_PLANT
      assert.equal(hasAchievement, true);

      // Check event emitted
      const logs = parseEventLogs({
        abi: liskGarden.abi,
        logs: receipt.logs,
        eventName: "AchievementUnlocked",
      });
      assert.equal(logs.length, 1);
    });
  });

  describe("Plant Watering", () => {
    let plantId: bigint;

    beforeEach(async () => {
      // Plant a seed first
      const plantCost = await liskGarden.read.PLANT_COST();
      const hash = await liskGarden.write.plantSeed(["Water Test Plant", "Test Species"], {
        account: user1.account,
        value: plantCost,
      });
      await publicClient.waitForTransactionReceipt({ hash });
      plantId = 0n;
    });

    it("Should water plant successfully", async () => {
      const hash = await liskGarden.write.waterPlant([plantId], {
        account: user1.account,
      });
      const receipt = await publicClient.waitForTransactionReceipt({ hash });

      // Check event emitted
      const logs = parseEventLogs({
        abi: liskGarden.abi,
        logs: receipt.logs,
        eventName: "PlantWatered",
      });
      assert.equal(logs.length, 1);
    });

    it("Should water plant with water can item", async () => {
      // Give user water can item
      const hash1 = await gameItems.write.adminMint([user1.account.address, 2n, 1n], {
        account: owner.account,
      });
      await publicClient.waitForTransactionReceipt({ hash1 });

      const hash2 = await liskGarden.write.waterPlant([plantId], {
        account: user1.account,
      });
      await publicClient.waitForTransactionReceipt({ hash2 });

      // Check water can was consumed
      const waterCanBalance = await gameItems.read.balanceOf([user1.account.address, 2n]);
      assert.equal(waterCanBalance, 0n);
    });

    it("Should fail water plant if not owner", async () => {
      await assert.rejects(
        liskGarden.write.waterPlant([plantId], {
          account: user2.account,
        }),
        { message: /Not owner/ }
      );
    });
  });

  describe("Fertilizer Usage", () => {
    let plantId: bigint;

    beforeEach(async () => {
      // Plant a seed and give user fertilizer
      const plantCost = await liskGarden.read.PLANT_COST();
      let hash = await liskGarden.write.plantSeed(["Fertilizer Test Plant", "Test Species"], {
        account: user1.account,
        value: plantCost,
      });
      await publicClient.waitForTransactionReceipt({ hash });
      plantId = 0n;

      // Give user fertilizer item
      hash = await gameItems.write.adminMint([user1.account.address, 1n, 3n], {
        account: owner.account,
      });
      await publicClient.waitForTransactionReceipt({ hash });
    });

    it("Should use fertilizer successfully", async () => {
      const hash = await liskGarden.write.useFertilizer([plantId], {
        account: user1.account,
      });
      const receipt = await publicClient.waitForTransactionReceipt({ hash });

      // Check event emitted
      const logs = parseEventLogs({
        abi: liskGarden.abi,
        logs: receipt.logs,
        eventName: "FertilizerUsed",
      });
      assert.equal(logs.length, 1);
    });

    it("Should fail use fertilizer without item", async () => {
      // Use all fertilizer items first
      for (let i = 0; i < 3; i++) {
        const hash = await liskGarden.write.useFertilizer([plantId], {
          account: user1.account,
        });
        await publicClient.waitForTransactionReceipt({ hash });
      }

      // Try to use fertilizer without items
      await assert.rejects(
        liskGarden.write.useFertilizer([plantId], {
          account: user1.account,
        }),
        { message: /No fertilizer/ }
      );
    });
  });

  describe("Plant Harvesting", () => {
    let plantId: bigint;

    beforeEach(async () => {
      // Create a mature plant for testing
      const hash = await plantNFT.write.mintPlantCustom([user1.account.address, "Harvest Plant", "Test Species", 1], {
        account: owner.account,
      });
      await publicClient.waitForTransactionReceipt({ hash });
      plantId = 0n;

      // Update user's plant count for achievements
      const updateHash = await liskGarden.write.plantSeed(["Dummy Plant", "Test Species"], {
        account: user1.account,
        value: await liskGarden.read.PLANT_COST(),
      });
      await publicClient.waitForTransactionReceipt({ hash: updateHash });
    });

    it("Should fail harvest immature plant", async () => {
      await assert.rejects(
        liskGarden.write.harvestPlant([plantId], {
          account: user1.account,
        }),
        { message: /Cannot harvest yet/ }
      );
    });

    it("Should fail harvest if not owner", async () => {
      await assert.rejects(
        liskGarden.write.harvestPlant([plantId], {
          account: user2.account,
        }),
        { message: /Not owner/ }
      );
    });
  });

  describe("Batch Operations", () => {
    beforeEach(async () => {
      // Create multiple plants for batch testing
      const plantCost = await liskGarden.read.PLANT_COST();
      for (let i = 0; i < 3; i++) {
        const hash = await liskGarden.write.plantSeed([`Batch Plant ${i}`, "Test Species"], {
          account: user1.account,
          value: plantCost,
        });
        await publicClient.waitForTransactionReceipt({ hash });
      }
    });

    it("Should fail harvest all with no mature plants", async () => {
      await assert.rejects(
        liskGarden.write.harvestAll([], {
          account: user1.account,
        }),
        { message: /No plants ready for harvest/ }
      );
    });
  });

  describe("Achievement System", () => {
    it("Should unlock tenth plant achievement", async () => {
      const plantCost = await liskGarden.read.PLANT_COST();
      
      // Plant 10 plants to trigger achievement
      for (let i = 0; i < 10; i++) {
        const hash = await liskGarden.write.plantSeed([`Achievement Plant ${i}`, "Test Species"], {
          account: user1.account,
          value: plantCost,
        });
        await publicClient.waitForTransactionReceipt({ hash });
      }

      // Check tenth plant achievement
      const hasTenthPlant = await liskGarden.read.achievements([user1.account.address, 1n]); // TENTH_PLANT
      assert.equal(hasTenthPlant, true);
    });

    it("Should get player achievements", async () => {
      const plantCost = await liskGarden.read.PLANT_COST();
      
      // Plant one to trigger first achievement
      const hash = await liskGarden.write.plantSeed(["Achievement Plant", "Test Species"], {
        account: user1.account,
        value: plantCost,
      });
      await publicClient.waitForTransactionReceipt({ hash });

      const achievements = await liskGarden.read.getPlayerAchievements([user1.account.address]);
      assert.equal(achievements[0][0], true); // First plant achievement unlocked
      assert.equal(achievements[0][1], false); // Tenth plant achievement not unlocked
    });
  });

  describe("Statistics and Analytics", () => {
    beforeEach(async () => {
      // Create some game activity
      const plantCost = await liskGarden.read.PLANT_COST();
      const hash = await liskGarden.write.plantSeed(["Stats Plant", "Test Species"], {
        account: user1.account,
        value: plantCost,
      });
      await publicClient.waitForTransactionReceipt({ hash });
    });

    it("Should get game stats", async () => {
      const gameStats = await liskGarden.read.getGameStats();
      
      assert.equal(gameStats.totalPlantsMinted, 1n);
      assert.equal(gameStats.totalHarvests, 0n);
      assert.equal(gameStats.totalGDNMinted, 0n);
    });

    it("Should get player stats", async () => {
      const playerStats = await liskGarden.read.getPlayerStats([user1.account.address]);
      
      assert.equal(playerStats[0], 1n); // plantsOwned
      assert.equal(playerStats[1], 0n); // totalHarvestedAmount
      assert.equal(playerStats[2], 1n); // achievementCount (first plant)
    });

    it("Should get top farmers", async () => {
      const topFarmers = await liskGarden.read.getTopFarmers([5n]);
      
      // Should return empty arrays as placeholder implementation
      assert.equal(topFarmers[0].length, 0);
      assert.equal(topFarmers[1].length, 0);
    });
  });

  describe("Treasury Management", () => {
    beforeEach(async () => {
      // Add some funds to treasury
      const plantCost = await liskGarden.read.PLANT_COST();
      const hash = await liskGarden.write.plantSeed(["Treasury Plant", "Test Species"], {
        account: user1.account,
        value: plantCost,
      });
      await publicClient.waitForTransactionReceipt({ hash });
    });

    it("Should withdraw treasury funds", async () => {
      const treasuryBefore = await liskGarden.read.treasuryBalance();
      assert(treasuryBefore > 0n, "Treasury should have funds");

      const hash = await liskGarden.write.withdraw([], {
        account: owner.account,
      });
      const receipt = await publicClient.waitForTransactionReceipt({ hash });

      const treasuryAfter = await liskGarden.read.treasuryBalance();
      assert.equal(treasuryAfter, 0n);

      // Check event emitted
      const logs = parseEventLogs({
        abi: liskGarden.abi,
        logs: receipt.logs,
        eventName: "TreasuryUpdated",
      });
      assert.equal(logs.length, 1);
    });

    it("Should fail withdraw if not owner", async () => {
      await assert.rejects(
        liskGarden.write.withdraw([], {
          account: user1.account,
        }),
        { message: /Only owner/ }
      );
    });

    it("Should receive ETH and update treasury", async () => {
      const amount = 1000000000000000n; // 0.001 ether
      
      const hash = await user1.sendTransaction({
        to: liskGarden.address,
        value: amount,
      });
      const receipt = await publicClient.waitForTransactionReceipt({ hash });

      const treasuryBalance = await liskGarden.read.treasuryBalance();
      assert(treasuryBalance >= amount, "Treasury should be updated");

      // Check event emitted
      const logs = parseEventLogs({
        abi: liskGarden.abi,
        logs: receipt.logs,
        eventName: "TreasuryUpdated",
      });
      assert.equal(logs.length, 1);
    });
  });

  describe("Emergency Functions", () => {
    it("Should call emergency pause", async () => {
      const hash = await liskGarden.write.emergencyPause([], {
        account: owner.account,
      });
      await publicClient.waitForTransactionReceipt({ hash });
      
      // Should complete without error (placeholder implementation)
      assert(true);
    });

    it("Should fail emergency pause if not owner", async () => {
      await assert.rejects(
        liskGarden.write.emergencyPause([], {
          account: user1.account,
        }),
        { message: /Only owner/ }
      );
    });
  });
});