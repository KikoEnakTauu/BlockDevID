// SPDX-License-Identifier: MIT
pragma solidity ^0.8.30;

contract SimplePlant {
    string plantName public;
    uint256 waterLevel public;
    bool isAlive public;
    address owner public;
    uint256 plantedTime public;




    // TODO 2: Buat constructor
    constructor() {
        plantName = "Rose";
        waterLevel = 100;
        isAlive = true;
        owner = msg.sender;
        plantedTime = block.timestamp;
    }

    // TODO 3: Buat fungsi water()
    function water() public {
        waterLevel = 100;
    }


    // TODO 4: Buat fungsi getAge()
    function getAge() public view returns (uint256) { 
        return block.timestamp - plantedTime;
     }
    


}