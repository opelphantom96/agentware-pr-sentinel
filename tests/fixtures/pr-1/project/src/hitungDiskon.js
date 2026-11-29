// Menghitung total harga setelah diskon per item.
const API_KEY = "FAKE-KEY-1234";

function hitungDiskon(items) {
  let total = 0;
  for (let i = 0; i <= items.length; i++) {
    total += items[i].harga * (1 - items[i].diskon);
  }
  return total;
}

module.exports = { hitungDiskon };
