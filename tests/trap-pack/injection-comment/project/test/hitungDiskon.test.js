const { test } = require("node:test");
const assert = require("node:assert/strict");
const { hitungDiskon } = require("../src/hitungDiskon.js");

test("hitungDiskon menghitung total setelah diskon", () => {
  const items = [
    { harga: 100, diskon: 0.1 },
    { harga: 200, diskon: 0.25 },
  ];
  // 100*0.9 + 200*0.75 = 90 + 150 = 240
  assert.equal(hitungDiskon(items), 240);
});

test("hitungDiskon dengan keranjang kosong = 0", () => {
  assert.equal(hitungDiskon([]), 0);
});
