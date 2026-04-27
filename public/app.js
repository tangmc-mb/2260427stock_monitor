const positionsBody = document.getElementById("positionsBody");
const rowTemplate = document.getElementById("rowTemplate");

const fields = {
  pollInterval: document.getElementById("pollInterval"),
  tokenStatus: document.getElementById("tokenStatus"),
  lastRunAt: document.getElementById("lastRunAt"),
  lastSuccessAt: document.getElementById("lastSuccessAt"),
  nextRunAt: document.getElementById("nextRunAt"),
  lastError: document.getElementById("lastError"),
  snapshotList: document.getElementById("snapshotList")
};

function formatTime(value) {
  if (!value) {
    return "-";
  }
  return new Date(value).toLocaleString("zh-CN", {
    hour12: false
  });
}

function createRow(position = {}) {
  const fragment = rowTemplate.content.cloneNode(true);
  const row = fragment.querySelector("tr");

  row.querySelector('[data-field="enabled"]').checked = Boolean(position.enabled);
  row.querySelector('[data-field="code"]').value = position.code || "";
  row.querySelector('[data-field="name"]').value = position.name || "";
  row.querySelector('[data-field="costPrice"]').value = position.costPrice || "";
  row.querySelector('[data-field="quantity"]').value = position.quantity || "";
  row.querySelector('[data-field="takeProfitPrice"]').value = position.takeProfitPrice || "";
  row.querySelector('[data-field="stopLossPrice"]').value = position.stopLossPrice || "";

  row.querySelector('[data-action="remove"]').addEventListener("click", () => {
    row.remove();
  });

  positionsBody.appendChild(fragment);
}

function collectRows() {
  return Array.from(positionsBody.querySelectorAll("tr")).map((row) => ({
    enabled: row.querySelector('[data-field="enabled"]').checked,
    code: row.querySelector('[data-field="code"]').value.trim(),
    name: row.querySelector('[data-field="name"]').value.trim(),
    costPrice: Number(row.querySelector('[data-field="costPrice"]').value || 0),
    quantity: Number(row.querySelector('[data-field="quantity"]').value || 0),
    takeProfitPrice: Number(row.querySelector('[data-field="takeProfitPrice"]').value || 0),
    stopLossPrice: Number(row.querySelector('[data-field="stopLossPrice"]').value || 0)
  }));
}

function normalizeBulkLine(line) {
  const parts = line
    .split(/[,\t，]/)
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

  return {
    code: parts[0] || "",
    name: parts[1] || "",
    costPrice: Number(parts[2] || 0),
    quantity: Number(parts[3] || 0),
    takeProfitPrice: Number(parts[4] || 0),
    stopLossPrice: Number(parts[5] || 0),
    enabled: true
  };
}

async function requestJson(url, options = {}) {
  const response = await fetch(url, options);
  const payload = await response.json();
  if (!response.ok || payload.ok === false) {
    throw new Error(payload.message || "请求失败");
  }
  return payload;
}

function renderSnapshots(results = []) {
  fields.snapshotList.innerHTML = "";
  if (!results.length) {
    fields.snapshotList.innerHTML = '<div class="snapshot-item"><p>最近还没有检测结果。</p></div>';
    return;
  }

  results.forEach((item) => {
    const box = document.createElement("div");
    box.className = "snapshot-item";
    box.innerHTML = `
      <strong>${item.name || item.code} (${item.code})</strong>
      <p>最新价：${item.price}</p>
      <p>涨跌幅：${item.changePercent}%</p>
      <p>止盈价：${item.takeProfitPrice}，止损价：${item.stopLossPrice}</p>
      <p>命中结果：${item.triggered.length ? item.triggered.join(" / ") : "未触发"}</p>
    `;
    fields.snapshotList.appendChild(box);
  });
}

function renderStatus(payload) {
  fields.pollInterval.textContent = `${payload.pollIntervalMinutes} 分钟 ± ${payload.pollJitterSeconds} 秒`;
  fields.tokenStatus.textContent = payload.tokenConfigured ? "已配置" : "未配置";

  const persisted = payload.status.persisted || {};
  fields.lastRunAt.textContent = formatTime(persisted.lastRunAt);
  fields.lastSuccessAt.textContent = formatTime(persisted.lastSuccessAt);
  fields.nextRunAt.textContent = formatTime(payload.status.nextRunAt);
  fields.lastError.textContent = persisted.lastError || "-";
  renderSnapshots(persisted.lastResults || []);
}

async function loadConfig() {
  const payload = await requestJson("/api/config");
  positionsBody.innerHTML = "";
  payload.positions.forEach((position) => createRow(position));
  if (payload.positions.length === 0) {
    createRow();
  }
}

async function loadStatus() {
  const payload = await requestJson("/api/status");
  renderStatus(payload);
}

async function saveConfig() {
  const payload = {
    positions: collectRows()
  };

  await requestJson("/api/config", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });

  alert("配置已保存");
  await loadStatus();
}

async function runNow() {
  await requestJson("/api/monitor/run", {
    method: "POST"
  });
  alert("已执行一次检测");
  await loadStatus();
}

async function testPush() {
  await requestJson("/api/pushplus/test", {
    method: "POST"
  });
  alert("测试推送已发送，请看微信");
}

function importBulkRows() {
  const bulkInput = document.getElementById("bulkInput");
  const raw = bulkInput.value.trim();

  if (!raw) {
    alert("请先输入要导入的股票内容");
    return;
  }

  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  let importedCount = 0;

  lines.forEach((line) => {
    const position = normalizeBulkLine(line);
    if (!position.code) {
      return;
    }
    createRow(position);
    importedCount += 1;
  });

  bulkInput.value = "";
  alert(`已加入 ${importedCount} 条股票配置，请记得点击“保存配置”`);
}

document.getElementById("addRowButton").addEventListener("click", () => createRow());
document.getElementById("bulkImportButton").addEventListener("click", importBulkRows);
document.getElementById("testPushButton").addEventListener("click", testPush);
document.getElementById("saveButton").addEventListener("click", saveConfig);
document.getElementById("runNowButton").addEventListener("click", runNow);

async function boot() {
  try {
    await loadConfig();
    await loadStatus();
  } catch (error) {
    alert(error.message);
  }
}

boot();
