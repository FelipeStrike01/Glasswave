const path = require("node:path"),
  { spawn } = require("node:child_process"),
  readline = require("node:readline");
const { app } = require("electron");
const { identify } = require("../icons");
const executable = path.join(
  app.isPackaged ? process.resourcesPath : path.join(__dirname, "../../native"),
  "Levels.exe",
);
module.exports = function mixer(notify, theme) {
  let timer,
    child,
    pending = false,
    queue = new Map(),
    valid = new Set();
  function flush() {
    if (pending || !child?.stdin.writable) return;
    const [key, value] = queue.entries().next().value || [-1, -1];
    queue.delete(key);
    pending = true;
    child.stdin.write("mix " + key + " " + value + "\n");
  }
  function start() {
    if (child) return;
    const proc = (child = spawn(executable, [], {
      windowsHide: true,
      stdio: ["pipe", "pipe", "ignore"],
    }));
    proc.stdin.on("error", () => {});
    proc.on("error", () => {});
    proc.on("close", () => {
      if (child === proc) {
        stop();
        notify([]);
      }
    });
    readline.createInterface({ input: proc.stdout }).on("line", (line) => {
      if (proc !== child) return;
      pending = false;
      let rows = [];
      try {
        rows = JSON.parse(line);
      } catch {}
      if (!Array.isArray(rows)) rows = [];
      valid = new Set(rows.map((r) => r.id));
      notify(
        rows.map((r) => {
          const match = identify(r.name);
          return {
            ...r,
            key: r.name,
            name: match?.name || r.name,
            icon: match
              ? "../icons/" +
                (theme() === "white" ? "white" : "dark") +
                "/" +
                match.id +
                ".svg"
              : null,
          };
        }),
      );
      if (queue.size) flush();
    });
    flush();
    timer = setInterval(flush, 1100);
  }
  function stop() {
    clearInterval(timer);
    child?.stdin.end();
    child = null;
    pending = false;
    queue.clear();
    valid.clear();
  }
  function set(id, value) {
    if (
      !valid.has(id) ||
      !Number.isInteger(value) ||
      !(value === -3 || value === -2 || (value >= 0 && value <= 100))
    )
      return;
    queue.set(id, value);
    flush();
  }
  return { start, stop, set };
};
