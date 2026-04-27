const { EASTMONEY_URL } = require("./constants");

function getSecId(code) {
  if (code.startsWith("6")) {
    return `1.${code}`;
  }
  return `0.${code}`;
}

function getMarketLabel(code) {
  if (code.startsWith("6")) {
    return "SH";
  }
  if (code.startsWith("4") || code.startsWith("8") || code.startsWith("9")) {
    return "BJ";
  }
  return "SZ";
}

async function fetchQuotes(positions) {
  const enabledPositions = positions.filter((item) => item.enabled);

  if (enabledPositions.length === 0) {
    return [];
  }

  const secids = enabledPositions.map((item) => getSecId(item.code)).join(",");
  const fields = ["f2", "f3", "f4", "f12", "f13", "f14", "f15", "f16", "f17", "f18"].join(",");
  const url = new URL(EASTMONEY_URL);
  url.searchParams.set("fltt", "2");
  url.searchParams.set("invt", "2");
  url.searchParams.set("fields", fields);
  url.searchParams.set("secids", secids);

  const response = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0"
    }
  });

  if (!response.ok) {
    throw new Error(`行情接口请求失败，HTTP ${response.status}`);
  }

  const payload = await response.json();
  const diff = payload && payload.data && Array.isArray(payload.data.diff) ? payload.data.diff : [];

  return diff.map((item) => ({
    code: String(item.f12),
    market: Number(item.f13),
    marketLabel: getMarketLabel(String(item.f12)),
    name: String(item.f14 || ""),
    price: Number(item.f2 || 0),
    changePercent: Number(item.f3 || 0),
    changeAmount: Number(item.f4 || 0),
    high: Number(item.f15 || 0),
    low: Number(item.f16 || 0),
    open: Number(item.f17 || 0),
    prevClose: Number(item.f18 || 0)
  }));
}

module.exports = {
  fetchQuotes
};
