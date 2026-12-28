const { BrowserWindow, screen, ipcMain, Menu, nativeImage, shell } = require("electron");
const { pathToFileURL } = require("node:url");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const koffi = require("koffi");
const foreground = require("../windows/foreground");

const kinds = {
  Apps: [520, 118], Mond: [700, 130], Glass: [210, 114], Analog: [150, 150],
  Calendar: [240, 260], Music: [500, 138], System: [240, 116], Weather: [380, 112], Recycle: [280, 96],
};

const APP_ICON_FALLBACK = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="#34383a"/><path d="M18 18h28v28H18z" fill="none" stroke="white" stroke-width="4"/><path d="M25 32h14M32 25v14" stroke="white" stroke-width="4" stroke-linecap="round"/></svg>');
function safeAppIcon(icon) {
  if (typeof icon !== "string" || icon.length > 2_000_000) return APP_ICON_FALLBACK;
  if (/^data:image\/(?:png|jpeg|webp|gif|svg\+xml);base64,/i.test(icon)) return icon;
  if (/^\.\.\/icons\/(dark|white)\/[a-z0-9]+\.svg$/i.test(icon)) return pathToFileURL(path.join(__dirname, icon)).href;
  if (/^[a-zA-Z]:[\\/]/.test(icon)) return pathToFileURL(icon).href;
  if (/^file:\/\//i.test(icon)) return icon;
  return APP_ICON_FALLBACK;
}

function desktopLayer() {
  const u = koffi.load("user32.dll");
  const find = u.func("uintptr_t FindWindowW(str16, str16)");
  const child = u.func("uintptr_t FindWindowExW(uintptr_t, uintptr_t, str16, str16)");
  const send = u.func("intptr_t SendMessageTimeoutW(uintptr_t,uint32_t,uintptr_t,intptr_t,uint32_t,uint32_t,_Out_ uintptr_t *)");
  const parent = u.func("uintptr_t SetParent(uintptr_t,uintptr_t)");
  const kernel = koffi.load("kernel32.dll");
  const setError = kernel.func("void SetLastError(uint32_t)");
  const getError = kernel.func("uint32_t GetLastError(void)");
  const getStyle = u.func("int32_t GetWindowLongW(uintptr_t,int)");
  const setStyle = u.func("int32_t SetWindowLongW(uintptr_t,int,int32_t)");
  const rect = u.func("bool GetWindowRect(uintptr_t, _Out_ int32_t *)");
  const move = u.func("bool SetWindowPos(uintptr_t,intptr_t,int,int,int,int,uint32_t)");
  const valid = u.func("bool IsWindow(uintptr_t)");
  let worker = 0n;
  function locate() {
    if (worker && valid(worker)) return worker;
    const prog = find("Progman", null);
    if (!prog) return 0n;
    const result = Buffer.alloc(8);
    send(prog, 0x052c, 0, 0, 2, 1000, result);
    let current = 0n;
    for (let i = 0; i < 32; i++) {
      current = child(0, current, "WorkerW", null);
      if (!current) break;
      if (child(current, 0, "SHELLDLL_DefView", null)) {
        worker = child(0, current, "WorkerW", null);
        break;
      }
    }
    if (!worker && child(prog, 0, "SHELLDLL_DefView", null))
      worker = child(0, 0, "WorkerW", null);
    return worker || 0n;
  }
  function attach(win) {
    const host = locate();
    if (!host) return null;
    const bounds = Buffer.alloc(16);
    if (!rect(host, bounds)) return null;
    const h = win.getNativeWindowHandle().readBigUInt64LE();
    setError(0);
    const style = getStyle(h, -16);
    if (!style && getError()) return null;
    let styled = false, reparented = false, previousParent;
    try {
      setError(0);
      const previousStyle = setStyle(h, -16, (style & ~0x80000000) | 0x40000000);
      if (!previousStyle && getError()) return null;
      styled = true;
      setError(0);
      previousParent = parent(h, host);
      if (!previousParent && getError()) return null;
      reparented = true;
      const attached = { h, host, x: bounds.readInt32LE(0), y: bounds.readInt32LE(4) };
      styled = false;
      reparented = false;
      return attached;
    } finally {
      try {
        if (reparented) parent(h, previousParent);
      } finally {
        if (styled) setStyle(h, -16, style);
      }
    }
  }
  function place(layer, point, size) {
    const bounds = Buffer.alloc(16);
    if (!valid(layer.host) || !rect(layer.host, bounds)) return;
    const a = screen.dipToScreenPoint(point);
    const b = screen.dipToScreenPoint({ x: point.x + size[0], y: point.y + size[1] });
    move(layer.h, 0, a.x - bounds.readInt32LE(0), a.y - bounds.readInt32LE(4), b.x - a.x, b.y - a.y, 0x14);
  }
  return { attach, place, valid: (layer) => layer && valid(layer.h) && valid(layer.host) };
}

module.exports = function desktopWidgets({ dir, command, settings, resizeMond, library = () => [], launch = () => false }) {
  const filename = path.join(dir, "desktop-widgets.json");
  let positions = {};
  try { positions = JSON.parse(fs.readFileSync(filename, "utf8")); } catch {}
  const windows = new Map();
  const layer = desktopLayer();
  let config, track = {}, drag = null, metrics = {}, weather = null, request = 0, appRows = [];
  let wallpaper = "", palette = { ink: "white", accent: "#82d9c5" }, trackKey = "";
  let fonts = require("./fonts").read();
  const shell32 = koffi.load("shell32.dll");
  const recycleInfo = koffi.struct("GlasswaveRecycleInfo", { cbSize: "uint32_t", size: "int64_t", count: "int64_t" });
  const queryBin = shell32.func("int32_t SHQueryRecycleBinW(str16, _Inout_ GlasswaveRecycleInfo *)");
  const emptyBin = shell32.func("int32_t SHEmptyRecycleBinW(uintptr_t,str16,uint32_t)");
  let bin = { count: 0, size: 0 };
  function updateBin() {
    if (!config?.desktopRecycle) return;
    const info = { cbSize: koffi.sizeof(recycleInfo), size: 0, count: 0 };
    if (queryBin(null, info) === 0) bin = { count: Number(info.count), size: Number(info.size) };
    if (windows.has("Recycle")) send(windows.get("Recycle"));
  }
  function colors(wall) {
    if (!wall || wall === wallpaper) return;
    wallpaper = wall;
    try {
      const image = nativeImage.createFromDataURL(wall).resize({ width: 1, height: 1 });
      const b = image.toBitmap();
      if (b.length < 4) return;
      const [blue, green, red] = b;
      palette = { ink: red * .2126 + green * .7152 + blue * .0722 > 155 ? "dark" : "white",
        accent: `rgb(${red},${green},${blue})` };
    } catch {}
  }
  async function refreshWeather() {
    if (!config?.desktopWeather) return;
    const selected = config.desktopCity;
    const seq = ++request;
    try {
      const geo = await fetch("https://geocoding-api.open-meteo.com/v1/search?count=1&language=pt&name=" + encodeURIComponent(selected), { signal: AbortSignal.timeout(10000) });
      if (!geo.ok) throw Error("Geocoding");
      const place = (await geo.json()).results?.[0];
      if (!place) throw Error("Cidade não encontrada");
      const forecast = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,weather_code,wind_speed_10m,wind_direction_10m`, { signal: AbortSignal.timeout(10000) });
      if (!forecast.ok) throw Error("Previsão indisponível");
      const current = (await forecast.json()).current || {};
      const temp = current.temperature_2m;
      if (seq !== request || !config.desktopWeather) return;
      weather = { city: place.name, temp: Number.isFinite(temp) ? Math.round(temp) : null, code: current.weather_code, wind: current.wind_speed_10m, direction: current.wind_direction_10m };
    } catch {
      if (seq !== request) return;
      weather = { city: selected, temp: null };
    }
    if (windows.has("Weather")) send(windows.get("Weather"));
  }
  function save() {
    try { fs.writeFileSync(filename, JSON.stringify(positions)); } catch (e) { console.warn(e.message); }
  }
  function constrain(p, size, target) {
    const center = { x: Math.round(p.x + size[0] / 2), y: Math.round(p.y + size[1] / 2) };
    const area = screen.getDisplayNearestPoint(target || center).workArea;
    // Allow a widget to cross the seam while dragging; clamp by its centre so
    // the pointer does not jump to the edge of the neighbouring monitor.
    const halfWidth = size[0] / 2, halfHeight = size[1] / 2;
    return {
      x: Math.round(Math.max(area.x - halfWidth, Math.min(area.x + area.width - halfWidth, p.x))),
      y: Math.round(Math.max(area.y - halfHeight, Math.min(area.y + area.height - halfHeight, p.y))),
    };
  }
  function position(row, p, target) {
    row.point = constrain(p, row.size, target);
    if (row.layer) layer.place(row.layer, row.point, row.size);
    else row.win.setBounds({ ...row.point, width: row.size[0], height: row.size[1] });
  }
  function send(row) {
    if (!row.win.webContents.isLoading()) row.win.webContents.send("widget:data", {
      kind: row.kind, color: config.desktopColor === "auto" ? palette.ink : config.desktopColor,
      accent: palette.accent, locked: config.desktopLocked,
      locale: config.desktopLocale, font: config.desktopFont, scale: scale(row.kind),
      mond24: config.desktopMond24,
      ...(["Mond", "Music", "Weather", "Recycle"].includes(row.kind) ? { fonts } : {}),
      ...(row.kind === "Music" ? { track } : {}),
      ...(row.kind === "System" ? { metrics } : {}),
      ...(row.kind === "Weather" ? { weather } : {}),
      ...(row.kind === "Recycle" ? { bin } : {}),
      ...(row.kind === "Apps" ? { apps: appRows, fallbackIcon: APP_ICON_FALLBACK } : {}),
    });
  }
  function scale(kind) { return config.desktopScale / 100 * (kind === "Mond" ? config.desktopMondScale / 100 : 1); }
  function create(kind, index) {
    const size = kind === "Apps" ? [Math.round(520 * scale("Apps")), Math.round(118 * scale("Apps"))] : kinds[kind].map((n) => Math.round(n * scale(kind)));
    const area = screen.getPrimaryDisplay().workArea;
    const p = positions[kind];
    const point = constrain(p && Number.isFinite(p.x) && Number.isFinite(p.y) ? p : {
      x: area.x + 40 + Math.floor(index / 4) * 340, y: area.y + 90 + (index % 4) * 170,
    }, size);
    const win = new BrowserWindow({ ...point, width: size[0], height: size[1],
      frame: false, transparent: true, show: false, focusable: false,
      skipTaskbar: true, resizable: false, hasShadow: false,
      webPreferences: { preload: path.join(__dirname, "preload.js"), sandbox: true, contextIsolation: true },
    });
    const row = { win, kind, size, point, layer: null };
    windows.set(kind, row);
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (e) => e.preventDefault());
    win.webContents.on("did-finish-load", () => send(row));
    win.once("ready-to-show", () => {
      try { row.layer = layer.attach(win); } catch (e) { console.warn(e.message); }
      if (row.layer) { position(row, point); win.showInactive(); }
      else if (foreground()?.desktop) { win.setAlwaysOnTop(true, "floating"); win.showInactive(); }
      send(row);
    });
    win.loadFile(path.join(__dirname, "widget.html"));
  }
  let appsRequest = 0;
  async function refreshApps() {
    const current = ++appsRequest;
    try {
      const listed = await library();
      if (current !== appsRequest) return;
      const byId = new Map((Array.isArray(listed) ? listed : []).filter((item) => item && typeof item.id === "string").map((item) => [item.id, item]));
      appRows = (config?.widgets || []).map((w) => {
        const item = byId.get(w.id);
        return item && { id: item.id, name: String(w.label || item.name || item.id).slice(0, 80), icon: safeAppIcon(item.icon) };
      }).filter(Boolean).slice(0, 6);
      if (windows.has("Apps")) send(windows.get("Apps"));
    } catch { if (current === appsRequest) { appRows = []; if (windows.has("Apps")) send(windows.get("Apps")); } }
  }
  function configure(next) {
    const refresh = next.desktopWeather && (!config?.desktopWeather || config.desktopCity !== next.desktopCity);
    const appsChanged = JSON.stringify(config?.widgets || []) !== JSON.stringify(next.widgets || []);
    const appsEnabled = next.desktopApps && !config?.desktopApps;
    if (!next.desktopWeather) { request++; weather = null; }
    if (!next.desktopApps) { appsRequest++; appRows = []; }
    if (config && (config.desktopScale !== next.desktopScale || config.desktopMondScale !== next.desktopMondScale)) {
      for (const row of windows.values()) { positions[row.kind] = row.point; row.win.destroy(); }
      windows.clear(); drag = null;
    }
    config = next;
    if (refresh) void refreshWeather();
    if (next.desktopApps && (appsChanged || appsEnabled)) void refreshApps();
    Object.keys(kinds).forEach((kind, index) => {
      if (config["desktop" + kind] || (kind === "Apps" && config.desktopApps)) {
        if (!windows.has(kind)) create(kind, index);
        else send(windows.get(kind));
      } else if (windows.has(kind)) {
        windows.get(kind).win.destroy(); windows.delete(kind);
      }
    });
  }
  function event(e, action, value) {
    const row = [...windows.values()].find((r) => r.win.webContents === e.sender);
    if (!row) return;
    if (action === "menu") {
      const items = [
        { label: "Preferências de widgets", click: settings },
        { label: "Bloquear posições", type: "checkbox", checked: config.desktopLocked,
          click: () => command("widget-lock") },
      ];
      if (row.kind === "Recycle") items.unshift(
        { label: "Abrir Lixeira", click: () => void shell.openExternal("shell:RecycleBinFolder") },
        { label: "Esvaziar Lixeira", click: () => { emptyBin(0, null, 0); updateBin(); } },
      );
      Menu.buildFromTemplate(items).popup();
    } else if (action === "control" && row.kind === "Music" && ["prev", "toggle", "next"].includes(value)) command(value);
    else if (action === "open-bin" && row.kind === "Recycle") void shell.openExternal("shell:RecycleBinFolder");
    else if (action === "launch-app" && row.kind === "Apps" && typeof value === "string" && value.length <= 320 && (config.widgets || []).some((w) => w.id === value)) {
      if (appRows.some((app) => app.id === value)) void Promise.resolve(launch(value)).catch(() => {});
    }
    else if (action === "scale" && row.kind === "Mond" && !config.desktopLocked && [-1, 1].includes(value)) resizeMond(value);
    else if (action === "drag" && !config.desktopLocked) {
      const cursor = screen.getCursorScreenPoint();
      if (value === "start") drag = { row, cursor, point: row.point };
      if (drag?.row !== row) return;
      if (value === "move" || value === "end") position(row, {
        x: drag.point.x + cursor.x - drag.cursor.x, y: drag.point.y + cursor.y - drag.cursor.y,
      });
      if (value === "end") { positions[row.kind] = row.point; save(); drag = null; }
    }
  }
  ipcMain.on("widget:event", event);
  const timer = setInterval(() => {
    for (const row of windows.values()) {
      if (row.layer && !layer.valid(row.layer)) { positions[row.kind] = row.point; if (drag?.row === row) drag = null; row.win.destroy(); windows.delete(row.kind); create(row.kind, Object.keys(kinds).indexOf(row.kind)); }
      else if (!row.layer && !row.win.webContents.isLoading()) {
        if (foreground()?.desktop) { if (!row.win.isVisible()) { row.win.setAlwaysOnTop(true, "floating"); row.win.showInactive(); } }
        else if (row.win.isVisible()) row.win.hide();
      }
    }
  }, 500);
  const weatherTimer = setInterval(() => void refreshWeather(), 15 * 60 * 1000);
  function updateMetrics() {
    if (!config?.desktopSystem) return;
    metrics = { memory: Math.round(100 * (1 - os.freemem() / os.totalmem())), hours: Math.floor(os.uptime() / 3600) };
    if (windows.has("System")) send(windows.get("System"));
  }
  const metricsTimer = setInterval(updateMetrics, 30000);
  const binTimer = setInterval(updateBin, 15000);
  const display = () => { for (const row of windows.values()) position(row, row.point); };
  screen.on("display-metrics-changed", display);
  screen.on("display-added", display);
  screen.on("display-removed", display);
  return {
    configure(next, wall) { fonts = require("./fonts").read(); colors(wall); configure(next); updateMetrics(); updateBin(); },
    refreshApps() { if (config?.desktopApps) void refreshApps(); },
    update(value) {
      const next = { title: value?.title || "", artist: value?.artist || "", playing: !!value?.playing, art: value?.art || "", position: value?.position || 0, duration: value?.duration || 0 };
      const key = JSON.stringify(next);
      if (key === trackKey) return;
      trackKey = key; track = next;
      for (const row of windows.values()) if (row.kind === "Music") send(row);
    },
    close() { clearInterval(timer); clearInterval(weatherTimer); clearInterval(metricsTimer); clearInterval(binTimer); request++; appsRequest++; screen.removeListener("display-metrics-changed", display); screen.removeListener("display-added", display); screen.removeListener("display-removed", display); ipcMain.removeListener("widget:event", event); for (const row of windows.values()) row.win.destroy(); windows.clear(); },
  };
};
