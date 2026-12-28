const { app, BrowserWindow, screen, ipcMain, Menu } = require("electron");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const readline = require("node:readline");
const foreground = require("./windows/foreground");
const overCard = require("./player/hover");
const createBackdrop = require("./windows/backdrop");
let assistant, notices, external, statsTimer, desktop;
const announce = (title, body) => assistant?.notice(title, body);
let settings,
  system,
  dock,
  details = false,
  pinned = false;
let pill,
  blur,
  bridge,
  retry,
  hoverTimer,
  quitting = false;
let latest = { connected: false },
  expanded = false,
  minimized = true,
  dragging = false;
let card = { x: 80, y: 10, width: 260, height: 56, radius: 17, opaque: false };
let locked = false,
  ignore = true,
  outsideSince = 0,
  lastExternal = null,
  inApp = false,
  revealUntil = 0;
function minimize(value) {
  if (minimized === value) return;
  minimized = value;
  emit("minimized", value);
}
function emit(name, value) {
  if (pill && !pill.isDestroyed() && !pill.webContents.isLoading())
    pill.webContents.send(name, value);
}
let fastUntil = 0;
function connect() {
  const shouldSend = require("./player/state-filter")();
  if (quitting) return;
  const script = fs.readFileSync(
    path.join(__dirname, "windows/media.ps1"),
    "utf8",
  );
  const encoded = Buffer.from(script, "utf16le").toString("base64");
  const powershell = path.join(
    process.env.SystemRoot || "C:\\Windows",
    "System32",
    "WindowsPowerShell",
    "v1.0",
    "powershell.exe",
  );
  bridge = spawn(
    powershell,
    ["-NoLogo", "-NoProfile", "-NonInteractive", "-EncodedCommand", encoded],
    { windowsHide: true, stdio: ["pipe", "pipe", "pipe"] },
  );
  bridge.stdin.setDefaultEncoding("utf8");
  bridge.stdin.on("error", () => {});
  if (settings.config.source !== "auto")
    bridge.stdin.write("source:" + settings.config.source + "\n");
  const lines = readline.createInterface({ input: bridge.stdout });
  lines.on("line", (line) => {
    try {
      const next = JSON.parse(line.replace(/^\uFEFF/, ""));
      const update = next.connected && !Object.hasOwn(next, "art");
      const notify =
        JSON.stringify(latest.sources) !== JSON.stringify(next.sources) ||
        latest.app !== next.app;
      latest = update ? { ...next, art: latest.art || "" } : next;
      desktop?.update(latest);
      settings.media(next);
      const now = performance.now();
      if (!shouldSend(next, now, now < fastUntil)) return;
      emit("state", next);
      dock?.update(next);
      if (notify) settings.ping();
    } catch {}
  });
  bridge.stderr.on("data", (data) => console.error(data.toString()));
  bridge.on("error", (err) => console.warn(err.message));
  bridge.on("close", () => {
    latest = { connected: false };
    desktop?.update(latest);
    settings?.media(latest);
    emit("state", latest);
    dock?.update(latest);
    settings?.ping();
    if (!quitting) retry = setTimeout(connect, 4000);
  });
}

function setOpen(value) {
  if (value === expanded) return;
  expanded = value;
  if (!value) details = false;
  emit("expanded", value);
}
function toLine(lockUntilExit = true) {
  pinned = false;
  emit("pinned", false);
  locked = lockUntilExit;
  revealUntil = 0;
  dragging = false;
  outsideSince = 0;
  minimize(true);
  setOpen(false);
}
function place() {
  const area = screen.getPrimaryDisplay().workArea;
  const scale = Math.min(1, area.width / 420, area.height / 592);
  const x = Math.max(area.x, Math.round(area.x + (area.width - 420 * scale) / 2));
  const bounds = {
    x,
    y: area.y,
    width: Math.min(Math.round(770 * scale), area.x + area.width - x),
    height: Math.min(area.height, Math.round(592 * scale)),
  };
  pill.setBounds(bounds);
  blur?.position(bounds);
  blur?.mask(bounds, card);
}
function observe() {
  let lastFocusCheck = 0;
  function tick() {
    if (!pill || pill.isDestroyed()) return;
    const now = performance.now();
    if (now - lastFocusCheck > 115) {
      lastFocusCheck = now;
      const front = foreground();
      if (front && front.processId !== process.pid) {
        inApp = !front.desktop;
        if (!pinned && lastExternal !== null && front.id !== lastExternal)
          toLine(false);
        external = front;
        lastExternal = front.id;
      }
    }
    const pos = screen.getCursorScreenPoint(),
      bounds = pill.getBounds();
    const scale = Math.min(1, bounds.width / 420, bounds.height / 592);
    const point = { x: (pos.x - bounds.x) / scale, y: (pos.y - bounds.y) / scale };
    const logicalCard = {
      ...card,
      x: card.x / scale,
      y: card.y / scale,
      width: card.width / scale,
      height: card.height / scale,
      radius: card.radius / scale,
    };
    const floating = settings.config.islandMode === "pill";
    const { inside, intercept } = overCard(
      point,
      logicalCard,
      minimized,
      expanded,
      details && bounds.width >= 745,
      floating,
    );
    if (floating && !expanded) {
      // Hot edge is hover-only. Keep the route down to the shortcuts open.
      if (inside && !locked)
        revealUntil = now + Math.max(180, settings.config.linger);
      minimize(settings.config.pillAutoHide && inApp && now >= revealUntil);
    } else if (!floating) minimize(true);
    if (!inside) locked = false;
    const pass = !dragging && (!intercept || locked);
    if (pass !== ignore) {
      ignore = pass;
      pill.setIgnoreMouseEvents(pass, { forward: true });
    }
    if (
      (inside &&
        !locked &&
        (expanded || (!floating && settings.config.hoverMusic))) ||
      dragging ||
      pinned
    ) {
      outsideSince = 0;
      setOpen(true);
    } else if (expanded) {
      outsideSince ||= now;
      if (now - outsideSince >= settings.config.linger) setOpen(false);
    }
    hoverTimer = setTimeout(
      tick,
      expanded || dragging || inside || (point.y < 130 && point.y >= -2)
        ? 8
        : 40,
    );
  }
  tick();
}
function applySettings(config, old) {
  if (!settings) return;
  if (config.provider !== old.provider) assistant?.clear();
  if (config.source !== old.source && bridge?.stdin.writable)
    bridge.stdin.write("source:" + config.source + "\n");
  dock?.configure(settings.payload);
  emit("options", settings.payload);
  system?.configure(config);
  notices?.configure(config);
  desktop?.configure(config, settings.payload.wall);
}
function command(cmd) {
  if (cmd === "open" || cmd === "settings") {
    settings.show();
    return;
  }
  if (cmd === "close-card") {
    toLine();
    return;
  }
  if (cmd === "next" || cmd === "prev" || cmd === "toggle") dock?.command(cmd);
  if (
    /^(toggle|pause|next|prev|seek:(?:[0-9]{1,3}|1000))$/.test(cmd) &&
    bridge?.stdin.writable
  ) {
    fastUntil = performance.now() + 1800;
    bridge.stdin.write(cmd + "\n");
  }
}
function start() {
  settings = require("./settings/settings")({
    track: () => latest,
    noticeStatus: () => notices?.status || "off",
    retryNotices: () => notices?.retry(settings.config),
    library: () => dock?.library() || [],
    spotlight: () => dock?.openPanel("search"),
    today: () => {
      locked = false;
      setOpen(true);
      emit("controls", 2);
      pinned = true;
      emit("pinned", true);
    },
    announce,
    assist: (kind) => assistant?.open(kind),
    change: applySettings,
    command,
  });
  desktop = require("./desktop/widgets")({
    dir: app.getPath("userData"),
    settings: () => settings.editDesktop(),
    resizeMond: (direction) => settings.resizeMond(direction),
    library: () => dock?.library() || [],
    launch: (id) => dock?.widget(id),
    command: (cmd) => {
      if (cmd === "widget-lock") settings.lockDesktop();
      else command(cmd);
    },
  });
  desktop.configure(settings.config, settings.payload.wall);
  desktop.update(latest);
  if (
    (settings.config.panel && !process.argv.includes("--background")) ||
    process.argv.includes("--settings")
  )
    settings.show();
  assistant = require("./assistant/assistant")({
    config: () => settings.config,
    library: () => dock?.library(true) || [],
    launch: (id) => dock?.launchApp(id),
    getTarget: () => {
      const f = foreground();
      return f && f.processId !== process.pid ? f : external;
    },
    collapse: toLine,
    settings: settings.editAssistant,
  });
  notices = require("./windows/notices")(announce, settings.ping, () =>
    assistant.clear(),
  );
  notices.configure(settings.config);
  const first = foreground();
  external = first;
  if (first && first.processId !== process.pid) {
    lastExternal = first.id;
    inApp = !first.desktop;
  }
  blur = createBackdrop();
  pill = new BrowserWindow({
    width: 420,
    height: 592,
    frame: false,
    transparent: true,
    show: false,
    parent: blur?.plane,
    backgroundColor: "#00000000",
    hasShadow: false,
    alwaysOnTop: true,
    resizable: false,
    skipTaskbar: true,
    focusable: false,
    webPreferences: {
      preload: path.join(__dirname, "player/preload.js"),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  pill.setIgnoreMouseEvents(true, { forward: true });
  pill.setAlwaysOnTop(true, "floating");
  place();
  screen.on("display-metrics-changed", place);
  pill.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  pill.webContents.on("will-navigate", (e) => e.preventDefault());
  pill.webContents.on("context-menu", () =>
    Menu.buildFromTemplate([
      { label: "Preferências do Glasswave", click: settings.show },
      {
        label: "Fixar Central de Controle",
        click: () => {
          locked = false;
          pinned = true;
          emit("pinned", true);
          setOpen(true);
          emit("controls", true);
        },
      },
      {
        label: dock?.enabled ? "Restaurar barra do Windows" : "Mostrar Dock",
        click: () => dock?.toggle(),
      },
      { label: "Recolher", click: toLine },
      { label: "Reconectar", click: () => bridge?.kill() },
      { type: "separator" },
      { label: "Sair do Glasswave", click: () => app.quit() },
    ]).popup({ window: pill }),
  );
  pill.webContents.on("did-finish-load", () => {
    pill.webContents.send("options", settings.payload);
    pill.webContents.send("state", latest);
    pill.webContents.send("minimized", minimized);
    pill.webContents.send("expanded", expanded);
  });
  pill.once("ready-to-show", () => {
    blur?.plane.showInactive();
    place();
    pill.showInactive();
    observe();
  });
  pill.on("closed", () => {
    if (!quitting) app.quit();
  });
  pill.loadFile(path.join(__dirname, "player/pill.html"));
  system = require("./windows/system")(
    (state) => emit("levels", state),
    settings.config,
    (v) => settings.output(v),
    announce,
  );
  if (process.env.GLASSWAVE_DOCK !== "0")
    dock = require("./dock/dock")(
      (v) => {
        system.setDock(v);
        if (!quitting) settings.setDock(v);
      },
      () => latest,
      (id) => {
        if (id === "settings") settings.show();
        else if (id.startsWith("volume:"))
          system.adjust(Number(id.split(":")[1]));
        else if (id === "open") {
          locked = false;
          setOpen(true);
          pinned = true;
          emit("pinned", true);
          emit("controls", false);
        } else command(id);
      },
      settings.payload,
      (rows) => emit("widgets", rows),
      () => settings.window,
      () => desktop?.refreshApps(),
    );
  desktop?.refreshApps();
  pill.webContents.on("did-finish-load", () => dock?.refreshWidgets());
  connect();
}
ipcMain.on("system", (e, cmd, value) => {
  if (e.sender !== pill?.webContents || typeof cmd !== "string") return;
  if (cmd === "assistant" || cmd === "voice") {
    assistant.open(cmd === "voice" ? "voice" : "text");
    return;
  }
  if (cmd === "start") {
    toLine();
    dock?.openPanel("start");
    return;
  }
  if (cmd === "music" || cmd === "today") {
    locked = false;
    setOpen(true);
    emit("controls", cmd === "today" ? 2 : 0);
    return;
  }
  if (cmd === "watch") {
    clearInterval(statsTimer);
    if (value) {
      const os = require("node:os");
      const update = () =>
        emit("stats", {
          ram: Math.round(100 * (1 - os.freemem() / os.totalmem())),
          minutes: Math.floor(os.uptime() / 60),
        });
      update();
      statsTimer = setInterval(update, 4000);
    }
  }
  if (cmd === "editWidgets") {
    toLine();
    settings.editWidgets();
    return;
  }
  if (cmd === "spotlight" || cmd === "mixer") {
    toLine();
    dock?.openPanel(cmd === "mixer" ? "mixer" : "search");
    return;
  }
  if (cmd === "widget" && typeof value === "string") {
    toLine();
    dock?.widget(value);
    return;
  }
  if (cmd === "controls") {
    locked = false;
    setOpen(true);
    emit("controls", true);
    return;
  }
  if (cmd === "settings" || cmd === "preferences") {
    settings.show();
    return;
  }
  if (cmd === "details") {
    details = value === true && expanded;
    return;
  }
  if (cmd === "dock") {
    dock?.toggle();
    return;
  }
  if (cmd === "pin") {
    pinned = !pinned;
    emit("pinned", pinned);
    return;
  }
  system?.action(cmd, value);
});
ipcMain.on("card-bounds", (e, b) => {
  if (e.sender !== pill?.webContents || !b) return;
  const { x, y, width, height, radius, opaque } = b;
  if (
    ![x, y, width, height, radius].every(Number.isFinite) ||
    x < 0 ||
    y < 0 ||
    width < 1 ||
    height < 1 ||
    radius < 0 ||
    radius > 60 ||
    x + width > 421 ||
    y + height > 593
  )
    return;
  card = { x, y, width, height, radius, opaque: !!opaque };
  blur?.mask(pill.getBounds(), card);
});
ipcMain.on("drag", (e, value) => {
  if (e.sender === pill?.webContents) dragging = value === true && expanded;
});
ipcMain.on("command", (e, cmd) => {
  if (e.sender !== pill?.webContents || typeof cmd !== "string") return;
  command(cmd);
});
if (!app.requestSingleInstanceLock()) app.quit();
else {
  let stopDesktopGuard;
  app.whenReady().then(() => {
    stopDesktopGuard = require("./windows/desktop-guard")();
    start();
  });
  app.on("second-instance", () => settings?.show());
  app.on("before-quit", () => {
    quitting = true;
    stopDesktopGuard?.();
    clearTimeout(retry);
    clearTimeout(hoverTimer);
    clearInterval(statsTimer);
    notices?.close();
    desktop?.close();
    assistant?.dispose();
    settings?.close();
    dock?.close();
    system?.close();
    bridge?.kill();
    screen.removeListener("display-metrics-changed", place);
  });
  app.on("window-all-closed", () => app.quit());
}
