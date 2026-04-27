const { CONFIG_PATH, POSITIONS_EXAMPLE_PATH } = require("./constants");
const { readJson, writeJson, ensureDir } = require("./files");

function normalizePosition(position) {
  return {
    code: String(position.code || "").trim(),
    name: String(position.name || "").trim(),
    costPrice: Number(position.costPrice || 0),
    quantity: Number(position.quantity || 0),
    takeProfitPrice: Number(position.takeProfitPrice || 0),
    stopLossPrice: Number(position.stopLossPrice || 0),
    enabled: Boolean(position.enabled)
  };
}

function validatePosition(position) {
  const errors = [];

  if (!/^\d{6}$/.test(position.code)) {
    errors.push("股票代码必须是 6 位数字");
  }

  if (position.costPrice < 0 || !Number.isFinite(position.costPrice)) {
    errors.push("成本价必须是有效数字");
  }

  if (position.quantity < 0 || !Number.isFinite(position.quantity)) {
    errors.push("持仓数量必须是有效数字");
  }

  if (position.takeProfitPrice <= 0 || !Number.isFinite(position.takeProfitPrice)) {
    errors.push("止盈价必须大于 0");
  }

  if (position.stopLossPrice <= 0 || !Number.isFinite(position.stopLossPrice)) {
    errors.push("止损价必须大于 0");
  }

  if (
    Number.isFinite(position.takeProfitPrice) &&
    Number.isFinite(position.stopLossPrice) &&
    position.takeProfitPrice > 0 &&
    position.stopLossPrice > 0 &&
    position.stopLossPrice >= position.takeProfitPrice
  ) {
    errors.push("止损价必须小于止盈价");
  }

  return errors;
}

function createPositionsStore() {
  ensureDir(CONFIG_PATH);

  return {
    load() {
      const data =
        readJson(CONFIG_PATH, null) ||
        readJson(POSITIONS_EXAMPLE_PATH, { positions: [] });
      const positions = Array.isArray(data.positions) ? data.positions : [];
      return {
        positions: positions.map(normalizePosition)
      };
    },
    save(payload) {
      const positions = Array.isArray(payload.positions) ? payload.positions : [];
      const normalized = positions.map(normalizePosition);
      const problems = [];

      normalized.forEach((position, index) => {
        const errors = validatePosition(position);
        if (errors.length > 0) {
          problems.push({
            index,
            code: position.code,
            errors
          });
        }
      });

      const uniqueCodes = new Set();
      normalized.forEach((position, index) => {
        if (!position.code) {
          return;
        }
        if (uniqueCodes.has(position.code)) {
          problems.push({
            index,
            code: position.code,
            errors: ["股票代码重复"]
          });
          return;
        }
        uniqueCodes.add(position.code);
      });

      if (problems.length > 0) {
        const error = new Error("持仓配置校验失败");
        error.details = problems;
        throw error;
      }

      writeJson(CONFIG_PATH, { positions: normalized });
      return { positions: normalized };
    }
  };
}

module.exports = {
  createPositionsStore
};
