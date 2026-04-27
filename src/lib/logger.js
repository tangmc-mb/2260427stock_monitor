const { LOG_PATH } = require("./constants");
const { appendLog } = require("./files");

function createLogger() {
  function format(level, message, extra) {
    const payload = extra ? ` ${JSON.stringify(extra)}` : "";
    return `[${new Date().toISOString()}] [${level}] ${message}${payload}`;
  }

  function write(level, message, extra) {
    const line = format(level, message, extra);
    appendLog(LOG_PATH, line);
    if (level === "ERROR") {
      console.error(line);
      return;
    }
    console.log(line);
  }

  return {
    info(message, extra) {
      write("INFO", message, extra);
    },
    warn(message, extra) {
      write("WARN", message, extra);
    },
    error(message, extra) {
      write("ERROR", message, extra);
    }
  };
}

module.exports = {
  createLogger
};
