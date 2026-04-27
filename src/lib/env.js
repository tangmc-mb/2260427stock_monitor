const fs = require("fs");
const path = require("path");
const {
  DEFAULT_PORT,
  DEFAULT_POLL_INTERVAL_MINUTES,
  DEFAULT_POLL_JITTER_SECONDS,
  DEFAULT_COOLDOWN_MINUTES
} = require("./constants");

function loadDotEnv() {
  const envPath = path.resolve(process.cwd(), ".env");
  if (!fs.existsSync(envPath)) {
    return;
  }

  const raw = fs.readFileSync(envPath, "utf8");
  const lines = raw.split(/\r?\n/);

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    const separatorIndex = trimmed.indexOf("=");
    if (separatorIndex === -1) {
      continue;
    }

    const key = trimmed.slice(0, separatorIndex).trim();
    let value = trimmed.slice(separatorIndex + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

function toNumber(value, fallbackValue) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallbackValue;
}

function loadRuntimeConfig() {
  loadDotEnv();

  return {
    host: process.env.HOST || "127.0.0.1",
    port: toNumber(process.env.PORT, DEFAULT_PORT),
    pushplusToken: process.env.PUSHPLUS_TOKEN || "",
    pollIntervalMinutes: toNumber(
      process.env.POLL_INTERVAL_MINUTES,
      DEFAULT_POLL_INTERVAL_MINUTES
    ),
    pollJitterSeconds: toNumber(
      process.env.POLL_JITTER_SECONDS,
      DEFAULT_POLL_JITTER_SECONDS
    ),
    cooldownMinutes: toNumber(
      process.env.TRIGGER_COOLDOWN_MINUTES,
      DEFAULT_COOLDOWN_MINUTES
    ),
    basicAuthUser: process.env.BASIC_AUTH_USER || "",
    basicAuthPass: process.env.BASIC_AUTH_PASS || ""
  };
}

module.exports = {
  loadRuntimeConfig
};
