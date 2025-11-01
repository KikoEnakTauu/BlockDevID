import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

const GardenTokenModule = buildModule("GardenTokenModule", (m) => {
  const initialSupply = m.getParameter("initialSupply", 1_000_000n * 10n**18n);
  
  const gardenToken = m.contract("GardenToken", [initialSupply]);

  return { gardenToken };
});

export default GardenTokenModule;