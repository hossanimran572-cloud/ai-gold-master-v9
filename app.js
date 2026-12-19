
/* AI GOLD MASTER V9.0 */

const markets = {
  XAUUSD: "Gold",
  BTCUSD: "Bitcoin",
  ETHUSD: "Ethereum",
  USOIL: "Crude Oil",
  EURUSD: "Euro / USD",
  GBPUSD: "GBP / USD",
  USDJPY: "USD / JPY"
};

const settings = {
  mode: "CONSERVATIVE",
  riskPercent: 2,
  signalConfirmation: true
};

function selectMarket() {
  const market = document.getElementById("market").value;

  document.getElementById("trend").textContent =
    "WAITING FOR DATA";

  document.getElementById("signal").textContent =
    "NO TRADE";

  console.log("Selected Market:", market);
}

document.getElementById("market")
  .addEventListener("change", selectMarket);

console.log("AI GOLD MASTER V9.0 Loaded");
console.log("Markets:", markets);
console.log("Risk Settings:", settings);
