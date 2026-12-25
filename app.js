 
/* AI GOLD MASTER V9.0 */

const settings = {
  mode: "CONSERVATIVE",
  riskPercent: 2,
  refreshSeconds: 60
};

const elements = {
  market: document.getElementById("market"),
  price: document.getElementById("price"),
  trend: document.getElementById("trend"),
  signal: document.getElementById("signal"),
  apiKey: document.getElementById("apiKey"),
  apiStatus: document.getElementById("apiStatus"),
  priceTime: document.getElementById("priceTime"),
  dataStatus: document.getElementById("dataStatus"),
  signalReason: document.getElementById("signalReason")
};

let refreshTimer = null;

function setStatus(message, good = false) {
  elements.apiStatus.textContent = message;
  elements.apiStatus.className =
    good ? "status good" : "status bad";
}

function getSavedKey() {
  try {
    return localStorage.getItem("agm_twelvedata_key") || "";
  } catch {
    return "";
  }
}

function saveKey() {
  const key = elements.apiKey.value.trim();

  if (!key) {
    setStatus("Please enter API key");
    return;
  }

  try {
    localStorage.setItem("agm_twelvedata_key", key);
    setStatus("API KEY SAVED ON THIS DEVICE", true);
    loadPrice();
  } catch {
    setStatus("Browser storage unavailable");
  }
}

async function loadPrice() {
  const key = getSavedKey();
  const symbol = elements.market.value;

  if (!key) {
    setStatus("API KEY REQUIRED");
    elements.dataStatus.textContent = "Enter your API key first";
    return;
  }

  elements.dataStatus.textContent = "Connecting...";
  setStatus("CONNECTING TO TWELVE DATA");

  try {
    const url =
      "https://api.twelvedata.com/price?symbol=" +
      encodeURIComponent(symbol) +
      "&apikey=" + encodeURIComponent(key);

    const response = await fetch(url);
    const data = await response.json();

    if (!response.ok || data.status === "error" || !data.price) {
      throw new Error(data.message || "Price data unavailable");
    }

    const price = Number(data.price);

    if (!Number.isFinite(price)) {
      throw new Error("Invalid price received");
    }

    elements.price.textContent = price.toLocaleString(
      "en-US",
      { maximumFractionDigits: 5 }
    );

    const now = new Date();

    elements.priceTime.textContent =
      "Last updated: " + now.toLocaleTimeString();

    elements.dataStatus.textContent =
      "LIVE PRICE RECEIVED | " + symbol;

    setStatus("PRICE CONNECTION SUCCESSFUL", true);

    // Price alone is not sufficient for a trading signal.
    elements.trend.textContent = "WAITING FOR ANALYSIS";
    elements.signal.textContent = "NO TRADE";
    elements.signalReason.textContent =
      "Multi-timeframe confirmation not yet available";

  } catch (error) {
    elements.dataStatus.textContent = "DATA CONNECTION FAILED";
    setStatus(error.message || "API CONNECTION ERROR");
    console.error("Market data error:", error);
  }
}

function selectMarket() {
  elements.price.textContent = "--";
  elements.trend.textContent = "WAITING";
  elements.signal.textContent = "NO TRADE";
  elements.signalReason.textContent = "Loading selected market";
  loadPrice();
}

function startRefresh() {
  if (refreshTimer) clearInterval(refreshTimer);

  loadPrice();

  refreshTimer = setInterval(
    loadPrice,
    settings.refreshSeconds * 1000
  );
}

elements.apiKey.value = getSavedKey();

document.getElementById("saveKey")
  .addEventListener("click", saveKey);

elements.market.addEventListener("change", selectMarket);

console.log("AI GOLD MASTER V9.0 Loaded");
console.log("Settings:", settings);

startRefresh();
