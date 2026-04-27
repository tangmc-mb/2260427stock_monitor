const { fetchQuotes } = require("./quotes");
const { formatChinaTimestamp, getChinaParts, getNextTradingStart, isTradingSession } = require("./time");

function createMonitorService({ positionsStore, stateStore, runtimeConfig, logger, notifier }) {
  const runtimeState = {
    running: false,
    startedAt: new Date().toISOString(),
    nextRunAt: null,
    nextRunReason: null,
    timer: null,
    lastSnapshot: null
  };

  function getTriggerKey(position, type) {
    return `${position.code}:${type}`;
  }

  function computeProfitMetrics(position, price) {
    const cost = Number(position.costPrice || 0);
    const quantity = Number(position.quantity || 0);

    if (!cost || !Number.isFinite(cost)) {
      return {
        profitAmount: null,
        profitPercent: null
      };
    }

    const profitAmount = quantity > 0 ? (price - cost) * quantity : null;
    const profitPercent = ((price - cost) / cost) * 100;

    return {
      profitAmount,
      profitPercent
    };
  }

  function formatMoney(value) {
    return Number.isFinite(value) ? value.toFixed(2) : "-";
  }

  function buildAlertMessage(events) {
    const lines = ["# A股止盈止损提醒", ""];

    for (const event of events) {
      const profitPercentText = Number.isFinite(event.profitPercent)
        ? `${event.profitPercent.toFixed(2)}%`
        : "-";
      const profitAmountText = Number.isFinite(event.profitAmount)
        ? `${event.profitAmount.toFixed(2)} 元`
        : "-";

      lines.push(`## ${event.position.name || event.quote.name || event.position.code} (${event.position.code})`);
      lines.push(`- 方向：${event.type === "takeProfit" ? "止盈" : "止损"}`);
      lines.push(`- 最新价：${formatMoney(event.quote.price)}`);
      lines.push(`- 成本价：${formatMoney(event.position.costPrice)}`);
      lines.push(`- 止盈价：${formatMoney(event.position.takeProfitPrice)}`);
      lines.push(`- 止损价：${formatMoney(event.position.stopLossPrice)}`);
      lines.push(`- 持仓数量：${event.position.quantity || 0}`);
      lines.push(`- 盈亏比例：${profitPercentText}`);
      lines.push(`- 浮盈浮亏：${profitAmountText}`);
      lines.push(`- 时间：${formatChinaTimestamp(new Date())}`);
      lines.push("");
    }

    lines.push("> 数据源：免费网页行情，仅供提醒参考，不构成投资建议。");
    return lines.join("\n");
  }

  function buildSummary(results) {
    return results.map((item) => ({
      code: item.position.code,
      name: item.position.name || item.quote.name || "",
      price: item.quote.price,
      changePercent: item.quote.changePercent,
      takeProfitPrice: item.position.takeProfitPrice,
      stopLossPrice: item.position.stopLossPrice,
      triggered: item.triggered.map((entry) => entry.type)
    }));
  }

  async function runOnce({ force = false, reason = "manual" } = {}) {
    if (runtimeState.running) {
      return {
        skipped: true,
        reason: "上一轮检测还未结束"
      };
    }

    runtimeState.running = true;

    const currentState = stateStore.load();
    currentState.lastRunAt = new Date().toISOString();

    try {
      if (!force && !isTradingSession(new Date())) {
        const message = "当前不在 A 股交易时段，已跳过";
        currentState.lastError = message;
        stateStore.save(currentState);
        runtimeState.lastSnapshot = {
          ok: true,
          skipped: true,
          message,
          checkedAt: new Date().toISOString()
        };
        logger.info(message);
        return runtimeState.lastSnapshot;
      }

      const { positions } = positionsStore.load();
      const enabledPositions = positions.filter((item) => item.enabled);

      if (enabledPositions.length === 0) {
        const message = "没有启用的持仓配置，已跳过";
        currentState.lastError = message;
        stateStore.save(currentState);
        runtimeState.lastSnapshot = {
          ok: true,
          skipped: true,
          message,
          checkedAt: new Date().toISOString()
        };
        logger.warn(message);
        return runtimeState.lastSnapshot;
      }

      const quotes = await fetchQuotes(enabledPositions);
      const quoteMap = new Map(quotes.map((quote) => [quote.code, quote]));
      const chinaDate = getChinaParts(new Date()).displayDate;
      const events = [];
      const results = [];

      currentState.alerts = currentState.alerts || {};

      for (const position of enabledPositions) {
        const quote = quoteMap.get(position.code);

        if (!quote || !Number.isFinite(quote.price) || quote.price <= 0) {
          continue;
        }

        const triggered = [];
        const metrics = computeProfitMetrics(position, quote.price);

        if (quote.price >= position.takeProfitPrice) {
          triggered.push({ type: "takeProfit" });
        }

        if (quote.price <= position.stopLossPrice) {
          triggered.push({ type: "stopLoss" });
        }

        for (const entry of triggered) {
          const key = getTriggerKey(position, entry.type);
          const lastRecord = currentState.alerts[key];
          const now = Date.now();
          const cooldownMs = runtimeConfig.cooldownMinutes * 60 * 1000;
          const threshold =
            entry.type === "takeProfit"
              ? position.takeProfitPrice
              : position.stopLossPrice;
          const alreadySentToday =
            lastRecord &&
            lastRecord.tradeDate === chinaDate &&
            Number(lastRecord.threshold) === Number(threshold);
          const inCooldown =
            lastRecord &&
            lastRecord.sentAt &&
            Number(lastRecord.threshold) === Number(threshold) &&
            now - new Date(lastRecord.sentAt).getTime() < cooldownMs;

          if (alreadySentToday || inCooldown) {
            continue;
          }

          events.push({
            type: entry.type,
            position,
            quote,
            profitAmount: metrics.profitAmount,
            profitPercent: metrics.profitPercent
          });
        }

        results.push({
          position,
          quote,
          triggered
        });
      }

      if (events.length > 0) {
        const title = `A股预警 ${events.length} 条`;
        const content = buildAlertMessage(events);
        await notifier.send(title, content);

        const sentAt = new Date().toISOString();
        for (const event of events) {
          currentState.alerts[getTriggerKey(event.position, event.type)] = {
            sentAt,
            tradeDate: chinaDate,
            price: event.quote.price,
            threshold:
              event.type === "takeProfit"
                ? event.position.takeProfitPrice
                : event.position.stopLossPrice
          };
        }
      }

      currentState.lastSuccessAt = new Date().toISOString();
      currentState.lastError = null;
      currentState.lastResults = buildSummary(results);
      stateStore.save(currentState);

      runtimeState.lastSnapshot = {
        ok: true,
        skipped: false,
        reason,
        checkedAt: new Date().toISOString(),
        eventCount: events.length,
        results: currentState.lastResults
      };

      logger.info("监控检测完成", {
        reason,
        checked: results.length,
        alerts: events.length
      });

      return runtimeState.lastSnapshot;
    } catch (error) {
      currentState.lastError = error.message;
      stateStore.save(currentState);
      runtimeState.lastSnapshot = {
        ok: false,
        skipped: false,
        checkedAt: new Date().toISOString(),
        error: error.message
      };
      logger.error("监控检测失败", { error: error.message });
      throw error;
    } finally {
      runtimeState.running = false;
    }
  }

  function computeDelayMs() {
    const now = new Date();
    if (isTradingSession(now)) {
      const baseMs = runtimeConfig.pollIntervalMinutes * 60 * 1000;
      const jitterMs = runtimeConfig.pollJitterSeconds * 1000;
      const randomOffset = Math.floor((Math.random() * jitterMs * 2) - jitterMs);
      return Math.max(60 * 1000, baseMs + randomOffset);
    }

    const nextTradingStart = getNextTradingStart(now);
    return Math.max(30 * 1000, nextTradingStart.getTime() - now.getTime());
  }

  function scheduleNext(reason = "schedule") {
    clearTimeout(runtimeState.timer);
    const delayMs = computeDelayMs();
    const nextRun = new Date(Date.now() + delayMs);
    runtimeState.nextRunAt = nextRun.toISOString();
    runtimeState.nextRunReason = reason;

    runtimeState.timer = setTimeout(async () => {
      try {
        await runOnce({ force: false, reason: "schedule" });
      } catch (error) {
        logger.error("计划任务执行失败", { error: error.message });
      } finally {
        scheduleNext("reschedule");
      }
    }, delayMs);
  }

  function getStatus() {
    const persisted = stateStore.load();
    return {
      running: runtimeState.running,
      startedAt: runtimeState.startedAt,
      nextRunAt: runtimeState.nextRunAt,
      nextRunReason: runtimeState.nextRunReason,
      lastSnapshot: runtimeState.lastSnapshot,
      persisted
    };
  }

  return {
    start() {
      scheduleNext("startup");
      logger.info("监控服务已启动", {
        pollIntervalMinutes: runtimeConfig.pollIntervalMinutes,
        pollJitterSeconds: runtimeConfig.pollJitterSeconds
      });
    },
    async runNow() {
      const result = await runOnce({ force: true, reason: "manual" });
      scheduleNext("manual");
      return result;
    },
    reloadSchedule() {
      scheduleNext("config-change");
    },
    getStatus
  };
}

module.exports = {
  createMonitorService
};
