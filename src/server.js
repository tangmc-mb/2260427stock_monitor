const http = require("http");
const fs = require("fs");
const path = require("path");
const { loadRuntimeConfig } = require("./lib/env");
const { PUBLIC_DIR } = require("./lib/constants");
const { createLogger } = require("./lib/logger");
const { createPositionsStore } = require("./lib/positions-store");
const { createStateStore } = require("./lib/state-store");
const { sendPushplusAlert } = require("./lib/notifier");
const { createMonitorService } = require("./lib/monitor");

const runtimeConfig = loadRuntimeConfig();
const logger = createLogger();
const positionsStore = createPositionsStore();
const stateStore = createStateStore();

const monitorService = createMonitorService({
  positionsStore,
  stateStore,
  runtimeConfig,
  logger,
  notifier: {
    async send(title, content) {
      return sendPushplusAlert(runtimeConfig.pushplusToken, title, content);
    }
  }
});

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8"
  });
  response.end(JSON.stringify(payload));
}

function sendText(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Content-Type": "text/plain; charset=utf-8"
  });
  response.end(payload);
}

function isAuthorized(request) {
  if (!runtimeConfig.basicAuthUser || !runtimeConfig.basicAuthPass) {
    return true;
  }

  const header = request.headers.authorization || "";
  if (!header.startsWith("Basic ")) {
    return false;
  }

  try {
    const decoded = Buffer.from(header.slice(6), "base64").toString("utf8");
    const separatorIndex = decoded.indexOf(":");
    if (separatorIndex === -1) {
      return false;
    }

    const user = decoded.slice(0, separatorIndex);
    const pass = decoded.slice(separatorIndex + 1);
    return user === runtimeConfig.basicAuthUser && pass === runtimeConfig.basicAuthPass;
  } catch (error) {
    return false;
  }
}

function requireAuth(request, response) {
  if (isAuthorized(request)) {
    return true;
  }

  response.writeHead(401, {
    "WWW-Authenticate": 'Basic realm="A Share Monitor", charset="UTF-8"',
    "Content-Type": "text/plain; charset=utf-8"
  });
  response.end("Authentication required");
  return false;
}

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".html") {
    return "text/html; charset=utf-8";
  }
  if (ext === ".css") {
    return "text/css; charset=utf-8";
  }
  if (ext === ".js") {
    return "application/javascript; charset=utf-8";
  }
  if (ext === ".json") {
    return "application/json; charset=utf-8";
  }
  return "application/octet-stream";
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    let raw = "";

    request.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 1024) {
        reject(new Error("请求体过大"));
      }
    });

    request.on("end", () => {
      if (!raw) {
        resolve({});
        return;
      }

      try {
        resolve(JSON.parse(raw));
      } catch (error) {
        reject(new Error("请求体不是合法 JSON"));
      }
    });

    request.on("error", reject);
  });
}

async function handleApi(request, response) {
  const { method, url } = request;

  if (method === "GET" && url === "/api/config") {
    const config = positionsStore.load();
    sendJson(response, 200, {
      positions: config.positions,
      pollIntervalMinutes: runtimeConfig.pollIntervalMinutes,
      pollJitterSeconds: runtimeConfig.pollJitterSeconds,
      tokenConfigured: Boolean(runtimeConfig.pushplusToken)
    });
    return true;
  }

  if (method === "POST" && url === "/api/config") {
    try {
      const body = await readBody(request);
      const config = positionsStore.save(body);
      monitorService.reloadSchedule();
      sendJson(response, 200, {
        ok: true,
        positions: config.positions
      });
    } catch (error) {
      sendJson(response, 400, {
        ok: false,
        message: error.message,
        details: error.details || []
      });
    }
    return true;
  }

  if (method === "GET" && url === "/api/status") {
    const status = monitorService.getStatus();
    sendJson(response, 200, {
      ok: true,
      tokenConfigured: Boolean(runtimeConfig.pushplusToken),
      pollIntervalMinutes: runtimeConfig.pollIntervalMinutes,
      pollJitterSeconds: runtimeConfig.pollJitterSeconds,
      status
    });
    return true;
  }

  if (method === "POST" && url === "/api/monitor/run") {
    try {
      const result = await monitorService.runNow();
      sendJson(response, 200, {
        ok: true,
        result
      });
    } catch (error) {
      sendJson(response, 500, {
        ok: false,
        message: error.message
      });
    }
    return true;
  }

  if (method === "POST" && url === "/api/pushplus/test") {
    try {
      await sendPushplusAlert(
        runtimeConfig.pushplusToken,
        "A股监控测试消息",
        [
          "# A股监控测试消息",
          "",
          "- PushPlus token 已被程序成功读取",
          "- 这是一条手动测试消息",
          `- 发送时间：${new Date().toLocaleString("zh-CN", { hour12: false })}`
        ].join("\n")
      );
      sendJson(response, 200, {
        ok: true,
        message: "测试推送已发送"
      });
    } catch (error) {
      sendJson(response, 500, {
        ok: false,
        message: error.message
      });
    }
    return true;
  }

  return false;
}

function serveStatic(request, response) {
  const normalizedUrl = request.url === "/" ? "/index.html" : request.url;
  const filePath = path.normalize(path.join(PUBLIC_DIR, normalizedUrl));

  if (!filePath.startsWith(PUBLIC_DIR)) {
    sendText(response, 403, "Forbidden");
    return;
  }

  fs.readFile(filePath, (error, data) => {
    if (error) {
      if (error.code === "ENOENT") {
        sendText(response, 404, "Not Found");
        return;
      }
      sendText(response, 500, "Internal Server Error");
      return;
    }

    response.writeHead(200, {
      "Content-Type": getMimeType(filePath)
    });
    response.end(data);
  });
}

const server = http.createServer(async (request, response) => {
  try {
    if (!requireAuth(request, response)) {
      return;
    }

    const handled = await handleApi(request, response);
    if (handled) {
      return;
    }
    serveStatic(request, response);
  } catch (error) {
    logger.error("请求处理失败", { error: error.message });
    sendJson(response, 500, {
      ok: false,
      message: error.message
    });
  }
});

server.listen(runtimeConfig.port, runtimeConfig.host, () => {
  logger.info("Web 服务已启动", {
    host: runtimeConfig.host,
    port: runtimeConfig.port,
    url: `http://localhost:${runtimeConfig.port}`
  });
  monitorService.start();
});
