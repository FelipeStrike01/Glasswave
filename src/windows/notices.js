const { powerMonitor } = require("electron");
const path = require("node:path"),
  { spawn } = require("node:child_process"),
  readline = require("node:readline");
module.exports = function (notify, changed = () => {}, clear = () => {}) {
  let status = "off";
  function update(next) {
    if (status === next) return;
    status = next;
    changed();
  }
  let proc,
    previous,
    locked = false,
    stopping;
  function lock() {
    locked = true;
    clear();
  }
  function unlock() {
    locked = false;
  }
  powerMonitor.on("lock-screen", lock);
  powerMonitor.on("unlock-screen", unlock);
  function stop() {
    if (proc) {
      const old = proc;
      proc = null;
      stopping = old;
      old.once("close", () => {
        if (stopping === old) stopping = null;
      });
      old.stdin.end();
    }
  }
  function configure(config) {
    const key = [
      config.mirror,
      config.privateNotice,
      config.quietBanners,
    ].join();
    if (key === previous) return;
    previous = key;
    stop();
    const old = stopping;
    update(config.mirror ? "checking" : "off");
    if (!config.mirror) return;
    if (old) {
      old.once("close", () => {
        if (previous === key) {
          previous = null;
          configure(config);
        }
      });
      return;
    }
    const script = path.join(__dirname, "notices.ps1");
    const p = (proc = spawn(
      path.join(
        process.env.SystemRoot,
        "System32/WindowsPowerShell/v1.0/powershell.exe",
      ),
      [
        "-NoProfile",
        "-STA",
        "-NonInteractive",
        "-Command",
        "& { " +
          require("node:fs").readFileSync(script, "utf8") +
          "\n} " +
          (config.privateNotice ? "private" : "full") +
          (config.quietBanners ? " quiet" : ""),
      ],
      { windowsHide: true, stdio: ["pipe", "pipe", "ignore"] },
    ));
    p.stdin.on("error", () => {});
    p.on("error", () => {});
    p.on("close", (code) => {
      if (proc === p) {
        proc = null;
        update(code === 3 ? "denied" : "failed");
        if (locked) return;
        notify(
          "Glasswave",
          "Acesso indisponível. Confira as permissões de notificações do Windows.",
        );
      }
    });
    readline.createInterface({ input: p.stdout }).on("line", (line) => {
      if (proc !== p) return;
      try {
        const { title, body, status } = JSON.parse(line);
        if (status === "ready") return update("ready");
        if (locked || !title || typeof body !== "string") return;
        notify(String(title).slice(0, 64), String(body).slice(0, 155));
      } catch {}
    });
  }
  return {
    configure,
    get status() {
      return status;
    },
    retry(config) {
      if (config.mirror && !proc) {
        previous = null;
        configure(config);
      }
    },
    close() {
      previous = null;
      stop();
      powerMonitor.off("lock-screen", lock);
      powerMonitor.off("unlock-screen", unlock);
    },
  };
};
