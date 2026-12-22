const { BrowserWindow, ipcMain, shell, app } = require("electron");
const path = require("node:path");
const { spawn } = require("node:child_process");
const readline = require("node:readline");
const { symbol, geometry, normalize } = require("./panel-model");
const backdrop = require("../windows/backdrop");
const helper = path.join(
  app.isPackaged ? process.resourcesPath : path.join(__dirname, "../../native"),
  "Panels.exe",
);

function worker(op, receive) {
  const child = spawn(helper, [op], {
    windowsHide: true,
    stdio: ["pipe", "pipe", "ignore"],
  });
  child.stdin.on("error", () => {});
  child.on("error", () => {});
  if (receive)
    readline.createInterface({ input: child.stdout }).on("line", (line) => {
      let data;
      try {
        data = JSON.parse(line);
      } catch {
        return;
      }
      receive(data);
    });
  return child;
}

module.exports = function panels({ restore, settings, nativeTray }) {
  let win,
    blur,
    mode,
    ready = false,
    prefs,
    apps = [],
    shortcuts = [],
    minimized = [],
    tray = [],
    trayProcess,
    indexer,
    position,
    signature = "",
    indexed = 0,
    closing;
  const send = (key, value) => {
    if (ready && win && !win.isDestroyed())
      win.webContents.send("panel-data", key, value);
  };
  function close() {
    mode = null;
    trayProcess?.stdin.end();
    trayProcess = null;
    clearTimeout(closing);
    if (win && !win.isDestroyed()) win.hide();
    if (blur && !blur.plane.isDestroyed()) blur.plane.hide();
  }
  function place() {
    if (!win || !mode || !position) return;
    const { monitor, layout, bounds } = position;
    const b = geometry(monitor, layout, bounds, mode === "start");
    win.setBounds(b);
    blur?.position(b);
    blur?.mask(b, {
      x: 0,
      y: 0,
      width: b.width,
      height: b.height,
      radius: 27,
      opaque: false,
    });
  }
  function list() {
    if (mode !== "start") return;
    send(
      "apps",
      apps.map(({ name, icon }, id) => ({
        name,
        id,
        icon: symbol(name, prefs.iconTheme) || icon,
      })),
    );
  }
  function index() {
    if (indexer || Date.now() - indexed < 60000) return;
    const proc = (indexer = worker("apps", (data) => {
      if (proc !== indexer) return;
      if (Array.isArray(data)) {
        apps = data;
        indexed = Date.now();
        list();
        proc.stdin.end(JSON.stringify(apps.map((_, i) => i)) + "\n");
      } else if (apps[data.index]) {
        const item = apps[data.index];
        item.icon = data.image;
        if (mode === "start" && !symbol(item.name, prefs.iconTheme))
          send("icon", { id: data.index, icon: data.image });
      }
    }));
    proc.on("close", () => {
      if (proc === indexer) {
        indexer = null;
        list();
      }
    });
  }
  function background() {
    tray = [];
    const process = (trayProcess = worker("tray", (items) => {
      if (trayProcess !== process || !Array.isArray(items)) return;
      tray = items.map(({ name, id }) => ({
        id,
        name,
        icon:
          symbol(name, prefs.iconTheme) ||
          apps.find((a) => normalize(name).startsWith(normalize(a.name)))?.icon,
      }));
      send("tray", tray);
    }));
    process.on("close", () => {
      if (trayProcess === process) {
        trayProcess = null;
        send("tray", []);
      }
    });
  }
  function present() {
    if (!ready || !mode) return;
    place();
    send("open", {
      mode,
      prefs: { motion: prefs.motion, wall: prefs.wall, density: prefs.density },
      shortcuts,
      minimized,
    });
    if (mode === "start") {
      list();
      index();
    } else background();
    blur?.plane.showInactive();
    win.show();
    win.focus();
  }
  function toggle(next) {
    if (mode === next) {
      close();
      return;
    }
    if (mode) close();
    mode = next;
    if (!win) {
      blur = backdrop();
      win = new BrowserWindow({
        parent: blur?.plane,
        show: false,
        transparent: true,
        frame: false,
        skipTaskbar: true,
        resizable: false,
        alwaysOnTop: true,
        hasShadow: false,
        webPreferences: {
          sandbox: true,
          contextIsolation: true,
          preload: path.join(__dirname, "panel-preload.js"),
        },
      });
      win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
      win.webContents.on("will-navigate", (e) => e.preventDefault());
      win.on("blur", () => {
        clearTimeout(closing);
        closing = setTimeout(() => {
          if (win && !win.isFocused()) close();
        }, 100);
      });
      win.on("focus", () => clearTimeout(closing));
      win.on("closed", () => {
        win = null;
        ready = false;
        close();
        if (blur && !blur.plane.isDestroyed()) blur.plane.destroy();
        blur = null;
      });
      win.webContents.once("did-finish-load", () => {
        ready = true;
        present();
      });
      win.loadFile(path.join(__dirname, "panel.html")).catch(() => close());
    } else present();
  }
  function update(state, rows, items, options) {
    position = state;
    prefs = options;
    shortcuts = rows.map(({ name, icon }, i) => ({
      name,
      icon,
      id: items[i].key,
    }));
    const next = items.flatMap((item, i) =>
      item.windows
        .filter((w) => w.min)
        .map((w) => ({
          name: item.name,
          title: w.title,
          id: w.id,
          icon: rows[i].icon,
        })),
    );
    const key = JSON.stringify(next.map((w) => [w.id, w.title]));
    minimized = next;
    if (mode === "tray" && key !== signature) send("minimized", next);
    signature = key;
  }
  function action(e, op, id) {
    if (!mode || e.sender !== win?.webContents) return;
    if (op === "close") return close();
    if (op === "native") {
      close();
      nativeTray();
      return;
    }
    if (op === "settings") {
      close();
      settings();
      return;
    }
    if (op === "windows") {
      close();
      void shell.openExternal("ms-settings:");
      return;
    }
    if (op === "folder") {
      close();
      void shell.openPath(app.getPath("home"));
      return;
    }
    if (op === "shortcut" && shortcuts.some((s) => s.id === id)) {
      close();
      restore(id);
      return;
    }
    if (!Number.isSafeInteger(id) || id < 0) return;
    if (op === "restore" && minimized.some((s) => s.id === id)) {
      close();
      restore(id);
    }
    if (op === "tray" && trayProcess && tray.some((s) => s.id === id)) {
      const child = trayProcess;
      trayProcess = null;
      close();
      child.stdin.end(id + "\n");
    }
    if (op === "launch" && mode === "start" && apps[id]) {
      close();
      const proc = worker("launch");
      proc.stdin.end(JSON.stringify(apps[id].key) + "\n");
    }
  }
  ipcMain.on("panel-action", action);
  return {
    toggle,
    update,
    close,
    get active() {
      return !!mode;
    },
    dispose() {
      close();
      indexer?.kill();
      win?.destroy();
      ipcMain.off("panel-action", action);
    },
  };
};
