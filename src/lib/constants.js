const path = require("path");

const ROOT_DIR = path.resolve(__dirname, "..", "..");

module.exports = {
  ROOT_DIR,
  CONFIG_PATH: path.join(ROOT_DIR, "config", "positions.json"),
  POSITIONS_EXAMPLE_PATH: path.join(ROOT_DIR, "config", "positions.example.json"),
  STATE_PATH: path.join(ROOT_DIR, "state", "alerts.json"),
  LOG_PATH: path.join(ROOT_DIR, "logs", "monitor.log"),
  PUBLIC_DIR: path.join(ROOT_DIR, "public"),
  CHINA_TIMEZONE: "Asia/Shanghai",
  EASTMONEY_URL: "https://push2.eastmoney.com/api/qt/ulist.np/get",
  DEFAULT_PORT: 3030,
  DEFAULT_POLL_INTERVAL_MINUTES: 5,
  DEFAULT_POLL_JITTER_SECONDS: 20,
  DEFAULT_COOLDOWN_MINUTES: 1440
};
