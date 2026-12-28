const { BrowserWindow, ipcMain, shell, app, screen } = require("electron");
const path = require("node:path");
const { spawn } = require("node:child_process");
const readline = require("node:readline");
const { symbol, geometry, normalize, appId } = require("./panel-model");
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

module.exports = function panels({
  restore,
  settings,
  nativeTray,
  attach,
  widgets,
  widgetsChanged = () => {},
}) {
  let win,
    blur,
    mode,
    ready = false,
    prefs = {},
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
  let seam = null;
  let screenKey = "",
    lastWidgets = "",
    focusAudio = "",
    playing = null;
  const mixer = require("./mixer")(
    (rows) => send("audio", rows),
    () => prefs.iconTheme,
  );
  const iconFor = (a) =>
    symbol(a.name, prefs.iconTheme) ||
    require("../icons").themedIcon(a.key, a.name, prefs.iconTheme) ||
    a.icon;
  const waiters = new Set();
  function library(namesOnly = false) {
    index();
    const snapshot = () =>
      apps
        .map((a) => ({
          id: a.id,
          name: a.name,
          icon: namesOnly ? undefined : iconFor(a),
        }))
        .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
    if (!indexer || (namesOnly && apps.length))
      return Promise.resolve(snapshot());
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        waiters.delete(done);
        resolve(snapshot());
      };
      const timer = setTimeout(done, 4500);
      waiters.add(done);
    });
  }
  function matching(a) {
    if (!a) return;
    if (prefs.nativeBar) return;
    const icon = iconFor(a);
    return shortcuts.find(
      (s) =>
        s.id === a.key.toLowerCase() ||
        normalize(s.name) === normalize(a.name) ||
        (icon?.endsWith(".svg") && icon === s.icon),
    );
  }
  function syncWidgets() {
    const data = (prefs.widgets || []).map((w) => {
      const a = apps.find((a) => a.id === w.id);
      const live = matching(a);
      return {
        ...w,
        name: w.label || a?.name || w.id,
        icon: a ? iconFor(a) : null,
        count: live?.count || 0,
        available: !!a,
      };
    });
    const key = JSON.stringify(data);
    if (key !== lastWidgets) {
      lastWidgets = key;
      widgets(data);
    }
  }
  function configure(options) {
    prefs = options;
    if (prefs.widgets?.length) index();
    syncWidgets();
  }
  function launch(item) {
    close();
    const proc = worker("launch");
    proc.stdin.end(JSON.stringify(item.key) + "\n");
    return new Promise((resolve) => {
      proc.once("close", (code) => resolve(code === 0));
    });
  }
  function widget(id) {
    const w = prefs.widgets?.find((w) => w.id === id),
      item = apps.find((a) => a.id === id);
    if (!w || !item) return;
    const live = matching(item);
    if (w.action === "audio") {
      if (mode === "mixer") close();
      focusAudio = item.name;
      toggle("mixer");
      return;
    }
    if (w.action === "focus" && live?.count) {
      close();
      restore(live.id);
      return;
    }
    launch(item);
  }
  let exiting = false,
    expiry,
    generation = 0;
  function dismiss() {
    if (!mode || !ready || prefs.motion) return close();
    exiting = true;
    if (seam) attach(0);
    send("dismiss", ++generation);
    clearTimeout(expiry);
    // The renderer reports completion; this only recovers an unresponsive renderer.
    expiry = setTimeout(close, 1800);
  }
  function close() {
    clearTimeout(expiry);
    exiting = false;
    if (seam) attach(0);
    seam = null;
    mixer.stop();
    screenKey = "";
    mode = null;
    trayProcess?.stdin.end();
    trayProcess = null;
    clearTimeout(closing);
    if (win && !win.isDestroyed()) win.hide();
    if (blur && !blur.plane.isDestroyed()) blur.plane.hide();
  }
  function place() {
    if (!win || !mode) return;
    const monitor = screen.getPrimaryDisplay().bounds;
    const floating = mode === "search" || !position || prefs.nativeBar;
    const width = Math.min(620, monitor.width - 32),
      height = Math.min(420, monitor.height - 32);
    const b = floating
      ? {
          width,
          height,
          x: monitor.x + Math.round((monitor.width - width) / 2),
          y: monitor.y + Math.round((monitor.height - height) * 0.34),
        }
      : geometry(monitor, position.layout, position.bounds, mode !== "search");
    const stamp = JSON.stringify(b);
    if (stamp === screenKey) return;
    screenKey = stamp;
    if (floating && seam) { attach(0); send("seam", null); }
    seam = null;
    if (!floating) {
      seam = [b.width, b.height, position.layout.bar];
      if (!exiting) attach({ width: b.width, height: b.height, x: b.x - position.bounds.x });
      send("seam", seam);
    }

    win.setBounds(b);
    blur?.position(b);
    if (!seam)
      blur?.mask(b, {
        x: 0,
        y: 0,
        width: b.width,
        height: b.height,
        radius: seam ? prefs.radius : 27,
        opaque: false,
      });
  }
  function list() {
    if (mode !== "start" && mode !== "search") return;
    if (!indexed && indexer) return;
    send(
      "apps",
      apps.map((a, id) => ({
        name: a.name,
        uid: a.id,
        id,
        icon: iconFor(a),
      })),
    );
  }
  function index() {
    if (indexer || Date.now() - indexed < 60000) return;
    const proc = (indexer = worker("apps", (data) => {
      if (proc !== indexer) return;
      if (Array.isArray(data)) {
        apps = data.map((a) => ({ ...a, id: appId(a) }));
        syncWidgets();
        indexed = Date.now();
        for (const done of waiters) done();
        list();
        proc.stdin.end(JSON.stringify(apps.map((_, i) => i)) + "\n");
      } else if (apps[data.index]) {
        const item = apps[data.index];
        item.icon = data.image;
        if (
          (mode === "start" || mode === "search") &&
          iconFor(item) === data.image
        )
          send("icon", { id: data.index, icon: data.image });
      }
    }));
    proc.on("close", () => {
      if (proc === indexer) {
        indexer = null;
        for (const done of waiters) done();
        syncWidgets();
        widgetsChanged();
        if (!indexed) list();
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
      fresh: !win.isVisible(),
      generation: ++generation,
      seam,
      prefs: {
        motion: prefs.motion,
        wall: prefs.wall,
        density: prefs.density,
        palette: prefs.palette,
        accent: prefs.accent,
        art: playing,
        radius: prefs.radius,
      },
      focusAudio,
      shortcuts,
      minimized,
    });
    if (mode === "start" || mode === "search") {
      index();
      list();
    } else if (mode === "mixer") {
      focusAudio = "";
      mixer.start();
    } else background();
    blur?.plane.showInactive();
    win.show();
    win.focus();
    require("./window-control").focus({
      id: Number(win.getNativeWindowHandle().readBigUInt64LE()),
      pid: process.pid,
    });
    win.webContents.focus();
    if (mode === "start" || mode === "search") send("focus-query");
  }
  function toggle(next) {
    if (mode === next && !exiting) return dismiss();
    if (mode === next && exiting) {
      clearTimeout(expiry);
      exiting = false;
      if (seam) attach({ width: seam[0], height: seam[1], x: win.getBounds().x - position.bounds.x });
      present();
      return;
    }
    clearTimeout(expiry);
    if (exiting && seam && mode && mode !== "search" && next !== "search")
      attach({ width: seam[0], height: seam[1], x: win.getBounds().x - position.bounds.x });
    exiting = false;
    if (mode && mode !== "search" && next !== "search") {
      mixer.stop();
      trayProcess?.stdin.end();
      trayProcess = null;
      mode = next;
      present();
      return;
    }
    if (mode) close();
    mode = next;
    prepare();
  }
  function prepare() {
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
          if (win && !win.isFocused()) dismiss();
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
    if (mode && mode !== "search" && ready) place();
    shortcuts = rows.map(({ name, icon }, i) => ({
      name,
      icon,
      id: items[i].key,
      count: items[i].windows.length,
    }));
    if (prefs.widgets?.length) syncWidgets();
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
  function action(e, op, id, value) {
    if (!mode || e.sender !== win?.webContents) return;
    if (op === "volume" && mode === "mixer") return mixer.set(id, value);
    if (op === "closed") {
      if (exiting && id === generation) close();
      return;
    }
    if (op === "progress" && seam && Number.isFinite(id)) {
      const b = win.getBounds(),
        height = Math.round(b.height * Math.min(1, Math.max(id, 0)));
      blur?.mask(b, {
        x: 0,
        y: b.height - height,
        width: b.width,
        height,
        radius: prefs.radius,
        opaque: false,
      });
      return;
    }
    if (op === "close") return dismiss();
    if (
      op === "tab" &&
      ["start", "tray", "mixer"].includes(id) &&
      mode !== "search"
    ) {
      toggle(id === mode ? "start" : id);
      return;
    }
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
    if (op === "audioSettings") {
      close();
      void shell.openExternal("ms-settings:sound");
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
    if (op === "launch" && (mode === "start" || mode === "search") && apps[id])
      launch(apps[id]);
  }
  ipcMain.on("panel-action", action);
  return {
    refreshWidgets() {
      lastWidgets = "";
      syncWidgets();
    },
    toggle,
    launchApp(id) {
      const item = apps.find((a) => a.id === id);
      if (!item) return false;
      return launch(item);
    },
    library,
    preloadApps() {
      index();
      if (prefs.replaceStart && !win) prepare();
    },
    configure,
    widget,
    album(art) {
      playing = art;
      if (mode && prefs.palette === "album") send("album", art);
    },
    update,
    close,
    get active() {
      return !!mode && mode !== "search";
    },
    dispose() {
      close();
      indexer?.kill();
      win?.destroy();
      ipcMain.off("panel-action", action);
    },
  };
};
