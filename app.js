 // AI GOLD MASTER V9.1 PRO - app.js core upgrade
const ASSET_SPECS = {
  XAUUSD: { contractSize: 100, pipSize: 0.1, label: "XAU/USD" },
  PAXGUSDT: { contractSize: 1, pipSize: 0.5, label: "PAXG" },
  ETHUSD: { contractSize: 1, pipSize: 1.0, label: "ETH/USD" },
  BTCUSD: { contractSize: 1, pipSize: 10.0, label: "BTC/USD" },
  EURUSD: { contractSize: 100000, pipSize: 0.0001, label: "EUR/USD" },
  USOIL: { contractSize: 1000, pipSize: 0.05, label: "USOIL" },
  DXY: { contractSize: 1000, pipSize: 0.05, label: "DXY" }
};

function getDataFreshness(lastCandleIso, maxAgeMinutes = 10) {
  const candleTime = new Date(lastCandleIso).getTime();
  if (Number.isNaN(candleTime)) return { status: "INVALID", ageMinutes: null };
  const ageMinutes = (Date.now() - candleTime) / 60000;
  return {
    status: ageMinutes > maxAgeMinutes ? "STALE_OR_CLOSED" : "FRESH",
    ageMinutes: Number(ageMinutes.toFixed(1))
  };
}

function buildUnifiedSmcState({ bos, choch, sweep, fakeBreakout, orderBlock, fvg }) {
  return {
    marketStructure: bos || choch || "PENDING",
    liquiditySweep: sweep || "NOT_CONFIRMED",
    fakeBreakout: fakeBreakout || "NOT_DETECTED",
    orderBlock: orderBlock || null,
    fairValueGap: fvg || null,
    statusLabel: bos || choch || orderBlock ? "ACTIVE" : "PENDING"
  };
}

function calculateLotSize({ balance, riskPercent, entry, stopLoss, assetKey }) {
  const spec = ASSET_SPECS[assetKey] || ASSET_SPECS.XAUUSD;
  const riskAmount = balance * (riskPercent / 100);
  const priceDistance = Math.abs(entry - stopLoss);
  if (!priceDistance || priceDistance <= 0) return { riskAmount, lotSize: 0 };

  const rawLots = riskAmount / (priceDistance * spec.contractSize);
  return {
    riskAmount: Number(riskAmount.toFixed(2)),
    lotSize: Number(Math.max(0.01, rawLots).toFixed(2))
  };
}

function evaluateTradeDecision({ adx, bullishScore, bearishScore, freshness, mode = "CONSERVATIVE" }) {
  const minAdx = mode === "CONSERVATIVE" ? 20 : 15;
  if (freshness.status !== "FRESH") {
    return { signal: "NO TRADE", reason: "Stale data or market closed" };
  }
  if (adx < minAdx) {
    return { signal: "NO TRADE", reason: "ADX below minimum trend-strength filter" };
  }
  if (bearishScore >= 65 && bearishScore - bullishScore >= 20) {
    return { signal: "SELL", reason: "Bearish confluence & structure aligned" };
  }
  if (bullishScore >= 65 && bullishScore - bearishScore >= 20) {
    return { signal: "BUY", reason: "Bullish confluence & structure aligned" };
  }
  return { signal: "NO TRADE", reason: "Confluence threshold not met" };
}
