# LiskGarden - Token Ecosystem

## Overview
LiskGarden is a comprehensive blockchain-based virtual farming game built on Lisk Sepolia. Players can plant seeds, grow virtual plants as NFTs, earn GDN tokens through gameplay, and use various game items to enhance their farming experience. The ecosystem consists of four interconnected smart contracts that create a complete gaming economy.

## Contracts

### GardenToken (ERC-20)
- Address: 0x50258610A222c8fAB28430C041640214e48BF9eA
- Blockscout: https://sepolia-blockscout.lisk.com/address/0x50258610A222c8fAB28430C041640214e48BF9eA#code
- Features:
  - ERC-20 compliant token with 18 decimals
  - Reward minting system for game achievements
  - Plant-based reward calculation (rarity & growth stage multipliers)
  - Daily mint limits (10,000 GDN/day) to prevent inflation
  - Maximum supply cap (100M GDN)
  - Burn mechanism with cooldown (1 day, 10 GDN minimum)
  - Pause/unpause functionality for emergency control
  - Game contract integration for automated rewards
  - Tokenomics analytics (burn rate, circulating supply)

### PlantNFT (ERC-721)
- Address: 0x39CeEeEDF90d94753a9e7E9C2760BC928d7548d9
- Blockscout: https://sepolia-blockscout.lisk.com//address/0x39CeEeEDF90d94753a9e7E9C2760BC928d7548d9#code
- Features:
  - ERC-721 compliant NFTs representing virtual plants
  - Plant lifecycle system (4 growth stages: seed → sprout → growing → mature)
  - Rarity system (Common, Rare, Epic, Legendary, Mythic)
  - Watering mechanics with 8-hour cooldown
  - Growth requirements (time + watering count per stage)
  - Harvest system with GDN token rewards
  - Item integration (fertilizer, growth boosters)
  - Plant metadata (name, species, planted date, stats)
  - Owner plant enumeration and batch operations

### GameItems (ERC-1155)
- Address: 0x043c05906624CfE3ED81A4aE94E48339a945A8B9
- Blockscout: https://sepolia-blockscout.lisk.com//address/0x043c05906624CfE3ED81A4aE94E48339a945A8B9#code
- Features:
  - ERC-1155 multi-token standard for game items
  - Item categories: Seeds, Tools, Consumables, Boosts
  - Purchase system with ETH payments
  - Batch buying and usage operations
  - Item effects system (growth multipliers, rarity boosts)
  - Timed boost mechanics with expiration tracking
  - Limited supply items (Golden Shovel, Rainbow Watering Can)
  - Usage analytics and most-used item tracking
  - Admin controls for pricing and supply management

### LiskGarden (Main Game)
- Address: 0xCc7DF779Df8469968a4e2486D409CB2591172Bf1
- Blockscout: https://sepolia-blockscout.lisk.com//address/0xCc7DF779Df8469968a4e2486D409CB2591172Bf1#code
- Features:
  - Core game mechanics orchestration
  - Plant seeding system (requires seed item + 0.001 ETH)
  - Plant care actions (watering, fertilizing)
  - Achievement system (5 achievements with GDN rewards)
  - Batch harvest operations for multiple plants
  - Treasury management and ETH collection
  - Player statistics tracking (plants owned, harvested amounts)
  - Game analytics (total plants minted, harvests, GDN distributed)
  - Cross-contract integration and low-level calls
  - Emergency pause functionality

## Setup & Testing

```bash
npm install
npx hardhat test
npx hardhat coverage