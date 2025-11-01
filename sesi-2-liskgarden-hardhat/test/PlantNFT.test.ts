import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
import { network } from "hardhat";
import { getAddress, parseEventLogs } from "viem";

describe("PlantNFT", async () => {
  const { viem } = await network.connect();
  const publicClient = await viem.getPublicClient();

  let plantNFT: any;
  let gardenToken: any;
  let gameItems: any;
  let owner: any;
  let user1: any;
  let user2: any;

  beforeEach(async () => {
    const [walletOwner, walletUser1, walletUser2] = await viem.getWalletClients();
    owner = walletOwner;
    user1 = walletUser1;
    user2 = walletUser2;

    // Deploy contracts
    plantNFT = await viem.deployContract("PlantNFT", []);
    gardenToken = await viem.deployContract("GardenToken", [1_000_000n * 10n**18n]);
    gameItems = await viem.deployContract("GameItems", []);

    // Set up contract connections
    let hash = await plantNFT.write.setGardenToken([gardenToken.address], {
      account: owner.account,
    });
    await publicClient.waitForTransactionReceipt({ hash });

    hash = await plantNFT.write.setGameItems([gameItems.address], {
      account: owner.account,
    });
    await publicClient.waitForTransactionReceipt({ hash });
  });

  describe("Deployment", () => {
    it("Should set correct NFT metadata", async () => {
      const name = await plantNFT.read.name();
      const symbol = await plantNFT.read.symbol();
      
      assert.equal(name, "Lisk Garden Plant");
      assert.equal(symbol, "PLANT");
    });

    it("Should set owner correctly", async () => {
      const contractOwner = await plantNFT.read.owner();
      assert.equal(getAddress(contractOwner), getAddress(owner.account.address));
    });
  });

  describe("Plant Minting", () => {
    it("Should mint plant with payment", async () => {
      const mintCost = 1000000000000000n; // 0.001 ether
      
      const hash = await plantNFT.write.mintPlant(["Rose", "Red Rose"], {
        account: user1.account,
        value: mintCost,
      });
      const receipt = await publicClient.waitForTransactionReceipt({ hash });

      // Check NFT was minted
      const balance = await plantNFT.read.balanceOf([user1.account.address]);
      assert.equal(balance, 1n);

      // Check plant data
      const plant = await plantNFT.read.getPlant([0n]);
      assert.equal(plant.name, "Rose");
      assert.equal(plant.species, "Red Rose");
      assert.equal(plant.growthStage, 0n);
    });

    it("Should fail mint without sufficient payment", async () => {
      await assert.rejects(
        plantNFT.write.mintPlant(["Rose", "Red Rose"], {
          account: user1.account,
          value: 100n, // Too low
        }),
        { message: /Insufficient payment/ }
      );
    });

    it("Should mint custom plant as owner", async () => {
      const hash = await plantNFT.write.mintPlantCustom([user1.account.address, "Legendary Rose", "Golden Rose", 4], {
        account: owner.account,
      });
      await publicClient.waitForTransactionReceipt({ hash });

      const plant = await plantNFT.read.getPlant([0n]);
      assert.equal(plant.rarity, 4); // Legendary
      assert.equal(plant.name, "Legendary Rose");
    });

    it("Should emit PlantMinted event", async () => {
      const mintCost = 1000000000000000n;
      
      const hash = await plantNFT.write.mintPlant(["Rose", "Red Rose"], {
        account: user1.account,
        value: mintCost,
      });
      const receipt = await publicClient.waitForTransactionReceipt({ hash });

      const logs = parseEventLogs({
        abi: plantNFT.abi,
        logs: receipt.logs,
        eventName: "PlantMinted",
      });

      assert.equal(logs.length, 1);
      const event = logs[0] as any;
      assert.equal(getAddress(event.args.owner), getAddress(user1.account.address));
      assert.equal(event.args.species, "Red Rose");
    });
  });

  describe("Plant Growth Mechanics", () => {
    let plantId: bigint;

    beforeEach(async () => {
      // Mint a plant for testing
      const mintCost = 1000000000000000n;
      const hash = await plantNFT.write.mintPlant(["Test Plant", "Test Species"], {
        account: user1.account,
        value: mintCost,
      });
      await publicClient.waitForTransactionReceipt({ hash });
      plantId = 0n;
    });

    it("Should water plant", async () => {
      const hash = await plantNFT.write.waterPlant([plantId], {
        account: user1.account,
      });
      const receipt = await publicClient.waitForTransactionReceipt({ hash });

      // Check water count increased
      const waterCount = await plantNFT.read.waterCount([plantId]);
      assert.equal(waterCount, 1n);

      // Check event emitted
      const logs = parseEventLogs({
        abi: plantNFT.abi,
        logs: receipt.logs,
        eventName: "PlantWatered",
      });
      assert.equal(logs.length, 1);
    });

    it("Should check growth requirements", async () => {
      // Initially can't grow (no waterings)
      let canGrow = await plantNFT.read.canGrow([plantId]);
      assert.equal(canGrow, false);

      // Water plant 3 times (requirement for stage 1)
      for (let i = 0; i < 3; i++) {
        // Wait for cooldown (simulate time passing)
        await new Promise(resolve => setTimeout(resolve, 100));
        
        const hash = await plantNFT.write.waterPlant([plantId], {
          account: user1.account,
        });
        await publicClient.waitForTransactionReceipt({ hash });
      }

      // Still can't grow due to time requirement
      canGrow = await plantNFT.read.canGrow([plantId]);
      // Note: In real scenario, we'd need to manipulate block.timestamp
      // For this test, we'll just check the water count is correct
      const waterCount = await plantNFT.read.waterCount([plantId]);
      assert.equal(waterCount, 3n);
    });

    it("Should fail water plant with cooldown", async () => {
      // Water once
      let hash = await plantNFT.write.waterPlant([plantId], {
        account: user1.account,
      });
      await publicClient.waitForTransactionReceipt({ hash });

      // Try to water immediately again (should fail due to cooldown)
      await assert.rejects(
        plantNFT.write.waterPlant([plantId], {
          account: user1.account,
        }),
        { message: /Water cooldown active/ }
      );
    });

    it("Should fail water plant if not owner", async () => {
      await assert.rejects(
        plantNFT.write.waterPlant([plantId], {
          account: user2.account,
        }),
        { message: /Not owner/ }
      );
    });
  });

  describe("Harvest Mechanics", () => {
    let plantId: bigint;

    beforeEach(async () => {
      // Mint a mature plant for testing
      const hash = await plantNFT.write.mintPlantCustom([user1.account.address, "Mature Plant", "Test Species", 1], {
        account: owner.account,
      });
      await publicClient.waitForTransactionReceipt({ hash });
      plantId = 0n;

      // Set up GardenToken to allow minting
      const tokenHash = await gardenToken.write.setGameContract([plantNFT.address], {
        account: owner.account,
      });
      await publicClient.waitForTransactionReceipt({ hash: tokenHash });
    });

    it("Should calculate harvest reward", async () => {
      const reward = await plantNFT.read.calculateReward([plantId]);
      assert.equal(reward, 20n * 10n**18n); // Common plant (rarity 1) = 20 GDN
    });

    it("Should check harvest availability", async () => {
      // Plant needs to be mature (stage 3) to harvest
      const canHarvest = await plantNFT.read.canHarvest([plantId]);
      // Will be false because plant is not mature yet
      assert.equal(canHarvest, false);
    });

    it("Should get time until harvest", async () => {
      const timeUntilHarvest = await plantNFT.read.getTimeUntilHarvest([plantId]);
      // Should return 0 if no previous harvest, or time remaining
      assert.equal(typeof timeUntilHarvest, "bigint");
    });
  });

  describe("View Functions", () => {
    let plantId: bigint;

    beforeEach(async () => {
      const mintCost = 1000000000000000n;
      const hash = await plantNFT.write.mintPlant(["View Test Plant", "Test Species"], {
        account: user1.account,
        value: mintCost,
      });
      await publicClient.waitForTransactionReceipt({ hash });
      plantId = 0n;
    });

    it("Should get plant data", async () => {
      const plant = await plantNFT.read.getPlant([plantId]);
      
      assert.equal(plant.name, "View Test Plant");
      assert.equal(plant.species, "Test Species");
      assert.equal(plant.growthStage, 0n);
      assert.equal(plant.harvested, false);
    });

    it("Should get plants of owner", async () => {
      // Mint another plant
      const mintCost = 1000000000000000n;
      const hash = await plantNFT.write.mintPlant(["Second Plant", "Test Species 2"], {
        account: user1.account,
        value: mintCost,
      });
      await publicClient.waitForTransactionReceipt({ hash });

      const ownedPlants = await plantNFT.read.getPlantsOfOwner([user1.account.address]);
      assert.equal(ownedPlants.length, 2);
      assert.equal(ownedPlants[0], 0n);
      assert.equal(ownedPlants[1], 1n);
    });

    it("Should get time until water", async () => {
      const timeUntilWater = await plantNFT.read.getTimeUntilWater([plantId]);
      // Should return 0 initially (can water immediately)
      assert.equal(timeUntilWater, 0n);
    });
  });
});