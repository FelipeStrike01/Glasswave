const {
  app,
  ipcMain,
  BrowserWindow,
  globalShortcut,
  dialog,
  clipboard,
  nativeImage,
  Notification,
} = require("electron");
const path = require("node:path"),
  fs = require("node:fs");
const { groups, defaults, validate } = require("./preferences");
const filename = path.join(app.getPath("userData"), "preferences.json");
let config = defaults;
try {
  const previous = JSON.parse(fs.readFileSync(filename, "utf8"));
  if (!Object.hasOwn(previous, "iconTheme") && previous.radius === 21)
    delete previous.radius;
  config = validate(previous);
} catch {}
module.exports = function settings({
  track,
  noticeStatus = () => "off",
  retryNotices,
  change,
  command,
  library,
  spotlight,
  assist,
  announce,
  today,
}) {
  let win,
    until = 0,
    timeout,
    wall = "",
    wallKey = null,
    wallSource = "",
    closed = false,
    reading = false,
    device = { kind: "speaker", name: "Saída padrão" },
    warning = "";
  const shortcuts = new Set();
  const readWall = require("../windows/wallpaper").createReader({
    app,
    nativeImage,
  });
  const kit = require("../integrations").integration(
    app.getPath("userData"),
    ping,
  );
  kit.configure(config);
  let toast;
  const updates = require("../updates")(
    app.isPackaged ? require("electron-updater").autoUpdater : null,
    () => {
      ping();
      if (
        updates.state.phase === "available" &&
        (!win?.isVisible() || win.isMinimized()) &&
        Notification.isSupported()
      ) {
        if (config.banners && announce) {
          announce(
            "Glasswave " + updates.state.version,
            "Atualização disponível nas preferências.",
          );
          return;
        }
        toast = new Notification({
          title: "Glasswave " + updates.state.version + " disponível",
          body: "Abra as preferências para baixar e instalar a atualização.",
        });
        toast.once("click", () => {
          if (closed) return;
          show();
          const open = () => win?.webContents.send("show-updates");
          if (win.webContents.isLoading())
            win.webContents.once("did-finish-load", open);
          else open();
        });
        toast.show();
      }
    },
  );
  function scheduledCheck() {
    if (
      config.autoCheck &&
      ["idle", "current", "error"].includes(updates.state.phase)
    )
      void updates.run("check");
  }
  const initial = setTimeout(scheduledCheck, 4500);
  const periodic = setInterval(scheduledCheck, 6 * 60 * 60 * 1000);
  function snapshot() {
    const s = track();
    return {
      kit: kit.snapshot(),
      groups,
      noticeStatus: noticeStatus(),
      config,
      device,
      until,
      warning,
      wall,
      wallSource,
      update: updates.state,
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
    if (config.aiKeys) {
      for (const [combo, kind] of [
        ["Control+Alt+Space", "voice"],
        ["Control+Alt+G", "text"],
      ]) {
        if (globalShortcut.register(combo, () => assist(kind)))
          shortcuts.add(combo);
        else warning = "Atalho em uso • " + combo;
      }
    }
    if (config.spotlight) {
      if (globalShortcut.register("Alt+Space", spotlight))
        shortcuts.add("Alt+Space");
      else warning = "Alt + Espaço já está em uso";
    }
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
    kit.configure(config);
    if (app.isPackaged && old.login !== next.login)
      app.setLoginItemSettings({
        openAtLogin: next.login,
        args: ["--background"],
      });
    if (
      old.aiKeys !== next.aiKeys ||
      old.copy !== next.copy ||
      old.keys !== next.keys ||
      old.spotlight !== next.spotlight
    )
      bind();
    if (next.engine !== old.engine) void wallpaper();
    if (next.autoCheck && !old.autoCheck) scheduledCheck();
    change(next, old);
    ping();
  }
  async function wallpaper() {
    if (reading || closed) return;
    reading = true;
    const engine = config.engine;
    try {
      const result = await readWall(engine);
      if (closed || engine !== config.engine || wallKey === result.key) return;
      wallKey = result.key;
      wall = result.wall;
      wallSource = result.source;
      change(config, config);
      ping();
    } finally {
      reading = false;
      if (!closed && engine !== config.engine) void wallpaper();
    }
  }
  ipcMain.handle("settings", async (e, op, value) => {
    if (e.sender !== win?.webContents) return;
    if (op === "spicetify") await kit.run(value);
    if (op === "connection") {
      try {
        return await require("../assistant/providers").configure(value);
      } catch (error) {
        return { message: error.message };
      }
    }
    if (op === "today") {
      today();
      return;
    }
    if (op === "tryAssistant") {
      assist("text");
      return;
    }
    if (op === "previewNotice") {
      announce("Glasswave", "Tudo pronto. Seus avisos aparecem aqui.");
      return;
    }
    if (op === "retryNotices") return retryNotices();
    if (op === "notifications") {
      void require("electron").shell.openExternal("ms-settings:notifications");
      return;
    }
    if (op === "library") return library();
    if (op === "desktop-font") {
      try {
        if (await require("../desktop/fonts").choose(win)) { change(config, config); return { ok: true }; }
      } catch (error) { return { error: error.message }; }
      return {};
    }
    if (op === "catalog")
      return require("../icons").catalog.map(({ id, name, category }) => ({
        id,
        name,
        category,
      }));
    if (op === "update") {
      void updates.run(value);
      return snapshot();
    }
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
        save({
          ...input,
          appleArtwork: config.appleArtwork,
          richPresence: config.richPresence,
          sharePlaylist: config.sharePlaylist,
          login: config.login,
          mirror: config.mirror,
          quietBanners: config.quietBanners,
          provider: config.provider,
          transcriber: config.transcriber,
          autoLaunch: config.autoLaunch,
        });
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
    lockDesktop() { save({ ...config, desktopLocked: !config.desktopLocked }); },
    resizeMond(direction) { save({ ...config, desktopMondScale: config.desktopMondScale + direction * 5 }); },
    editDesktop() {
      show();
      const view = win.webContents;
      const open = () => view.send("show-desktop");
      if (view.isLoading()) view.once("did-finish-load", open);
      else open();
    },
    get window() {
      return win;
    },
    editAssistant() {
      show();
      const view = win.webContents;
      const open = () => view.send("show-assistant");
      if (view.isLoading()) view.once("did-finish-load", open);
      else open();
    },
    editWidgets() {
      show();
      const view = win.webContents;
      const open = () => view.send("show-widgets");
      if (view.isLoading()) view.once("did-finish-load", open);
      else open();
    },
    ping,
    media: kit.media,
    output(v) {
      device = v;
      change(config, config);
      ping();
    },
    setDock(v) {
      if (config.nativeBar !== !v) save({ ...config, nativeBar: !v });
    },
    close() {
      closed = true;
      kit.close();
      toast?.close();
      clearTimeout(initial);
      clearInterval(periodic);
      clearInterval(refresh);
      clearTimeout(timeout);
      for (const key of shortcuts) globalShortcut.unregister(key);
    },
  };
};
