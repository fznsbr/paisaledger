// Optional, strictly user-triggered price sync for Indian mutual funds (AMFI) and stocks (Yahoo Finance).
// Never called automatically; blocked completely when Offline-Only Mode is active.

function normalize(str) {
  return String(str || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

async function fetchText(url, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

async function syncAmfiNavs(mfHoldings) {
  const updates = [];
  const warnings = [];
  try {
    const raw = await fetchText('https://www.amfiindia.com/spages/NAVAll.txt');
    const byCode = new Map();
    const rows = [];

    for (const line of raw.split(/\r?\n/)) {
      const parts = line.split(';');
      if (parts.length < 5) continue;
      const code = parts[0].trim();
      const schemeName = parts[3].trim();
      const nav = Number.parseFloat(parts[4].trim());
      if (!Number.isFinite(nav) || nav <= 0) continue;
      byCode.set(code, { nav, schemeName, date: (parts[5] || '').trim() });
      rows.push({ code, norm: normalize(schemeName), nav, schemeName, date: (parts[5] || '').trim() });
    }

    for (const h of mfHoldings) {
      const sym = String(h.symbol || '').trim();
      let match = sym && byCode.has(sym) ? byCode.get(sym) : null;
      if (!match) {
        const needle = normalize(h.name);
        match = rows.find((r) => r.norm.includes(needle)) || null;
      }
      if (match) {
        updates.push({ id: h.id, currentPrice: match.nav, source: 'AMFI India', asOf: match.date || undefined });
      } else {
        warnings.push(`No AMFI NAV match for "${h.name}". Add its AMFI scheme code in Symbol for exact matching.`);
      }
    }
  } catch (err) {
    warnings.push(`AMFI NAV sync failed: ${err.message || err}`);
  }
  return { updates, warnings };
}

async function syncYahooStocks(stockHoldings) {
  const updates = [];
  const warnings = [];
  for (const h of stockHoldings) {
    const rawSym = String(h.symbol || '').trim().toUpperCase();
    if (!rawSym) {
      warnings.push(`Missing ticker symbol for stock "${h.name}".`);
      continue;
    }
    const ticker = rawSym.includes('.') ? rawSym : `${rawSym}.NS`;
    try {
      const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?range=1d&interval=1d`;
      const text = await fetchText(url, 10000);
      const json = JSON.parse(text);
      const price = json?.chart?.result?.[0]?.meta?.regularMarketPrice;
      if (typeof price === 'number' && Number.isFinite(price) && price > 0) {
        updates.push({ id: h.id, currentPrice: price, source: `Yahoo (${ticker})` });
      } else {
        warnings.push(`No price returned for ${ticker}.`);
      }
    } catch (err) {
      warnings.push(`Stock sync failed for ${ticker}: ${err.message || err}`);
    }
  }
  return { updates, warnings };
}

module.exports = { syncAmfiNavs, syncYahooStocks };
