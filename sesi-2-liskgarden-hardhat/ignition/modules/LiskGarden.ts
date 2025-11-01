import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

const LiskGardenModule = buildModule("LiskGardenModule", (m) => {
  // Deploy dependencies first
  const gardenToken = m.contract("GardenToken", [1_000_000n * 10n**18n]);
  const plantNFT = m.contract("PlantNFT", []);
  const gameItems = m.contract("GameItems", []);

  // Deploy LiskGarden with contract addresses
  const liskGarden = m.contract("LiskGarden", [gardenToken, plantNFT, gameItems]);

  return { gardenToken, plantNFT, gameItems, liskGarden };
});

export default LiskGardenModule;
