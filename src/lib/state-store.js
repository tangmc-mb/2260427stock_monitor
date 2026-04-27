const { STATE_PATH } = require("./constants");
const { readJson, writeJson, ensureDir } = require("./files");

function createStateStore() {
  ensureDir(STATE_PATH);

  return {
    load() {
      return readJson(STATE_PATH, {
        lastRunAt: null,
        lastSuccessAt: null,
        lastError: null,
        alerts: {},
        lastResults: []
      });
    },
    save(nextState) {
      writeJson(STATE_PATH, nextState);
      return nextState;
    }
  };
}

module.exports = {
  createStateStore
};
