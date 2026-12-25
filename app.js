 
/* AI GOLD MASTER V9.0
   Technical Analysis Engine
   EMA / RSI / MACD / ADX / ATR
   5M + 15M Confirmation
*/

"use strict";

const CONFIG = {
  riskPercent: 2,
  refreshSeconds: 60,
  outputSize: 250,
  minADX: 20
};

const el = {
  market: document.getElementById("market"),
  price: document.getElementById("price"),
  trend: document.getElementById("trend"),
  signal: document.getElementById("signal"),
  apiKey: document.getElementById("apiKey"),
  apiStatus: document.getElementById("apiStatus"),
  priceTime: document.getElementById("priceTime"),
  dataStatus: document.getElementById("dataStatus"),
  signalReason: document.getElementById("signalReason"),
  technical: document.getElementById("technicalStatus"),
  entry: document.getElementById("entry"),
  sl: document.getElementById("sl"),
  tp: document.getElementById("tp")
};

let refreshTimer = null;
let requestNumber = 0;

function savedKey() {
  try {
    return localStorage.getItem("agm_twelvedata_key") || "";
  } catch {
    return "";
  }
}

function setStatus(message, success = false) {
  el.apiStatus.textContent = message;
  el.apiStatus.className =
    success ? "status good" : "status bad";
}

function saveKey() {
  const key = el.apiKey.value.trim();

  if (!key) {
    setStatus("API KEY REQUIRED");
    return;
  }

  try {
    localStorage.setItem("agm_twelvedata_key", key);
    setStatus("API KEY SAVED", true);
    refreshAnalysis();
  } catch {
    setStatus("BROWSER STORAGE ERROR");
  }
}

function average(values) {
  return values.reduce((a, b) => a + b, 0) /
    values.length;
}

function ema(values, period) {
  if (values.length < period) return null;

  const multiplier = 2 / (period + 1);
  let result = average(values.slice(0, period));

  for (let i = period; i < values.length; i++) {
    result = (values[i] - result) * multiplier + result;
  }

  return result;
}

function calculateRSI(values, period = 14) {
  if (values.length <= period) return null;

  let gains = 0;
  let losses = 0;

  for (let i = 1; i <= period; i++) {
    const change = values[i] - values[i - 1];
    if (change > 0) gains += change;
    else losses -= change;
  }

  let avgGain = gains / period;
  let avgLoss = losses / period;

  for (let i = period + 1; i < values.length; i++) {
    const change = values[i] - values[i - 1];

    avgGain =
      (avgGain * (period - 1) + Math.max(change, 0)) /
      period;

    avgLoss =
      (avgLoss * (period - 1) + Math.max(-change, 0)) /
      period;
  }

  if (avgLoss === 0) return 100;

  return 100 - 100 / (1 + avgGain / avgLoss);
}

function calculateMACD(values) {
  if (values.length < 35) return null;

  const fast = [];
  const slow = [];

  for (let i = 0; i < values.length; i++) {
    const part = values.slice(0, i + 1);

    fast.push(ema(part, 12));
    slow.push(ema(part, 26));
  }

  const macdLine = fast.map((v, i) =>
    v !== null && slow[i] !== null
      ? v - slow[i]
      : null
  );

  const valid = macdLine.filter(v => v !== null);

  if (valid.length < 9) return null;

  const signal = ema(valid, 9);

  const macd = valid[valid.length - 1];

  return {
    macd,
    signal,
    histogram: macd - signal
  };
}

function calculateATR(candles, period = 14) {
  if (candles.length < period + 1) return null;

  const ranges = [];

  for (let i = 1; i < candles.length; i++) {
    const current = candles[i];
    const previous = candles[i - 1];

    ranges.push(Math.max(
      current.high - current.low,
      Math.abs(current.high - previous.close),
      Math.abs(current.low - previous.close)
    ));
  }

  return average(ranges.slice(-period));
}

function calculateADX(candles, period = 14) {
  if (candles.length < period * 2 + 1) return null;

  const trs = [];
  const plusDM = [];
  const minusDM = [];

  for (let i = 1; i < candles.length; i++) {
    const c = candles[i];
    const p = candles[i - 1];

    const up = c.high - p.high;
    const down = p.low - c.low;

    trs.push(Math.max(
      c.high - c.low,
      Math.abs(c.high - p.close),
      Math.abs(c.low - p.close)
    ));

    plusDM.push(up > down && up > 0 ? up : 0);
    minusDM.push(down > up && down > 0 ? down : 0);
  }

  const dx = [];

  for (let i = period - 1; i < trs.length; i++) {
    const start = i - period + 1;

    const trSum = trs.slice(start, i + 1)
      .reduce((a, b) => a + b, 0);

    if (!trSum) continue;

    const plus = plusDM.slice(start, i + 1)
      .reduce((a, b) => a + b, 0);

    const minus = minusDM.slice(start, i + 1)
      .reduce((a, b) => a + b, 0);

    const pdi = 100 * plus / trSum;
    const mdi = 100 * minus / trSum;

    const total = pdi + mdi;

    dx.push(total ? 100 * Math.abs(pdi - mdi) / total : 0);
  }

  return dx.length >= period
    ? average(dx.slice(-period))
    : null;
}

function calculateIndicators(candles) {
  const closes = candles.map(c => c.close);

  if (closes.length < 210) {
    throw new Error("Need at least 210 candles");
  }

  const macd = calculateMACD(closes);

  return {
    price: closes[closes.length - 1],
    ema20: ema(closes, 20),
    ema50: ema(closes, 50),
    ema200: ema(closes, 200),
    rsi: calculateRSI(closes, 14),
    macd,
    atr: calculateATR(candles, 14),
    adx: calculateADX(candles, 14),
    candles
  };
}

async function fetchCandles(symbol, interval, key) {
  const url =
    "https://api.twelvedata.com/time_series" +
    "?symbol=" + encodeURIComponent(symbol) +
    "&interval=" + interval +
    "&outputsize=" + CONFIG.outputSize +
    "&apikey=" + encodeURIComponent(key);

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error("API HTTP " + response.status);
  }

  const data = await response.json();

  if (data.status === "error" || !Array.isArray(data.values)) {
    throw new Error(data.message || "Candle data unavailable");
  }

  const candles = data.values.map(item => ({
    time: item.datetime,
    open: Number(item.open),
    high: Number(item.high),
    low: Number(item.low),
    close: Number(item.close)
  })).reverse();

  if (candles.some(c =>
    !Number.isFinite(c.open) ||
    !Number.isFinite(c.high) ||
    !Number.isFinite(c.low) ||
    !Number.isFinite(c.close)
  )) {
    throw new Error("Invalid candle data");
  }

  return candles;
}

function formatPrice(value) {
  if (!Number.isFinite(value)) return "--";

  return value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 5
  });
}

function updateCard(title, lines) {
  const headings = [...document.querySelectorAll("h3")];

  const heading = headings.find(h =>
    h.textContent.trim() === title
  );

  if (!heading) return;

  const card = heading.closest(".card");

  const old = card.querySelectorAll(".small");

  old.forEach((node, index) => {
    if (lines[index] !== undefined) {
      node.textContent = lines[index];
    }
  });
}

function updateTechnical(info5, info15) {
  el.technical.textContent =
    "5M EMA20: " + formatPrice(info5.ema20) +
    " | EMA50: " + formatPrice(info5.ema50) +
    " | EMA200: " + formatPrice(info5.ema200) +
    " | RSI: " + info5.rsi.toFixed(1) +
    " | MACD: " + info5.macd.histogram.toFixed(5) +
    " | ADX: " + info5.adx.toFixed(1) +
    " | ATR: " + formatPrice(info5.atr) +
    " || 15M RSI: " + info15.rsi.toFixed(1);
}

function getLevels(info, direction) {
  const candles = info.candles;
  const recent = candles.slice(-20);

  const recentLow = Math.min(...recent.map(c => c.low));
  const recentHigh = Math.max(...recent.map(c => c.high));

  const entry = info.price;
  const atr = info.atr;

  const slDistance = Math.max(
    atr * 1.5,
    Math.abs(entry - recentLow),
    Math.abs(recentHigh - entry)
  );

  const risk = Math.max(atr * 1.5, slDistance);

  if (direction === "BUY") {
    return {
      entry,
      sl: entry - risk,
      tp1: entry + risk * 1.5,
      tp2: entry + risk * 2,
      tp3: entry + risk * 3
    };
  }

  return {
    entry,
    sl: entry + risk,
    tp1: entry - risk * 1.5,
    tp2: entry - risk * 2,
    tp3: entry - risk * 3
  };
}

function analyze(info5, info15) {
  const bull5 =
    info5.ema20 > info5.ema50 &&
    info5.price > info5.ema200 &&
    info5.macd.histogram > 0 &&
    info5.rsi > 50 && info5.rsi < 70;

  const bear5 =
    info5.ema20 < info5.ema50 &&
    info5.price < info5.ema200 &&
    info5.macd.histogram < 0 &&
    info5.rsi < 50 && info5.rsi > 30;

  const bull15 =
    info15.ema20 > info15.ema50 &&
    info15.price > info15.ema200;

  const bear15 =
    info15.ema20 < info15.ema50 &&
    info15.price < info15.ema200;

  const strongADX = info5.adx >= CONFIG.minADX;

  if (bull5 && bull15 && strongADX) {
    return {
      signal: "BUY",
      trend: "BULLISH",
      reason: "5M + 15M bullish confirmation"
    };
  }

  if (bear5 && bear15 && strongADX) {
    return {
      signal: "SELL",
      trend: "BEARISH",
      reason: "5M + 15M bearish confirmation"
    };
  }

  return {
    signal: "NO TRADE",
    trend: bull15 ? "BULLISH BIAS" :
           bear15 ? "BEARISH BIAS" : "SIDEWAYS / MIXED",
    reason: "Strict confirmation not satisfied"
  };
}

function updateSupportResistance(info) {
  const candles = info.candles.slice(-20);

  const support = Math.min(...candles.map(c => c.low));
  const resistance = Math.max(...candles.map(c => c.high));

  const previous = info.candles[info.candles.length - 2];

  const pivot = (previous.high + previous.low + previous.close) / 3;

  updateCard("SUPPORT & RESISTANCE", [
    "Support: " + formatPrice(support),
    "Resistance: " + formatPrice(resistance),
    "Pivot (previous candle): " + formatPrice(pivot)
  ]);
}

function updateSMC(info) {
  const candles = info.candles.slice(-10);

  const last = candles[candles.length - 1];
  const previous = candles[candles.length - 2];

  const structure =
    last.close > previous.high ? "Bullish breakout" :
    last.close < previous.low ? "Bearish breakout" :
    "No confirmed breakout";

  updateCard("SMC + ICT ANALYSIS", [
    "Short-term structure: " + structure,
    "Liquidity sweep: Not confirmed",
    "Order Block / FVG: Advanced detection pending"
  ]);
}

function updateTradePlan(result, info) {
  if (result.signal === "NO TRADE") {
    el.entry.textContent = "--";
    el.sl.textContent = "--";
    el.tp.textContent = "TP1 -- | TP2 -- | TP3 --";
    return;
  }

  const levels = getLevels(info, result.signal);

  el.entry.textContent = formatPrice(levels.entry);
  el.sl.textContent = formatPrice(levels.sl);

  el.tp.textContent =
    "TP1 " + formatPrice(levels.tp1) +
    " | TP2 " + formatPrice(levels.tp2) +
    " | TP3 " + formatPrice(levels.tp3);
}

async function refreshAnalysis() {
  const thisRequest = ++requestNumber;
  const key = savedKey();

  if (!key) {
    setStatus("API KEY REQUIRED");
    el.dataStatus.textContent = "Enter Twelve Data API key";
    return;
  }

  el.dataStatus.textContent = "Loading 5M and 15M candles...";
  setStatus("FETCHING MARKET DATA");

  try {
    const symbol = el.market.value;

    const [candles5, candles15] = await Promise.all([
      fetchCandles(symbol, "5min", key),
      fetchCandles(symbol, "15min", key)
    ]);

    if (thisRequest !== requestNumber) return;

    const info5 = calculateIndicators(candles5);
    const info15 = calculateIndicators(candles15);

    const result = analyze(info5, info15);

    el.price.textContent = formatPrice(info5.price);
    el.priceTime.textContent =
      "Last candle: " + candles5[candles5.length - 1].time;

    el.trend.textContent = result.trend;
    el.signal.textContent = result.signal;
    el.signalReason.textContent = result.reason;

    updateTechnical(info5, info15);
    updateSupportResistance(info15);
    updateSMC(info5);
    updateTradePlan(result, info5);

    el.dataStatus.textContent =
      "5M + 15M ANALYSIS UPDATED";

    setStatus("TECHNICAL DATA RECEIVED", true);

  } catch (error) {
    if (thisRequest !== requestNumber) return;

    el.dataStatus.textContent =
      "ANALYSIS FAILED: " + error.message;

    setStatus(error.message || "DATA ERROR");

    el.signal.textContent = "NO TRADE";
    el.signalReason.textContent =
      "Data unavailable. No signal generated.";

    el.entry.textContent = "--";
    el.sl.textContent = "--";
    el.tp.textContent = "TP1 -- | TP2 -- | TP3 --";

    console.error("Analysis error:", error);
  }
}

function selectMarket() {
  requestNumber++;

  el.price.textContent = "--";
  el.trend.textContent = "WAITING";
  el.signal.textContent = "NO TRADE";

  el.entry.textContent = "--";
  el.sl.textContent = "--";
  el.tp.textContent = "TP1 -- | TP2 -- | TP3 --";

  refreshAnalysis();
}

document.getElementById("saveKey")
  .addEventListener("click", saveKey);

el.market.addEventListener("change", selectMarket);

el.apiKey.value = savedKey();

if (refreshTimer) clearInterval(refreshTimer);

refreshAnalysis();

refreshTimer = setInterval(
  refreshAnalysis,
  CONFIG.refreshSeconds * 1000
);

console.log("AI GOLD MASTER V9.0 Technical Engine Loaded");
console.log("Risk setting:", CONFIG.riskPercent + "%");
