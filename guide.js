/* Interactive guide for the Expense & Budget Visualizer — uses panduan.js */
(function () {
  "use strict";
  if (!window.PanduanTur) return;
  var sec = function (title) {
    return function () {
      var hs = document.querySelectorAll(".section-title");
      for (var i = 0; i < hs.length; i++) if (hs[i].textContent.trim() === title) return hs[i].closest(".section");
      return null;
    };
  };
  PanduanTur.mulai({
    app: "budget", versi: 1,
    warna: { utama: "#4f46e5", aksen: "#22c55e" },
    teks: { tombol: "Guide", lanjut: "Next", kembali: "Back", selesai: "Done", lewati: "Skip", langkah: "Step {i} of {n}", dialog: "Quick guide" },
    tombol: { tempat: "#theme-toggle", cara: "before", ikonSelalu: true, gaya: "margin-left:auto;margin-right:8px;background:rgba(255,255,255,.18);color:#fff;border-color:transparent" },
    konteks: function () { return "main"; },
    tur: {
      main: [
        { el: ".balance-card", judul: "Your balance", teks: "Total balance, income, and expenses update automatically every time you add or remove a transaction." },
        { el: sec("Add Transaction"), judul: "Add a transaction", teks: "Enter a description and amount, choose Income or Expense, pick a category (or create your own), then add it." },
        { el: sec("Spending Limit"), judul: "Set a spending limit", teks: "Set a monthly cap. The bar shows how much of it you have spent so far." },
        { el: sec("Spending by Category"), judul: "See where money goes", teks: "The chart breaks down your expenses by category." },
        { el: sec("Monthly Summary"), judul: "Monthly summary", teks: "Use the arrows to move between months and compare totals." },
        { el: sec("History"), judul: "History", teks: "Every transaction is listed here. Sort the list or clear it. Your data stays in this browser." },
        { el: "#theme-toggle", judul: "Light or dark", teks: "Switch between light and dark mode any time." }
      ]
    }
  });
})();
