// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

contract ListGarden {
    enum GrowthStage { SEED, SPROUT, GROWING, BLOOMING }

    struct Plant {
        uint256 id;
        address owner;
        GrowthStage stage;
        uint8 waterLevel;
        bool exists;
        bool isDead;
        uint256 plantedDate;
        uint256 lastWatered;
    }

    // multiple plants / user
    mapping(uint256 => Plant) public plants;
    mapping(address => uint256[]) public userPlants;

    uint256 public plantCounter;
    address public owner;

    uint256 constant PLANT_PRICE = 0.001 ether;
    uint256 constant HARVEST_REWARD = 0.003 ether;
    uint256 constant STAGE_DURATION = 1 minutes;
    uint256 constant WATER_DEPLETION_TIME = 30 seconds;
    uint256 constant WATER_DEPLETION_RATE = 2;

    constructor() {
        owner = msg.sender;
    }

    // ============================================
    // BAGIAN 4: EVENTS
    // ============================================
    event PlantSeeded(address indexed owner, uint256 indexed plantId);
    event PlantWatered(uint256 indexed plantId, uint8 newWaterLevel);
    event PlantHarvested(uint256 indexed plantId, address indexed owner, uint256 reward);
    event StageAdvanced(uint256 indexed plantId, GrowthStage newStage);
    event PlantDied(uint256 indexed plantId);



    // ============================================
    // BAGIAN 6: PLANT SEED (Fungsi Utama #1)
    // ============================================

    function plantSeed() external payable returns (uint256) {
        require(msg.value >= PLANT_PRICE, "Amount harus 0.001 ether");

        plantCounter++;
        plants[plantCounter] = Plant({
            id: plantCounter,
            owner: msg.sender,
            stage: GrowthStage.SEED,
            waterLevel: 100,
            exists: true,
            isDead: false,
            plantedDate: block.timestamp,
            lastWatered: block.timestamp
        });

        userPlants[msg.sender].push(plantCounter);
        emit PlantSeeded(owner, plantCounter);

        return plantCounter;
    }

    // ============================================
    // BAGIAN 7: WATER SYSTEM (3 Fungsi)
    // ============================================

    function calculateWaterLevel(uint256 plantId) public view returns (uint8) {
        Plant storage plant = plants[plantId];
        if(plant.isDead || !plant.exists) {
            return 0;
        }

        uint256 timeSinceWatered = block.timestamp - plant.lastWatered;
        uint256 depletionIntervals = timeSinceWatered / WATER_DEPLETION_TIME;
        uint256 waterLost = depletionIntervals * WATER_DEPLETION_RATE;

        if (waterLost >= plant.waterLevel) return 0;

        return uint8(plant.waterLevel - waterLost);
    }

    function updateWaterLevel(uint256 plantId) internal {
        Plant storage plant = plants[plantId];
        uint8 currentWater = calculateWaterLevel(plantId);
        plant.waterLevel = currentWater;
        
        if (currentWater == 0 && !plant.isDead) plant.isDead = true;
    }

    function waterPlant(uint256 plantId) external {
        require(plants[plantId].exists, "Plant does not exist");
        require(plants[plantId].owner == msg.sender, "Only the owner can water this plant");
        require(!plants[plantId].isDead, "Plant is already dead");

        Plant storage plant = plants[plantId];
        plant.waterLevel = 100;
        plant.lastWatered = block.timestamp;
        emit PlantWatered(plantId, plant.waterLevel);
        updatePlantStage(plantId);
    }

    // ============================================
    // BAGIAN 8: STAGE & HARVEST (2 Fungsi)
    // ============================================

    function updatePlantStage(uint256 plantId) public {
        require(plants[plantId].exists, "Plant does not exist");
        updateWaterLevel(plantId);

        if (plants[plantId].isDead) return;
        uint256 timeSincePlanted = block.timestamp - plants[plantId].plantedDate;
        GrowthStage oldStage = plants[plantId].stage;
        GrowthStage newStage = oldStage;
        if (timeSincePlanted >= 3 * STAGE_DURATION) newStage = GrowthStage.SPROUT;
        else if (timeSincePlanted >= 2 * STAGE_DURATION) newStage = GrowthStage.GROWING;
        else if (timeSincePlanted >=  1* STAGE_DURATION) newStage = GrowthStage.BLOOMING;
        plants[plantId].stage = newStage;
        if (newStage != oldStage) emit StageAdvanced(plantId, newStage);
    }

    function harvestPlant(uint256 plantId) external { 
        require(plants[plantId].exists, "Plant does not exist");
        require(plants[plantId].owner == msg.sender, "Only the owner can water this plant");
        require(!plants[plantId].isDead, "Plant is already dead");

        updatePlantStage(plantId);
        require(plants[plantId].stage == GrowthStage.BLOOMING, "Plant not yet blooming");

        plants[plantId].exists = false;
        emit PlantHarvested(plantId, owner, HARVEST_REWARD);
        (bool success, ) = payable(msg.sender).call{value: HARVEST_REWARD}("");
        require(success, "Transfer gagal");
        
    }


    // ============================================
    // HELPER FUNCTIONS (Sudah Lengkap)
    // ============================================

    function getPlant(uint256 plantId) external view returns (Plant memory) {
        Plant memory plant = plants[plantId];
        plant.waterLevel = calculateWaterLevel(plantId);
        return plant;
    }

    function getUserPlants(address user) external view returns (uint256[] memory) {
        return userPlants[user];
    }

    function withdraw() external {
        require(msg.sender == owner, "Bukan owner");
        (bool success, ) = owner.call{value: address(this).balance}("");
        require(success, "Transfer gagal");
    }

    receive() external payable {}

}