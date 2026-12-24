const { app, BrowserWindow, screen, shell } = require("electron");
const { spawn } = require("node:child_process");
const path = require("node:path");
const readline = require("node:readline");
const fs = require("node:fs");
const { Notification } = require("electron");
module.exports = function system(notify, config, onDevice, announce) {
  const state = {
    brightness: null,
    volume: null,
    muted: false,
    software: false,
    night: false,
    focus: 0,
    dock: false,
  };
  let tint = null,
    focusTimer;
  let shade = null,
    polling,
    closed = false;
  const helper = path.join(
    app.isPackaged
      ? process.resourcesPath
      : path.join(__dirname, "../../native"),
    "Levels.exe",
  );
  function send() {
    notify({ ...state });
  }
  const user = require("koffi").load("user32.dll");
  const position = user.func(
    "int SetWindowPos(uintptr_t,uintptr_t,int,int,int,int,uint32_t)",
  );
  function cover(win) {
    if (!win || win.isDestroyed()) return;
    const display = screen.getPrimaryDisplay(),
      a = screen.dipToScreenPoint(display.bounds),
      b = display.bounds;
    position(
      win.getNativeWindowHandle().readBigUInt64LE(),
      0,
      a.x,
      a.y,
      Math.round(b.width * display.scaleFactor),
      Math.round(b.height * display.scaleFactor),
      0x14,
    );
  }
  function dim(value) {
    if (!value && value !== 0) return;
    if (value >= 100) {
      shade?.hide();
      return;
    }
    if (!shade) {
      shade = new BrowserWindow({
        width: 64,
        height: 64,
        maximizable: false,
        thickFrame: false,
        transparent: true,
        backgroundColor: "#000000",
        frame: false,
        show: false,
        hasShadow: false,
        skipTaskbar: true,
        focusable: false,
        alwaysOnTop: true,
        resizable: true,
        webPreferences: {
          sandbox: true,
          contextIsolation: true,
          nodeIntegration: false,
        },
      });
      shade.setIgnoreMouseEvents(true);
      shade.setAlwaysOnTop(true, "floating");
      shade.loadFile(path.join(__dirname, "shade.html"));
    }
    shade.setOpacity((config.limit / 100) * (1 - value / 100));
    if (!shade.isVisible()) {
      cover(shade);
      shade.showInactive();
    }
    cover(shade);
  }
  function channel(kind) {
    let busy = false,
      queued = null,
      dead = false;
    const child = spawn(helper, [], {
      windowsHide: true,
      stdio: ["pipe", "pipe", "ignore"],
    });
    function write(cmd) {
      if (dead || closed) return;
      if (busy) {
        if (cmd !== kind) queued = cmd;
        return;
      }
      busy = true;
      child.stdin.write(cmd + "\n");
    }
    function unavailable() {
      if (closed) return;
      if (kind === "brightness") {
        state.software = true;
        state.brightness = 100;
      } else state.volume = null;
      send();
    }
    readline.createInterface({ input: child.stdout }).on("line", (line) => {
      busy = false;
      const [key, value, mute] = line.split(" ");
      if (key !== kind || !Number.isFinite(Number(value))) unavailable();
      else if (!queued) {
        state[kind] = Number(value);
        if (kind === "volume") state.muted = mute === "1";
        send();
      }
      if (queued) {
        const cmd = queued;
        queued = null;
        write(cmd);
      }
    });
    child.stdin.on("error", () => {});
    child.on("error", () => {});
    child.on("close", () => {
      dead = true;
      unavailable();
    });
    return { write, stop: () => child.kill() };
  }
  const audio = channel("volume"),
    light = channel("brightness");
  function switches(executable, args) {
    const worker = spawn(executable, args, {
      windowsHide: true,
      stdio: ["pipe", "pipe", "ignore"],
    });
    let pending = 0;
    worker.on("error", () => {});
    worker.stdin.on("error", () => {});
    readline.createInterface({ input: worker.stdout }).on("line", (line) => {
      pending = Math.max(0, pending - 1);
      if (closed) return;
      try {
        const { error, ...result } = JSON.parse(line);
        Object.assign(state, result);
        notify({ ...state, error });
      } catch {
        notify({ ...state, error: "Ajuste indisponível" });
      }
    });
    return {
      write(cmd) {
        if (worker.exitCode !== null || !worker.stdin.writable) {
          if (cmd !== "read")
            notify({ ...state, error: "Ajuste indisponível" });
          return;
        }
        if (pending && cmd === "read") return;
        pending++;
        worker.stdin.write(cmd + "\n");
      },
      stop() {
        worker.stdin.end();
      },
    };
  }
  const output = spawn(helper, [], {
    windowsHide: true,
    stdio: ["pipe", "pipe", "ignore"],
  });
  let lastDevice = "";
  output.on("error", () => {});
  output.stdin.on("error", () => {});
  readline.createInterface({ input: output.stdout }).on("line", (line) => {
    if (line === lastDevice || closed) return;
    try {
      onDevice(JSON.parse(line));
      lastDevice = line;
    } catch {}
  });
  const pollDevice = () => {
    if (output.stdin.writable) output.stdin.write("output\n");
  };
  pollDevice();
  const deviceTimer = setInterval(pollDevice, 3200);
  audio.write("volume");
  const prefs = switches(helper, []);
  const radios = switches(
    path.join(
      process.env.SystemRoot,
      "System32",
      "WindowsPowerShell",
      "v1.0",
      "powershell.exe",
    ),
    [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      fs.readFileSync(path.join(__dirname, "radios.ps1"), "utf8"),
    ],
  );
  function warm() {
    if (!tint) {
      tint = new BrowserWindow({
        width: 64,
        height: 64,
        maximizable: false,
        thickFrame: false,
        backgroundColor: "#ff851b",
        transparent: true,
        frame: false,
        show: false,
        hasShadow: false,
        skipTaskbar: true,
        focusable: false,
        alwaysOnTop: true,
        resizable: true,
      });
      tint.setIgnoreMouseEvents(true);
      tint.setOpacity(config.warm / 100);
    }
    if (state.night) tint.hide();
    else {
      cover(tint);
      tint.showInactive();
      cover(tint);
    }
    state.night = tint.isVisible();
    send();
  }
  let lastPeriod = null;
  function checkPeriod() {
    const active =
      config.schedule &&
      require("../settings/preferences").inPeriod(
        new Date().getHours(),
        config.from,
        config.until,
      );
    if (
      lastPeriod !== active &&
      (config.schedule || lastPeriod) &&
      state.night !== active
    )
      warm();
    lastPeriod = active;
  }
  checkPeriod();
  const scheduleTimer = setInterval(checkPeriod, 15000);
  function focus() {
    clearTimeout(focusTimer);
    if (state.focus) {
      state.focus = 0;
      send();
      return;
    }
    state.focus = Date.now() + config.focus * 60 * 1000;
    send();
    focusTimer = setTimeout(
      () => {
        state.focus = 0;
        send();
        if (config.notify && config.banners && announce)
          announce("Foco", "Sessão de foco concluída.");
        else if (config.notify && Notification.isSupported())
          new Notification({
            title: "Glasswave",
            body: "Sessão de foco concluída.",
          }).show();
      },
      config.focus * 60 * 1000,
    );
  }
  function refresh() {
    prefs.write("read");
    radios.write("read");
    audio.write("volume");
    if (!state.software) light.write("brightness");
    send();
  }
  function reposition() {
    cover(tint);
    cover(shade);
  }
  screen.on("display-metrics-changed", reposition);
  return {
    configure(v) {
      config = v;
      checkPeriod();
      if (tint) tint.setOpacity(v.warm / 100);
      if (state.software && shade) dim(state.brightness);
    },
    adjust(amount) {
      if (Number.isFinite(amount) && state.volume != null) {
        state.volume = Math.max(0, Math.min(100, state.volume + amount));
        audio.write("volume " + state.volume);
      }
    },
    setDock(value) {
      state.dock = value;
      send();
    },
    action(cmd, value) {
      if (cmd === "watch") {
        clearInterval(polling);
        if (value === true) {
          refresh();
          polling = setInterval(refresh, 1300);
        }
      } else if (
        ["dark", "shellDark", "transparency", "awake", "mic"].includes(cmd)
      )
        prefs.write(cmd);
      else if (["network", "bluetooth"].includes(cmd)) radios.write(cmd);
      else if (cmd === "night") warm();
      else if (cmd === "focus") focus();
      else if (cmd === "mute") audio.write("mute");
      else if (cmd === "volume" || cmd === "brightness") {
        if (!Number.isInteger(value) || value < 0 || value > 100) return;
        if (cmd === "brightness" && state.software) {
          dim(value);
          state.brightness = value;
          send();
        } else (cmd === "volume" ? audio : light).write(cmd + " " + value);
      } else if (cmd === "calculator" || cmd === "clock") {
        const file = cmd === "calculator" ? "calc.exe" : "control.exe";
        if (cmd === "clock")
          shell
            .openExternal("ms-clock:")
            .catch(() => notify({ ...state, error: "Relógio indisponível" }));
        else
          spawn(path.join(process.env.SystemRoot, "System32", file), [], {
            stdio: "ignore",
          }).on("error", () => {});
      }
    },
    close() {
      closed = true;
      clearInterval(scheduleTimer);
      clearInterval(deviceTimer);
      output.stdin.end();
      clearInterval(polling);
      clearTimeout(focusTimer);
      prefs.stop();
      radios.stop();
      if (tint && !tint.isDestroyed()) tint.destroy();
      audio.stop();
      light.stop();
      screen.removeListener("display-metrics-changed", reposition);
      if (shade && !shade.isDestroyed()) shade.destroy();
    },
  };
};
