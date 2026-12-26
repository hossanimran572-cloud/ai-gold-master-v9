 const API_KEY_STORAGE_KEY = "ai_gold_master_twelvedata_key";

function getSavedApiKey() {
  try {
    return (sessionStorage.getItem(API_KEY_STORAGE_KEY) || localStorage.getItem(API_KEY_STORAGE_KEY) || "").trim();
  } catch (err) {
    console.warn("Storage read failed:", err);
    return "";
  }
}

function setSavedApiKey(rawKey) {
  const cleanKey = (rawKey || "").trim();
  if (!cleanKey) return "";
  try {
    localStorage.setItem(API_KEY_STORAGE_KEY, cleanKey);
    sessionStorage.setItem(API_KEY_STORAGE_KEY, cleanKey);
  } catch (err) {
    console.warn("Storage write failed:", err);
  }
  return cleanKey;
}

function renderApiStatus(statusText, state = "idle") {
  const statusEl = document.getElementById("apiStatus") || document.querySelector("[data-api-status]");
  if (!statusEl) return;
  statusEl.textContent = statusText;
  statusEl.dataset.state = state;
}

async function verifyAndFetchMarket(apiKey, symbol) {
  if (!apiKey) {
    renderApiStatus("API NOT CONNECTED", "disconnected");
    return;
  }

  renderApiStatus("VERIFYING KEY & DATA...", "loading");

  try {
    const cleanSymbol = (symbol || "XAU/USD").replace(/^([A-Z]{3})([A-Z]{3})$/, "$1/$2");
    const url = `https://api.twelvedata.com/price?symbol=${encodeURIComponent(cleanSymbol)}&apikey=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url);
    const data = await res.json();

    if (!res.ok || data.status === "error" || !data.price) {
      const msg = data.message || `HTTP ${res.status}`;
      renderApiStatus(`API ERROR: ${msg}`, "error");
      return;
    }

    renderApiStatus("TECHNICAL DATA RECEIVED", "connected");
    if (typeof window.onMarketPriceLoaded === "function") {
      window.onMarketPriceLoaded(data.price, cleanSymbol);
    }
  } catch (err) {
    renderApiStatus("NETWORK / CORS ERROR", "error");
  }
}

function initApiKeyHandler() {
  const inputEl =
    document.getElementById("apiKeyInput") ||
    document.querySelector('input[type="password"], input[type="text"]');
  const saveBtn =
    document.getElementById("saveApiKeyBtn") ||
    Array.from(document.querySelectorAll("button")).find((b) => /save api key/i.test(b.textContent || ""));
  const marketSelect = document.getElementById("marketSelect") || document.querySelector("select");

  const existingKey = getSavedApiKey();
  if (inputEl && existingKey) {
    inputEl.value = existingKey;
  }

  if (saveBtn && inputEl) {
    saveBtn.addEventListener("click", async (e) => {
      e.preventDefault();
      const savedKey = setSavedApiKey(inputEl.value);
      if (!savedKey) {
        renderApiStatus("API NOT CONNECTED (EMPTY KEY)", "disconnected");
        return;
      }
      const symbol = marketSelect ? marketSelect.value : "XAU/USD";
      await verifyAndFetchMarket(savedKey, symbol);
    });
  }

  if (marketSelect) {
    marketSelect.addEventListener("change", async () => {
      const key = getSavedApiKey();
      await verifyAndFetchMarket(key, marketSelect.value);
    });
  }

  if (existingKey) {
    const symbol = marketSelect ? marketSelect.value : "XAU/USD";
    verifyAndFetchMarket(existingKey, symbol);
  }
}

document.addEventListener("DOMContentLoaded", initApiKeyHandler);
