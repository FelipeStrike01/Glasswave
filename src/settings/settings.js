const {
  app,
  ipcMain,
  BrowserWindow,
  globalShortcut,
  dialog,
  clipboard,
  nativeImage,
} = require("electron");
const path = require("node:path"),
  fs = require("node:fs");
const { groups, defaults, validate } = require("./preferences");
const filename = path.join(app.getPath("userData"), "preferences.json");
let config = defaults;
try {
  config = validate(JSON.parse(fs.readFileSync(filename, "utf8")));
} catch {}
module.exports = function settings({ track, change, command }) {
  let win,
    until = 0,
    timeout,
    wall = "",
    modified = 0,
    device = { kind: "speaker", name: "Saída padrão" },
    warning = "";
  const shortcuts = new Set();
  function snapshot() {
    const s = track();
    return {
      groups,
      config,
      device,
      until,
      warning,
      wall,
      sources: s.sources || [],
      current: s.app,
      version: app.isPackaged ? app.getVersion() : "dev",
    };
  }
  function ping() {
    if (win && !win.isDestroyed()) win.webContents.send("data", snapshot());
  }
  function show() {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.show();
      win.focus();
      return;
    }
    win = new BrowserWindow({
      title: "Glasswave",
      width: 956,
      height: 725,
      minWidth: 760,
      minHeight: 530,
      backgroundColor: "#101116",
      show: false,
      autoHideMenuBar: true,
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        preload: path.join(__dirname, "settings-preload.js"),
      },
    });
    win.setMenu(null);
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (e) => e.preventDefault());
    win.once("ready-to-show", () => win?.show());
    win.on("closed", () => (win = null));
    win.loadFile(path.join(__dirname, "settings.html"));
  }
  function bind() {
    for (const key of shortcuts) globalShortcut.unregister(key);
    shortcuts.clear();
    warning = "";
    const register = (key, action) => {
      const combo = "Control+Alt+Shift+" + key;
      if (globalShortcut.register(combo, action)) shortcuts.add(combo);
      else warning = "Atalho em uso • " + combo;
    };
    register("G", show);
    if (config.copy)
      register("C", () => {
        const s = track();
        if (s.connected)
          clipboard.writeText([s.title, s.artist].filter(Boolean).join(" — "));
      });
    if (config.keys)
      for (const [key, id] of [
        ["Left", "prev"],
        ["Right", "next"],
        ["Space", "toggle"],
      ])
        register(key, () => command(id));
  }
  function save(input) {
    const old = config,
      next = validate(input);
    fs.mkdirSync(path.dirname(filename), { recursive: true });
    fs.writeFileSync(filename + ".tmp", JSON.stringify(next, null, 2));
    fs.renameSync(filename + ".tmp", filename);
    config = next;
    if (app.isPackaged && old.login !== next.login)
      app.setLoginItemSettings({
        openAtLogin: next.login,
        args: ["--background"],
      });
    if (old.copy !== next.copy || old.keys !== next.keys) bind();
    change(next, old);
    ping();
  }
  function wallpaper() {
    const file = path.join(
      app.getPath("appData"),
      "Microsoft",
      "Windows",
      "Themes",
      "TranscodedWallpaper",
    );
    try {
      const stat = fs.statSync(file);
      if (stat.mtimeMs === modified || stat.size > 60000000) return;
      const image = nativeImage.createFromBuffer(fs.readFileSync(file));
      if (image.isEmpty()) return;
      modified = stat.mtimeMs;
      wall = image
        .resize({ width: 128, height: 72, quality: "good" })
        .toDataURL();
      change(config, config);
      ping();
    } catch {}
  }
  ipcMain.handle("settings", async (e, op, value) => {
    if (e.sender !== win?.webContents) return;
    if (op === "set") save({ ...config, ...value });
    if (op === "reset") save(defaults);

    if (op === "sleep") {
      clearTimeout(timeout);
      if (until) until = 0;
      else {
        until = Date.now() + config.sleep * 60000;
        timeout = setTimeout(() => {
          until = 0;
          if (track().playing) command("pause");
          ping();
        }, config.sleep * 60000);
      }
    }
    if (op === "export") {
      const { filePath } = await dialog.showSaveDialog(win, {
        defaultPath: "Glasswave.json",
        filters: [{ name: "JSON", extensions: ["json"] }],
      });
      if (filePath) fs.writeFileSync(filePath, JSON.stringify(config, null, 2));
    }
    if (op === "import") {
      const { filePaths } = await dialog.showOpenDialog(win, {
        properties: ["openFile"],
        filters: [{ name: "JSON", extensions: ["json"] }],
      });
      if (filePaths[0]) {
        if (fs.statSync(filePaths[0]).size > 65536)
          throw Error("Arquivo muito grande");
        const input = JSON.parse(fs.readFileSync(filePaths[0], "utf8"));
        if (
          !input ||
          !Object.keys(defaults).some((k) => Object.hasOwn(input, k))
        )
          throw Error("Arquivo inválido");
        save({ ...input, login: config.login });
      }
    }
    return snapshot();
  });
  bind();
  const refresh = setInterval(wallpaper, 15000);
  setImmediate(wallpaper);
  return {
    get config() {
      return config;
    },
    get payload() {
      return { ...config, wall, deviceInfo: device };
    },
    show,
    ping,
    output(v) {
      device = v;
      change(config, config);
      ping();
    },
    setDock(v) {
      if (config.nativeBar !== !v) save({ ...config, nativeBar: !v });
    },
    close() {
      clearInterval(refresh);
      clearTimeout(timeout);
      for (const key of shortcuts) globalShortcut.unregister(key);
    },
  };
};
