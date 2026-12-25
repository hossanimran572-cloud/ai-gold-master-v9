 
/* =========================================================
   AI GOLD MASTER V9.1 ULTRA PRO
   Multi-Market Technical Analysis Engine
   EMA / RSI / MACD / ADX / ATR
   5M / 15M / 1H / 4H Confirmation
   SMC / ICT / BOS / CHoCH / Liquidity / OB / FVG
   Technical Confluence Score / Risk Calculator
   Twelve Data API
========================================================= */

"use strict";

/* ================= CONFIG ================= */

const CONFIG = {
  riskPercent: 2,
  refreshSeconds: 60,
  outputSize: 250,
  minADX: 20,
  minScore: 65,
  minRR: 2,
  cacheFast: 45000,
  cacheSlow: 300000,
  staleMultiplier: 4
};

const TIMEFRAMES = [
  { key: "5m", interval: "5min", ms: 300000 },
  { key: "15m", interval: "15min", ms: 900000 },
  { key: "1h", interval: "1h", ms: 3600000 },
  { key: "4h", interval: "4h", ms: 14400000 }
];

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
let candleCache = new Map();
let latestAnalysis = null;

/* ================= UTILITIES ================= */

function savedKey() {
  try {
    return localStorage.getItem("agm_twelvedata_key") || "";
  } catch {
    return "";
  }
}

function setStatus(message, success = false) {
  if (!el.apiStatus) return;

  el.apiStatus.textContent = message;
  el.apiStatus.className =
    success ? "status good" : "status bad";
}

function formatPrice(value) {
  if (!Number.isFinite(value)) return "--";

  return value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 5
  });
}

function average(values) {
  if (!values.length) return null;

  return values.reduce((a, b) => a + b, 0) /
    values.length;
}

function safeNumber(value) {
  return Number.isFinite(value) ? value : null;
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
    candleCache.clear();
    refreshAnalysis();
  } catch {
    setStatus("BROWSER STORAGE ERROR");
  }
}

/* ================= EMA ================= */

function ema(values, period) {
  if (values.length < period) return null;

  const multiplier = 2 / (period + 1);

  let result = average(values.slice(0, period));

  for (let i = period; i < values.length; i++) {
    result =
      (values[i] - result) * multiplier + result;
  }

  return result;
}

/* ================= RSI ================= */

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
      (avgGain * (period - 1) +
        Math.max(change, 0)) / period;

    avgLoss =
      (avgLoss * (period - 1) +
        Math.max(-change, 0)) / period;
  }

  if (avgLoss === 0) return 100;
  if (avgGain === 0) return 0;

  return 100 - 100 / (1 + avgGain / avgLoss);
}

/* ================= MACD ================= */

function calculateMACD(values) {
  if (values.length < 35) return null;

  const fast = [];
  const slow = [];

  for (let i = 0; i < values.length; i++) {
    const part = values.slice(0, i + 1);

    fast.push(ema(part, 12));
    slow.push(ema(part, 26));
  }

  const line = fast.map((v, i) =>
    v !== null && slow[i] !== null
      ? v - slow[i]
      : null
  );

  const valid = line.filter(v => v !== null);

  if (valid.length < 9) return null;

  const signal = ema(valid, 9);
  const macd = valid[valid.length - 1];

  return {
    macd,
    signal,
    histogram: macd - signal
  };
}

/* ================= ATR ================= */

function calculateATR(candles, period = 14) {
  if (candles.length < period + 1) return null;

  const ranges = [];

  for (let i = 1; i < candles.length; i++) {
    const c = candles[i];
    const p = candles[i - 1];

    ranges.push(Math.max(
      c.high - c.low,
      Math.abs(c.high - p.close),
      Math.abs(c.low - p.close)
    ));
  }

  return average(ranges.slice(-period));
}

/* ================= ADX ================= */

function calculateADX(candles, period = 14) {
  if (candles.length < period * 2 + 1) return null;

  const tr = [];
  const plusDM = [];
  const minusDM = [];

  for (let i = 1; i < candles.length; i++) {
    const c = candles[i];
    const p = candles[i - 1];

    const up = c.high - p.high;
    const down = p.low - c.low;

    tr.push(Math.max(
      c.high - c.low,
      Math.abs(c.high - p.close),
      Math.abs(c.low - p.close)
    ));

    plusDM.push(up > down && up > 0 ? up : 0);
    minusDM.push(down > up && down > 0 ? down : 0);
  }

  const dx = [];

  for (let i = period - 1; i < tr.length; i++) {
    const start = i - period + 1;

    const trSum = tr.slice(start, i + 1)
      .reduce((a, b) => a + b, 0);

    if (!trSum) continue;

    const plus = plusDM.slice(start, i + 1)
      .reduce((a, b) => a + b, 0);

    const minus = minusDM.slice(start, i + 1)
      .reduce((a, b) => a + b, 0);

    const pdi = 100 * plus / trSum;
    const mdi = 100 * minus / trSum;

    const total = pdi + mdi;

    dx.push(
      total ? 100 * Math.abs(pdi - mdi) / total : 0
    );
  }

  return dx.length >= period
    ? average(dx.slice(-period))
    : null;
}

/* ================= INDICATORS ================= */

function calculateIndicators(candles) {
  const closes = candles.map(c => c.close);

  if (closes.length < 210) {
    throw new Error("Need 210 closed candles for EMA200");
  }

  const result = {
    price: closes[closes.length - 1],
    ema20: ema(closes, 20),
    ema50: ema(closes, 50),
    ema200: ema(closes, 200),
    rsi: calculateRSI(closes),
    macd: calculateMACD(closes),
    atr: calculateATR(candles),
    adx: calculateADX(candles),
    candles,
    lastCandle: candles[candles.length - 1]
  };

  if (
    result.rsi === null ||
    !result.macd ||
    result.atr === null ||
    result.adx === null
  ) {
    throw new Error("Indicator calculation incomplete");
  }

  return result;
}

/* ================= TIME PARSER ================= */

function parseCandleTime(value) {
  if (!value) return NaN;

  const text = String(value);

  const normalized =
    /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(text)
      ? text.replace(" ", "T") + "Z"
      : text;

  return Date.parse(normalized);
}

/* ================= TWELVE DATA ================= */

async function fetchCandles(symbol, timeframe, key) {
  const cacheKey = symbol + "|" + timeframe.key;
  const now = Date.now();

  const cacheDuration =
    timeframe.key === "5m" || timeframe.key === "15m"
      ? CONFIG.cacheFast
      : CONFIG.cacheSlow;

  const cached = candleCache.get(cacheKey);

  if (cached && now - cached.savedAt < cacheDuration) {
    return cached.candles;
  }

  const url =
    "https://api.twelvedata.com/time_series" +
    "?symbol=" + encodeURIComponent(symbol) +
    "&interval=" + encodeURIComponent(timeframe.interval) +
    "&outputsize=" + CONFIG.outputSize +
    "&timezone=UTC" +
    "&apikey=" + encodeURIComponent(key);

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error("API HTTP " + response.status);
  }

  const data = await response.json();

  if (data.status === "error" || !Array.isArray(data.values)) {
    throw new Error(
      data.message || "Twelve Data candle unavailable"
    );
  }

  const candles = data.values.map(item => ({
    time: item.datetime,
    timestamp: parseCandleTime(item.datetime),
    open: Number(item.open),
    high: Number(item.high),
    low: Number(item.low),
    close: Number(item.close)
  })).reverse();

  if (candles.some(c =>
    !Number.isFinite(c.timestamp) ||
    !Number.isFinite(c.open) ||
    !Number.isFinite(c.high) ||
    !Number.isFinite(c.low) ||
    !Number.isFinite(c.close)
  )) {
    throw new Error("Invalid market candle");
  }

  // Exclude the currently forming candle.
  const closedCandles = candles.filter(c =>
    c.timestamp + timeframe.ms <= now
  );

  if (closedCandles.length < 210) {
    throw new Error(
      timeframe.key + ": Not enough closed candles"
    );
  }

  candleCache.set(cacheKey, {
    candles: closedCandles,
    savedAt: now
  });

  return closedCandles;
}

/* ================= DATA FRESHNESS ================= */

function checkFreshness(info, timeframe) {
  const candle = info.lastCandle;

  const closeTime = candle.timestamp + timeframe.ms;
  const age = Date.now() - closeTime;

  const staleLimit =
    timeframe.ms * CONFIG.staleMultiplier;

  return {
    fresh: age <= staleLimit,
    age,
    closeTime
  };
}

function formatAge(ms) {
  const minutes = Math.max(0, Math.floor(ms / 60000));

  if (minutes < 60) return minutes + " min ago";

  return Math.floor(minutes / 60) +
    " hr " + (minutes % 60) + " min ago";
}

/* ================= TREND DETECTION ================= */

function getTrend(info) {
  if (
    info.ema20 > info.ema50 &&
    info.price > info.ema200
  ) {
    return "BULLISH";
  }

  if (
    info.ema20 < info.ema50 &&
    info.price < info.ema200
  ) {
    return "BEARISH";
  }

  return "NEUTRAL";
}

/* ================= SWING DETECTION ================= */

function findSwings(candles, left = 2, right = 2) {
  const highs = [];
  const lows = [];

  for (
    let i = left;
    i < candles.length - right;
    i++
  ) {
    let isHigh = true;
    let isLow = true;

    for (let j = i - left; j <= i + right; j++) {
      if (j === i) continue;

      if (candles[j].high >= candles[i].high) {
        isHigh = false;
      }

      if (candles[j].low <= candles[i].low) {
        isLow = false;
      }
    }

    if (isHigh) {
      highs.push({
        index: i,
        price: candles[i].high
      });
    }

    if (isLow) {
      lows.push({
        index: i,
        price: candles[i].low
      });
    }
  }

  return { highs, lows };
}

/* ================= SMC + ICT ================= */

function analyzeSMC(info) {
  const candles = info.candles;
  const last = candles[candles.length - 1];

  const swings = findSwings(candles);

  const previousHighs = swings.highs.filter(
    x => x.index < candles.length - 5
  );

  const previousLows = swings.lows.filter(
    x => x.index < candles.length - 5
  );

  const swingHigh = previousHighs.length
    ? previousHighs[previousHighs.length - 1].price
    : null;

  const swingLow = previousLows.length
    ? previousLows[previousLows.length - 1].price
    : null;

  const bullishSweep =
    swingLow !== null &&
    last.low < swingLow &&
    last.close > swingLow;

  const bearishSweep =
    swingHigh !== null &&
    last.high > swingHigh &&
    last.close < swingHigh;

  const bullishBreak =
    swingHigh !== null && last.close > swingHigh;

  const bearishBreak =
    swingLow !== null && last.close < swingLow;

  let structure = "NO CONFIRMED BREAK";
  let direction = "NEUTRAL";

  if (bullishBreak) {
    structure = "BULLISH BOS";
    direction = "BULLISH";
  } else if (bearishBreak) {
    structure = "BEARISH BOS";
    direction = "BEARISH";
  } else if (bullishSweep) {
    structure = "POTENTIAL BULLISH CHoCH";
    direction = "BULLISH";
  } else if (bearishSweep) {
    structure = "POTENTIAL BEARISH CHoCH";
    direction = "BEARISH";
  }

  let fakeBreakout = "NOT DETECTED";

  const recent = candles.slice(-21, -1);

  if (recent.length) {
    const recentHigh = Math.max(...recent.map(c => c.high));
    const recentLow = Math.min(...recent.map(c => c.low));

    if (
      last.high > recentHigh &&
      last.close < recentHigh
    ) {
      fakeBreakout = "BEARISH FAKE BREAKOUT";
    } else if (
      last.low < recentLow &&
      last.close > recentLow
    ) {
      fakeBreakout = "BULLISH FAKE BREAKOUT";
    }
  }

  // Simplified three-candle Fair Value Gap.
  let fvg = "NOT DETECTED";

  if (candles.length >= 3) {
    const a = candles[candles.length - 3];
    const c = candles[candles.length - 1];

    if (c.low > a.high) {
      fvg = "BULLISH FVG: " +
        formatPrice(a.high) + " - " +
        formatPrice(c.low);
    } else if (c.high < a.low) {
      fvg = "BEARISH FVG: " +
        formatPrice(c.high) + " - " +
        formatPrice(a.low);
    }
  }

  // Simplified Order Block candidate.
  let orderBlock = "NOT DETECTED";

  for (let i = candles.length - 2; i >= Math.max(0, candles.length - 15); i--) {
    const c = candles[i];

    if (
      direction === "BULLISH" &&
      c.close < c.open
    ) {
      orderBlock = "BULLISH OB: " +
        formatPrice(c.low) + " - " +
        formatPrice(c.high);
      break;
    }

    if (
      direction === "BEARISH" &&
      c.close > c.open
    ) {
      orderBlock = "BEARISH OB: " +
        formatPrice(c.low) + " - " +
        formatPrice(c.high);
      break;
    }
  }

  return {
    structure,
    direction,
    bullishSweep,
    bearishSweep,
    fakeBreakout,
    fvg,
    orderBlock,
    swingHigh,
    swingLow
  };
}

/* ================= CONFLUENCE SCORE ================= */

function calculateScore(infos, smc) {
  let bull = 0;
  let bear = 0;

  const weights = {
    "5m": 20,
    "15m": 20,
    "1h": 20,
    "4h": 15
  };

  for (const key of Object.keys(weights)) {
    const info = infos[key];
    const trend = getTrend(info);
    const weight = weights[key];

    if (trend === "BULLISH") bull += weight;
    if (trend === "BEARISH") bear += weight;
  }

  const m5 = infos["5m"];

  if (m5.macd.histogram > 0 && m5.rsi > 50) {
    bull += 10;
  }

  if (m5.macd.histogram < 0 && m5.rsi < 50) {
    bear += 10;
  }

  if (m5.adx >= CONFIG.minADX) {
    if (m5.macd.histogram > 0) bull += 5;
    if (m5.macd.histogram < 0) bear += 5;
  }

  if (smc.bullishSweep) bull += 10;
  if (smc.bearishSweep) bear += 10;

  if (smc.direction === "BULLISH") bull += 5;
  if (smc.direction === "BEARISH") bear += 5;

  return {
    bull: Math.min(100, bull),
    bear: Math.min(100, bear)
  };
}

/* ================= SIGNAL ENGINE ================= */

function analyze(infos, smc, freshness) {
  const i5 = infos["5m"];
  const i15 = infos["15m"];
  const i1 = infos["1h"];
  const i4 = infos["4h"];

  const bull5 =
    getTrend(i5) === "BULLISH" &&
    i5.macd.histogram > 0 &&
    i5.rsi > 50 &&
    i5.rsi < 75;

  const bear5 =
    getTrend(i5) === "BEARISH" &&
    i5.macd.histogram < 0 &&
    i5.rsi < 50 &&
    i5.rsi > 25;

  const bull15 = getTrend(i15) === "BULLISH";
  const bear15 = getTrend(i15) === "BEARISH";

  const bull1 = getTrend(i1) === "BULLISH";
  const bear1 = getTrend(i1) === "BEARISH";

  const bull4 = getTrend(i4) === "BULLISH";
  const bear4 = getTrend(i4) === "BEARISH";

  const score = calculateScore(infos, smc);

  if (!freshness) {
    return {
      signal: "NO TRADE",
      trend: "STALE DATA",
      reason: "Old candle data. Waiting for fresh market data.",
      score
    };
  }

  if (i5.adx < CONFIG.minADX) {
    return {
      signal: "NO TRADE",
      trend: getTrend(i15),
      reason: "ADX below minimum trend-strength filter",
      score
    };
  }

  if (
    bull5 && bull15 && bull1 &&
    !bear4 &&
    score.bull >= CONFIG.minScore
  ) {
    return {
      signal: "BUY",
      trend: "BULLISH",
      reason: "5M + 15M + 1H confirmation; 4H not bearish",
      score
    };
  }

  if (
    bear5 && bear15 && bear1 &&
    !bull4 &&
    score.bear >= CONFIG.minScore
  ) {
    return {
      signal: "SELL",
      trend: "BEARISH",
      reason: "5M + 15M + 1H confirmation; 4H not bullish",
      score
    };
  }

  return {
    signal: "NO TRADE",
    trend: bull15 ? "BULLISH BIAS" :
      bear15 ? "BEARISH BIAS" : "SIDEWAYS / MIXED",
    reason: "Strict multi-timeframe confirmation not satisfied",
    score
  };
}

/* ================= TRADE LEVELS ================= */

function getLevels(info, direction) {
  const entry = info.price;
  const atr = info.atr;

  const smc = analyzeSMC(info);

  let structureDistance = 0;

  if (
    direction === "BUY" &&
    smc.swingLow !== null &&
    smc.swingLow < entry
  ) {
    structureDistance = entry - smc.swingLow;
  }

  if (
    direction === "SELL" &&
    smc.swingHigh !== null &&
    smc.swingHigh > entry
  ) {
    structureDistance = smc.swingHigh - entry;
  }

  const risk = Math.max(
    atr * 1.5,
    structureDistance
  );

  if (!Number.isFinite(risk) || risk <= 0) {
    return null;
  }

  if (direction === "BUY") {
    return {
      entry,
      sl: entry - risk,
      tp1: entry + risk * 2,
      tp2: entry + risk * 3,
      tp3: entry + risk * 4,
      riskDistance: risk
    };
  }

  return {
    entry,
    sl: entry + risk,
    tp1: entry - risk * 2,
    tp2: entry - risk * 3,
    tp3: entry - risk * 4,
    riskDistance: risk
  };
}

/* ================= DYNAMIC CARDS ================= */

function createCard(id, title) {
  const grid = document.querySelector("main .grid");

  if (!grid || document.getElementById(id)) return;

  const card = document.createElement("div");
  card.className = "card";
  card.id = id;

  const heading = document.createElement("h3");
  heading.textContent = title;

  card.appendChild(heading);
  grid.appendChild(card);

  return card;
}

function addText(card, text, className = "small") {
  const node = document.createElement("div");
  node.className = className;
  node.textContent = text;
  card.appendChild(node);
  return node;
}

function initializeAdvancedCards() {
  const mtf = createCard("agmMtfCard", "MULTI-TIMEFRAME ANALYSIS");
  if (mtf) {
    ["5M", "15M", "1H", "4H"].forEach(tf =>
      addText(mtf, tf + ": Waiting...")
    );
  }

  const smc = createCard("agmSmcCard", "ADVANCED SMC + ICT");
  if (smc) {
    [
      "Market Structure: Waiting",
      "Liquidity Sweep: Waiting",
      "Fake Breakout: Waiting",
      "Order Block: Waiting",
      "Fair Value Gap: Waiting"
    ].forEach(t => addText(smc, t));
  }

  const score = createCard("agmScoreCard", "TECHNICAL CONFLUENCE SCORE");
  if (score) {
    addText(score, "Bullish Score: --");
    addText(score, "Bearish Score: --");
    addText(score, "Score is rule-based, not an AI prediction.");
  }

  const lot = createCard("agmLotCard", "POSITION SIZE CALCULATOR");
  if (lot) {
    addText(lot, "Enter your account balance and broker-calculated loss for 1.00 lot at the proposed stop loss.");

    const fields = [
      ["agmBalance", "Account Balance", "1000"],
      ["agmRisk", "Risk Percentage", "2"],
      ["agmLoss", "Loss for 1.00 Lot at SL", "100"]
    ];

    fields.forEach(([id, label, placeholder]) => {
      const caption = document.createElement("label");
      caption.className = "small";
      caption.textContent = label;

      const input = document.createElement("input");
      input.id = id;
      input.type = "number";
      input.min = "0";
      input.step = "any";
      input.placeholder = placeholder;

      lot.appendChild(caption);
      lot.appendChild(input);
    });

    const button = document.createElement("button");
    button.textContent = "CALCULATE LOT SIZE";
    button.addEventListener("click", calculateLotSize);
    lot.appendChild(button);

    const output = addText(lot, "Lot Size: --", "value");
    output.id = "agmLotOutput";

    addText(lot, "Risk Amount: --").id = "agmRiskOutput";
    addText(lot, "Enter broker-specific values; no contract-size assumption is made.");
  }
}

/* ================= LOT CALCULATOR ================= */

function calculateLotSize() {
  const balance = Number(
    document.getElementById("agmBalance").value
  );

  const riskPercent = Number(
    document.getElementById("agmRisk").value
  );

  const lossPerLot = Number(
    document.getElementById("agmLoss").value
  );

  const output = document.getElementById("agmLotOutput");
  const riskOutput = document.getElementById("agmRiskOutput");

  if (
    !Number.isFinite(balance) ||
    !Number.isFinite(riskPercent) ||
    !Number.isFinite(lossPerLot) ||
    balance <= 0 ||
    riskPercent <= 0 ||
    riskPercent > 100 ||
    lossPerLot <= 0
  ) {
    output.textContent = "Lot Size: Invalid input";
    riskOutput.textContent = "Check your values";
    return;
  }

  const riskMoney = balance * riskPercent / 100;
  const lot = riskMoney / lossPerLot;

  output.textContent =
    "Lot Size: " + lot.toFixed(4);

  riskOutput.textContent =
    "Risk Amount: " + riskMoney.toFixed(2) +
    " | Estimated loss at SL";
}

/* ================= UPDATE DASHBOARD ================= */

function updateTechnical(infos) {
  const i5 = infos["5m"];
  const i15 = infos["15m"];

  el.technical.textContent =
    "5M EMA20: " + formatPrice(i5.ema20) +
    " | EMA50: " + formatPrice(i5.ema50) +
    " | EMA200: " + formatPrice(i5.ema200) +
    " | RSI: " + i5.rsi.toFixed(1) +
    " | MACD: " + i5.macd.histogram.toFixed(5) +
    " | ADX: " + i5.adx.toFixed(1) +
    " | ATR: " + formatPrice(i5.atr) +
    " || 15M RSI: " + i15.rsi.toFixed(1);
}

function updateSupportResistance(info) {
  const candles = info.candles.slice(-20);

  const support = Math.min(...candles.map(c => c.low));
  const resistance = Math.max(...candles.map(c => c.high));

  const previous = info.candles[info.candles.length - 2];

  const pivot =
    (previous.high + previous.low + previous.close) / 3;

  const card = [...document.querySelectorAll("h3")]
    .find(h => h.textContent.trim() === "SUPPORT & RESISTANCE")
    ?.closest(".card");

  if (!card) return;

  const lines = card.querySelectorAll(".small");

  if (lines[0]) {
    lines[0].textContent = "Support: " + formatPrice(support);
  }

  if (lines[1]) {
    lines[1].textContent = "Resistance: " + formatPrice(resistance);
  }

  if (lines[2]) {
    lines[2].textContent =
      "Pivot (previous 15M candle): " + formatPrice(pivot);
  }
}

function updateSMCCard(smc) {
  const card = document.getElementById("agmSmcCard");
  if (!card) return;

  const lines = card.querySelectorAll(".small");

  const sweep = smc.bullishSweep
    ? "BULLISH LIQUIDITY SWEEP"
    : smc.bearishSweep
      ? "BEARISH LIQUIDITY SWEEP"
      : "NOT CONFIRMED";

  const values = [
    "Market Structure: " + smc.structure,
    "Liquidity Sweep: " + sweep,
    "Fake Breakout: " + smc.fakeBreakout,
    "Order Block: " + smc.orderBlock,
    "Fair Value Gap: " + smc.fvg
  ];

  values.forEach((value, index) => {
    if (lines[index]) lines[index].textContent = value;
  });
}

function updateMTF(infos) {
  const card = document.getElementById("agmMtfCard");
  if (!card) return;

  const lines = card.querySelectorAll(".small");

  TIMEFRAMES.forEach((tf, index) => {
    const trend = getTrend(infos[tf.key]);

    if (lines[index]) {
      lines[index].textContent =
        tf.key.toUpperCase() + ": " + trend;
    }
  });
}

function updateScoreCard(score) {
  const card = document.getElementById("agmScoreCard");
  if (!card) return;

  const lines = card.querySelectorAll(".small");

  if (lines[0]) {
    lines[0].textContent =
      "Bullish Score: " + score.bull + "/100";
  }

  if (lines[1]) {
    lines[1].textContent =
      "Bearish Score: " + score.bear + "/100";
  }
}

function updateTradePlan(result, info) {
  if (result.signal === "NO TRADE") {
    el.entry.textContent = "--";
    el.sl.textContent = "--";
    el.tp.textContent = "TP1 -- | TP2 -- | TP3 --";
    return;
  }

  const levels = getLevels(info, result.signal);

  if (!levels) {
    el.entry.textContent = "--";
    el.sl.textContent = "--";
    el.tp.textContent = "Invalid trade levels";
    return;
  }

  el.entry.textContent = formatPrice(levels.entry);
  el.sl.textContent = formatPrice(levels.sl);

  el.tp.textContent =
    "TP1 " + formatPrice(levels.tp1) +
    " | TP2 " + formatPrice(levels.tp2) +
    " | TP3 " + formatPrice(levels.tp3);

  latestAnalysis.levels = levels;
}

/* ================= MAIN ANALYSIS ================= */

async function refreshAnalysis() {
  const thisRequest = ++requestNumber;
  const key = savedKey();

  if (!key) {
    setStatus("API KEY REQUIRED");
    el.dataStatus.textContent = "Enter Twelve Data API key";
    return;
  }

  const symbol = el.market.value;

  el.dataStatus.textContent =
    "Loading 5M / 15M / 1H / 4H candles...";

  setStatus("FETCHING MARKET DATA");

  try {
    const results = await Promise.all(
      TIMEFRAMES.map(tf =>
        fetchCandles(symbol, tf, key)
      )
    );

    if (thisRequest !== requestNumber) return;

    const infos = {};

    TIMEFRAMES.forEach((tf, index) => {
      infos[tf.key] = calculateIndicators(results[index]);
    });

    const smc = analyzeSMC(infos["5m"]);

    const freshness = TIMEFRAMES.every(tf =>
      checkFreshness(infos[tf.key], tf).fresh
    );

    const result = analyze(infos, smc, freshness);

    const score = result.score;

    latestAnalysis = {
      symbol,
      infos,
      smc,
      result,
      score,
      levels: null
    };

    el.price.textContent = formatPrice(infos["5m"].price);

    el.priceTime.textContent =
      "Last closed 5M candle: " +
      infos["5m"].lastCandle.time;

    el.trend.textContent = result.trend;
    el.signal.textContent = result.signal;
    el.signalReason.textContent = result.reason;

    updateTechnical(infos);
    updateSupportResistance(infos["15m"]);
    updateSMCCard(smc);
    updateMTF(infos);
    updateScoreCard(score);
    updateTradePlan(result, infos["5m"]);

    const age = Date.now() -
      (infos["5m"].lastCandle.timestamp + 300000);

    el.dataStatus.textContent =
      (freshness ? "FRESH DATA" : "STALE DATA - NO TRADE") +
      " | 5M candle closed " + formatAge(age) +
      " | Updated: " + new Date().toLocaleTimeString();

    setStatus("TECHNICAL DATA RECEIVED", true);

  } catch (error) {
    if (thisRequest !== requestNumber) return;

    el.dataStatus.textContent =
      "ANALYSIS FAILED: " + error.message;

    setStatus(error.message || "DATA ERROR");

    el.signal.textContent = "NO TRADE";
    el.trend.textContent = "DATA ERROR";

    el.signalReason.textContent =
      "Data unavailable. No signal generated.";

    el.entry.textContent = "--";
    el.sl.textContent = "--";
    el.tp.textContent = "TP1 -- | TP2 -- | TP3 --";

    latestAnalysis = null;

    console.error("V9.1 Analysis Error:", error);
  }
}

/* ================= MARKET SELECTION ================= */

function selectMarket() {
  requestNumber++;
  latestAnalysis = null;

  el.price.textContent = "--";
  el.priceTime.textContent = "Loading new market...";
  el.trend.textContent = "WAITING";
  el.signal.textContent = "NO TRADE";

  el.entry.textContent = "--";
  el.sl.textContent = "--";
  el.tp.textContent = "TP1 -- | TP2 -- | TP3 --";

  refreshAnalysis();
}

/* ================= INITIALIZATION ================= */

function initializeDashboard() {
  if (
    !el.market ||
    !el.price ||
    !el.signal ||
    !el.apiKey
  ) {
    console.error("Dashboard HTML elements missing");
    return;
  }

  initializeAdvancedCards();

  document.getElementById("saveKey")
    .addEventListener("click", saveKey);

  el.market.addEventListener("change", selectMarket);

  el.apiKey.value = savedKey();

  if (refreshTimer) {
    clearInterval(refreshTimer);
  }

  if (savedKey()) {
    refreshAnalysis();
  } else {
    setStatus("API KEY REQUIRED");
    el.dataStatus.textContent =
      "Save your Twelve Data API key to start";
  }

  refreshTimer = setInterval(
    refreshAnalysis,
    CONFIG.refreshSeconds * 1000
  );

  console.log("AI GOLD MASTER V9.1 ULTRA PRO Loaded");
  console.log("Markets:", el.market.options.length);
  console.log("Risk setting:", CONFIG.riskPercent + "%");
  console.log("Timeframes: 5M / 15M / 1H / 4H");
}

initializeDashboard();
