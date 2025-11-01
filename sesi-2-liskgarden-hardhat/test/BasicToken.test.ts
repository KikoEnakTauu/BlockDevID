import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
import { network } from "hardhat";
import { getAddress, parseEventLogs } from "viem";

describe("BasicToken", async () => {
  // Klien Viem dan Public Client
  const { viem } = await network.connect();
  const publicClient = await viem.getPublicClient();

  // Variabel scope untuk kontrak dan wallet
  // Kita akan definisikan di beforeEach
  let basicToken: any;
  let owner: any;
  let addr1: any;
  let addr2: any;

  beforeEach(async () => {
    // Ambil 3 wallet client untuk pengujian
    const [walletOwner, walletAddr1, walletAddr2] =
      await viem.getWalletClients();
    owner = walletOwner;
    addr1 = walletAddr1;
    addr2 = walletAddr2;

    // Deploy kontrak baru sebelum setiap tes
    // 'viem.deployContract' secara default menggunakan wallet client pertama (owner)
    // sebagai deployer.

    // --- PERBAIKAN DI SINI ---
    // Error log Anda menunjukkan constructor tidak menerima argumen,
    // jadi kita kirim array kosong [].
    basicToken = await viem.deployContract("BasicToken", [1_000_000n]);
  });

  describe("Deployment", () => {
    it("Should set the right total supply", async () => {
      // Tidak perlu deploy di sini, gunakan dari beforeEach
      const totalSupply = await basicToken.read.totalSupply();
      assert.equal(totalSupply, 1_000_000n, "Total supply should be 1,000,000");
    });

    it("Should assign total supply to owner", async () => {
      // Tidak perlu deploy di sini, gunakan dari beforeEach
      const ownerBalance = await basicToken.read.balanceOf([
        owner.account.address,
      ]);
      assert.equal(
        ownerBalance,
        1_000_000n,
        "Owner should have 1,000,000 tokens"
      );
    });
  });

  describe("Transfers", () => {
    it("Should transfer tokens between accounts", async () => {
      // Transfer 100 tokens dari owner ke addr1
      const hash = await basicToken.write.transfer(
        [addr1.account.address, 100n],
        {
          account: owner.account, // Tentukan pengirim (owner)
        }
      );
      await publicClient.waitForTransactionReceipt({ hash });

      // Check balances
      const addr1Balance = await basicToken.read.balanceOf([
        addr1.account.address,
      ]);
      assert.equal(addr1Balance, 100n, "addr1 should have 100 tokens");

      const ownerBalance = await basicToken.read.balanceOf([
        owner.account.address,
      ]);
      assert.equal(
        ownerBalance,
        999_900n,
        "Owner should have 999,900 tokens left"
      );
    });

    it("Should fail if sender doesn't have enough tokens", async () => {
      // addr2 punya 0 tokens, coba transfer 100 ke addr1
      // Kita gunakan assert.rejects dengan validator object
      await assert.rejects(
        basicToken.write.transfer([addr1.account.address, 100n], {
          account: addr2.account, // Pengirim adalah addr2 (balance 0)
        }),
        {
          // --- PERBAIKAN DI SINI ---
          // Mengubah regex agar sesuai dengan pesan revert
          // dari kontrak Anda ('Insufficient balance')
          message: /Insufficient balance/,
        },
        "Transaction should revert if sender has insufficient balance"
      );
    });

    it("Should emit Transfer events", async () => {
      // Lakukan transfer
      const hash = await basicToken.write.transfer(
        [addr1.account.address, 100n],
        {
          account: owner.account,
        }
      );

      // Dapatkan receipt
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      assert.equal(receipt.status, "success", "Transaction should succeed");

      // Parse event logs, sama seperti di tes RPS Anda
      const logs = parseEventLogs({
        abi: basicToken.abi,
        logs: receipt.logs,
        eventName: "Transfer",
      });

      // Verifikasi event
      assert.equal(logs.length, 1, "Should emit one Transfer event");
      const event = logs[0] as any; // (Cast ke any seperti di contoh Anda)

      // Gunakan getAddress untuk perbandingan alamat yang aman (checksum)
      assert.equal(
        getAddress(event.args.from),
        getAddress(owner.account.address),
        "Event 'from' address is incorrect"
      );
      assert.equal(
        getAddress(event.args.to),
        getAddress(addr1.account.address),
        "Event 'to' address is incorrect"
      );
      assert.equal(event.args.value, 100n, "Event 'value' is incorrect");
    });
  });
});
