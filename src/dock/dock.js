const {
  BrowserWindow,
  app,
  ipcMain,
  Menu,
  screen,
  shell,
  globalShortcut,
} = require("electron");
const path = require("node:path"),
  fs = require("node:fs"),
  readline = require("node:readline"),
  { spawn } = require("node:child_process");
const ffi = require("koffi"),
  user = ffi.load("user32.dll");
const show = user.func("int ShowWindowAsync(uintptr_t,int)"),
  ctl = require("./window-control");
const {
  obstructed,
  createVisibility,
  reservedHeight,
} = require("./dock-visibility");
const { themedIcon } = require("../icons");
const moveDock = user.func(
  "int SetWindowPos(uintptr_t,uintptr_t,int,int,int,int,uint32_t)",
);
const readRect = user.func("int GetWindowRect(uintptr_t,_Out_ int32_t*)");
const find = user.func(
  "uintptr_t FindWindowExW(uintptr_t,uintptr_t,str16,str16)",
);
const post = user.func("int PostMessageW(uintptr_t,uint,uintptr_t,intptr_t)");
const isVisible = user.func("int IsWindowVisible(uintptr_t)");
const shortcut = "Control+Alt+Shift+D";
module.exports = function createDock(
  notify,
  getTrack = () => ({ connected: false }),
  control = () => {},
  prefs,
  widgets = () => {},
  settingsWindow = () => null,
  widgetsChanged = () => {},
) {
  const panels = require("./panels")({
    nativeTray: tray,
    widgets,
    widgetsChanged,
    attach: (value) => send("attached", value),
    settings: () => control("settings"),
    restore(id) {
      if (typeof id === "number") {
        const window = items
          .flatMap((row) => row.windows)
          .find((w) => w.id === id);
        if (window) select(window, false);
      } else {
        const row = items.find((item) => item.key === id);
        if (row?.windows.length) select(row.windows[0], false);
        else if (row?.link) shell.openPath(row.link);
      }
    },
  });
  function requestClose(a) {
    if (!ctl.valid(a)) return;
    if (a.pid === process.pid) {
      const s = settingsWindow();
      if (
        s &&
        !s.isDestroyed() &&
        Number(s.getNativeWindowHandle().readBigUInt64LE()) === a.id
      )
        s.close();
    } else ctl.close(a);
  }
  const preview = require("./preview")(select, requestClose);
  function peek(e, i, x) {
    if (e.sender !== win?.webContents) return;
    if (i === -1) return preview.exit();
    if (
      !bounds ||
      !layout ||
      !Number.isInteger(i) ||
      !Number.isFinite(x) ||
      popup ||
      menuOpen ||
      panels.active
    )
      return preview.hide();
    const row = items[i - 1];
    if (!row?.windows.length) return preview.hide();
    preview.open(row.windows, {
      x: bounds.x + x,
      y: bounds.y + layout.height - layout.bottom - layout.bar - 34,
    });
  }
  let popup = false;
  let blur,
    bounds,
    hit,
    layout,
    monitor,
    decide,
    overlap = false,
    shown = null,
    menuOpen = false;
  function updateReveal() {
    if (!layout || !bounds || !visible) return;
    const p = screen.getCursorScreenPoint();
    const target = decide({
      now: performance.now(),
      overlap: prefs.hide === "edge" || (prefs.hide === "smart" && overlap),
      pointer: p,
      monitor,
      bounds,
      layout,
      hit,
      menu: menuOpen || preview.visible || popup || panels.active,
    });
    if (shown !== target) {
      shown = target;
      send("reveal", shown);
    }
    const x = p.x - bounds.x,
      y = p.y - bounds.y;
    const apps = hit && x < hit.x + hit.width - layout.player - layout.pad;
    const popHit =
      popup &&
      x >= layout.popX - 5 &&
      x <= layout.popX + 297 &&
      y >= layout.popY &&
      y < layout.height - layout.bottom;
    const inside = !!(
      popHit ||
      (shown &&
        hit &&
        x >= hit.x &&
        x < hit.x + hit.width &&
        y >= hit.y - (hover && apps ? 34 : 0) &&
        y < hit.y + hit.height)
    );
    if (hover !== inside) {
      hover = inside;
      win.setIgnoreMouseEvents(!inside, { forward: true });
      if (!inside) send("rest");
      else {
        raiseDock();
        send("enter", { x, y });
      }
    }
  }
  function raiseDock() {
    if (!win || win.isDestroyed() || !win.isVisible()) return;
    if (blur?.plane && !blur.plane.isDestroyed() && blur.plane.isVisible()) blur.plane.moveTop();
    win.setAlwaysOnTop(true, "screen-saver");
    win.moveTop();
  }
  function send(key, data) {
    if (win && !win.isDestroyed() && !win.webContents.isLoading())
      win.webContents.send(key, data);
  }
  function surface(e, b) {
    if (e.sender !== win?.webContents || !bounds || !b) return;
    const { x, width, opaque, offset } = b;
    if (
      !Number.isFinite(offset) ||
      offset < 0 ||
      offset > layout.bottom + layout.bar + 20 ||
      !Number.isFinite(x) ||
      !Number.isFinite(width) ||
      x < 0 ||
      width <= 0 ||
      x + width > bounds.width + 1
    )
      return;
    hit = {
      x,
      width,
      y: layout.height - layout.bottom - layout.bar + offset,
      height: layout.bar,
      radius: layout.radius,
      opaque: !!opaque,
    };
    // Keep the native blur inside the primary screen, including during a slide.
    blur?.mask(bounds, {
      ...hit,
      height: Math.min(hit.height, Math.max(0, layout.height - hit.y)),
    });
  }
  function media(e, id) {
    if (
      e.sender === win?.webContents &&
      typeof id === "string" &&
      /^(?:prev|next|toggle|open|settings|popup|dismiss|seek:\d{1,4}|volume:-?\d{1,2})$/.test(
        id,
      )
    ) {
      if (id === "popup") {
        preview.hide();
        panels.close();
      }
      if (id === "popup" || id === "dismiss") popup = id === "popup";
      else control(id);
    }
  }
  const exe = path.join(
    app.isPackaged
      ? process.resourcesPath
      : path.join(__dirname, "../../native"),
    "Desktop.exe",
  );
  let win,
    scanner,
    guard,
    interval,
    waiting = false,
    enabled = false,
    visible = false,
    lastBeat = 0,
    items = [],
    lastFrame = "",
    pendingLaunch = null,
    lastScan = "",
    lastFullRender = 0,
    order = [],
    hover = false;
  const pinned = [],
    icons = new Map(),
    byWindow = new Map();
  const names = {
    robloxplayerbeta: "Roblox",
    explorer: "Explorador de Arquivos",
    chrome: "Google Chrome",
    steamwebhelper: "Steam",
    msedge: "Microsoft Edge",
    spotify: "Spotify",
    discord: "Discord",
    firefox: "Firefox",
    code: "Visual Studio Code",
  };
  const key = (file) => file.toLowerCase();
  const title = (file) => {
    const name = path.parse(file).name;
    return names[name.toLowerCase()] || name;
  };
  try {
    const root = path.join(
      app.getPath("appData"),
      "Microsoft",
      "Internet Explorer",
      "Quick Launch",
      "User Pinned",
      "TaskBar",
    );
    for (const file of fs.readdirSync(root)) {
      if (!file.toLowerCase().endsWith(".lnk")) continue;
      const link = path.join(root, file),
        target = /^File Explorer\.lnk$/i.test(file)
          ? path.join(process.env.SystemRoot, "explorer.exe")
          : shell.readShortcutLink(link).target;
      if (
        target &&
        fs.existsSync(target) &&
        !pinned.some((p) => p.key === key(target))
      )
        pinned.push({
          key: key(target),
          file: target,
          link,
          name: title(target),
        });
    }
  } catch {}
  function helper(arg) {
    const child = spawn(exe, [String(arg)], {
      windowsHide: true,
      stdio: ["pipe", "pipe", "ignore"],
    });
    child.stdin.on("error", () => {});
    child.on("error", () => {});
    return child;
  }
  function restore() {
    if (!guard) return;
    const previous = guard;
    guard = null;
    previous.stdin.end("restore\n");
  }
  function renew() {
    if (!guard) {
      const child = (guard = helper("guard"));
      child.stdout.resume();
      child.on("close", () => {
        if (guard === child) {
          guard = null;
          stop();
        }
      });
    }
    const reserve = reservedHeight(
      prefs,
      screen.getPrimaryDisplay().scaleFactor,
    );
    if (guard.stdin.writable) guard.stdin.write(`keep ${reserve}\n`);
  }
  let keys;
  function bindStart() {
    if (!enabled || !prefs.replaceStart || !guard) {
      keys?.stdin.end();
      keys = null;
      return;
    }
    if (keys) return;
    const proc = (keys = spawn(
      path.join(path.dirname(exe), "StartKey.exe"),
      [],
      { windowsHide: true, stdio: ["pipe", "pipe", "ignore"] },
    ));
    proc.stdin.on("error", () => {});
    proc.on("error", () => {});
    proc.once("close", () => {
      if (keys === proc) keys = null;
    });
    readline.createInterface({ input: proc.stdout }).on("line", (cmd) => {
      if (
        proc !== keys ||
        !enabled ||
        !layout ||
        !["start", "search"].includes(cmd)
      )
        return;
      if (popup) send("dismiss-player");
      preview.hide();
      panels.toggle(cmd);
    });
  }
  function stop() {
    preview.dispose();
    panels.close();
    popup = false;
    enabled = false;
    bindStart();
    visible = false;
    restore();
    clearInterval(interval);
    lastFrame = "";
    waiting = false;
    if (scanner) {
      scanner.stdin.end();
      scanner = null;
    }
    const previous = win;
    win = null;
    if (previous && !previous.isDestroyed()) previous.destroy();
    if (blur && !blur.plane.isDestroyed()) blur.plane.destroy();
    blur = null;
    hit = null;
    bounds = null;
    notify(false);
  }
  async function picture(row) {
    const themed = themedIcon(
      row.file,
      row.windows[0]?.title || row.name,
      prefs.iconTheme,
    );
    if (themed) return themed;
    const id = row.key;
    if (!icons.has(id))
      icons.set(
        id,
        (async () => {
          const native = row.windows
            .map((a) => byWindow.get(a.id))
            .find(Boolean);
          if (native) return native;
          try {
            if (row.file) {
              const pic = await app.getFileIcon(row.file, { size: "large" });
              if (!pic.isEmpty()) return pic.toDataURL();
            }
          } catch {}
          return native || null;
        })(),
      );
    return icons.get(id);
  }
  async function render(data, instance) {
    // The native scanner excludes our process to avoid listing overlay windows.
    // Add only the actual settings HWND, including when minimized.
    const settings = settingsWindow();
    if (
      settings &&
      !settings.isDestroyed() &&
      (settings.isVisible() || settings.isMinimized())
    ) {
      const b = settings.getBounds();
      const a = screen.dipToScreenPoint({ x: b.x, y: b.y });
      const z = screen.dipToScreenPoint({
        x: b.x + b.width,
        y: b.y + b.height,
      });
      data.apps.push({
        id: Number(settings.getNativeWindowHandle().readBigUInt64LE()),
        pid: process.pid,
        file: process.execPath,
        title: "Glasswave · Preferências",
        active: settings.isFocused(),
        min: settings.isMinimized(),
        max: settings.isMaximized(),
        frame: [a.x, a.y, z.x, z.y],
      });
    }
    // Refresh physical placement periodically even if the scanner reports the same windows.
    const display = screen.getPrimaryDisplay();
    const hash = data.apps.some((a) => a.icon)
      ? null
      : JSON.stringify([data.apps, display.bounds, display.scaleFactor]);
    if (
      hash &&
      lastFrame &&
      lastScan === hash &&
      Date.now() - lastFullRender < 1800
    ) {
      if (lastBeat && Date.now() - lastBeat >= 2900) {
        stop();
        return;
      }
      if (guard) renew();
      return;
    }
    lastScan = hash;
    lastFullRender = Date.now();
    const map = new Map(
      (prefs.pinned ? pinned : []).map((item) => [
        item.key,
        { ...item, windows: [] },
      ]),
    );
    const valid = new Set();
    for (const a of data.apps) {
      valid.add(a.id);
      if (a.icon) {
        byWindow.set(a.id, a.icon);
        icons.delete(key(a.file));
      }
      const frame = !a.file || /ApplicationFrameHost.exe$/i.test(a.file);
      const k = frame ? "app" + a.id : key(a.file);
      if (!map.has(k))
        map.set(k, {
          key: k,
          file: a.file,
          name:
            a.pid === process.pid
              ? "Preferências do Glasswave"
              : frame
                ? a.title
                : title(a.file),
          windows: [],
        });
      map.get(k).windows.push(a);
    }
    for (const k of byWindow.keys()) if (!valid.has(k)) byWindow.delete(k);
    for (const k of icons.keys()) if (!map.has(k)) icons.delete(k);
    order = [...new Set([...order.filter((k) => map.has(k)), ...map.keys()])];
    const next = order.map((k) => map.get(k));
    const rows = await Promise.all(
      next.map(async (row) => ({
        name: row.name,
        icon: await picture(row),
        running: !!row.windows.length,
        active: row.windows.some((a) => a.active),
        count: row.windows.length,
      })),
    );
    if (instance !== win || !enabled) return;
    items = next;
    if (pendingLaunch) {
      const opened = items.find((row) => row.key === pendingLaunch.key)
        ?.windows[0];
      if (Date.now() > pendingLaunch.until) pendingLaunch = null;
      else if (opened) {
        pendingLaunch = null;
        select(opened, false);
      }
    }

    rows.unshift({ name: "Iniciar", icon: "start.svg" });
    const { bounds: b, scaleFactor: scale } = display;
    const bar = prefs.height,
      bottom = prefs.gap,
      height = 284;
    const pad = 10,
      player = prefs.art ? bar - 5 : 0;
    const room = b.width - 200 - 2 * pad - 8;
    const step = Math.min(
      bar - 20 + prefs.spacing,
      (room - player) / Math.max(rows.length, 1),
    );
    const margin = Math.max(
      98,
      Math.ceil((476 - step * rows.length - player) / 2),
    );
    const base = Math.round(step * rows.length + player + pad * 2 + 8);
    const width = base + 2 * margin;
    const nextBounds = {
      x: Math.round(b.x + (b.width - width) / 2),
      y: b.y + b.height - height,
      width,
      height,
    };
    monitor = b;
    const physical = (x, y, right, bottom) => ({
      x: x * scale,
      y: y * scale,
      right: right * scale,
      bottom: bottom * scale,
    });
    overlap = obstructed(
      data.apps,
      physical(b.x, b.y, b.x + b.width, b.y + b.height),
      physical(
        nextBounds.x + margin,
        b.y + b.height - bottom - bar,
        nextBounds.x + width - margin,
        b.y + b.height - bottom,
      ),
    );
    const frame = JSON.stringify([
      rows.map(({ icon, ...row }, i) => [row, next[i - 1]?.key]),
      nextBounds,
      bar,
      prefs.iconTheme,
      prefs.radius,
      prefs.gap,
    ]);
    // Reanchor after Windows changes the work area during a resize.
    const hwnd = win.getNativeWindowHandle().readBigUInt64LE();
    const rect = new Int32Array(4);
    const dest = screen.dipToScreenRect(win, nextBounds);
    if (
      readRect(hwnd, rect) &&
      (rect[0] !== dest.x ||
        rect[1] !== dest.y ||
        rect[2] - rect[0] !== dest.width ||
        rect[3] - rect[1] !== dest.height)
    ) {
      moveDock(hwnd, 0, dest.x, dest.y, dest.width, dest.height, 0x414);
    }
    if (lastFrame !== frame || data.apps.some((a) => a.icon)) {
      lastFrame = frame;
      const moved =
        !bounds ||
        Object.keys(nextBounds).some((k) => nextBounds[k] !== bounds[k]);
      bounds = nextBounds;
      layout = {
        margin,
        pad,
        step,
        base,
        bar,
        bottom,
        height,
        player,
        radius: Math.min(prefs.radius, bar / 2),
        edge: prefs.edge,
        delay: prefs.delay,
        popY: height - bottom - bar - 160,
        popX: Math.max(4, width - margin - 292),
        width,
      };
      if (moved) {
        blur?.position(bounds);
        hit = null;
      }
      win.webContents.send("icons", rows, layout);
    }
    panels.update({ monitor, layout, bounds }, rows.slice(1), items, prefs);
    if (!visible) {
      // Start with both layers fully offscreen. The renderer publishes the
      // actual glass position each frame, even on mid-flight reversal.
      blur?.mask(bounds, {
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        radius: 0,
        opaque: true,
      });
      blur?.plane.showInactive();
      win.showInactive();
      visible = true;
    }
    updateReveal();
    if (lastBeat && Date.now() - lastBeat >= 2900) {
      stop();
      return;
    }
    if (guard) renew();
  }
  function select(a, minimize) {
    if (a.pid === process.pid) {
      const settings = settingsWindow();
      if (!settings || settings.isDestroyed()) return;
      if (minimize) settings.minimize();
      else control("settings");
      return;
    }
    if (!ctl.valid(a)) return;
    if (minimize) {
      show(a.id, 6);
      return;
    }
    ctl.focus(a);
  }
  function tray() {
    const shell = find(0, 0, "Shell_TrayWnd", null);
    const notify = shell && find(shell, 0, "TrayNotifyWnd", null);
    const button = notify && find(notify, 0, "Button", null);
    const old = guard;
    if (button) post(button, 0xf5, 0, 0);
    setTimeout(() => {
      if (
        old === guard &&
        guard?.stdin.writable &&
        !isVisible(find(0, 0, "NotifyIconOverflowWindow", null))
      )
        guard.stdin.write("tray\n");
    }, 250);
  }
  function menu(index) {
    const item = items[index];
    const entries = (item?.windows || []).map((a) => ({
      label: a.title.slice(0, 74).replaceAll("&", "&&"),
      click: () => select(a, false),
    }));
    if (item?.windows.length) {
      const windows = item.windows;
      if (windows.length === 1)
        entries.push({
          label: "Fechar janela",
          click: () => requestClose(windows[0]),
        });
      else
        entries.push({
          label: "Fechar janela",
          submenu: windows.map((w) => ({
            label: w.title.slice(0, 74).replaceAll("&", "&&"),
            click: () => requestClose(w),
          })),
        });
    }
    if (item?.link)
      entries.push({
        label: "Abrir de novo",
        click: () => shell.openPath(item.link),
      });
    if (entries.length) entries.push({ type: "separator" });
    entries.push({
      label: "Preferências do Glasswave",
      click: () => control("settings"),
    });
    entries.push({ label: "Ícones ocultos do Windows", click: tray });
    entries.push({ label: "Restaurar barra do Windows", click: stop });
    menuOpen = true;
    Menu.buildFromTemplate(entries).popup({
      window: win,
      callback: () => {
        menuOpen = false;
      },
    });
  }
  function clicked(e, i, right) {
    if (e.sender !== win?.webContents || !Number.isInteger(i)) return;
    preview.hide();
    pendingLaunch = null;
    if (right) {
      panels.close();
      menu(i - 1);
      return;
    }
    if (i === 0) {
      if (popup) send("dismiss-player");
      panels.toggle("start");
      return;
    }
    panels.close();
    i--;
    const row = items[i];
    if (!row) return;
    if (row.windows.length) {
      const target = row.windows.find((w) => ctl.active(w)) || row.windows[0];
      select(target, ctl.active(target));
      if (hover) {
        raiseDock();
        setTimeout(() => { if (hover) raiseDock(); }, 150);
      }
    }
    else if (row.link) {
      const pending = (pendingLaunch = {
        key: row.key,
        until: Date.now() + 15000,
      });
      shell.openPath(row.link).then((error) => {
        if (error && pendingLaunch === pending) pendingLaunch = null;
      });
    }
  }
  function start() {
    if (enabled) return;
    enabled = true;
    decide = createVisibility();
    shown = null;
    menuOpen = false;
    lastBeat = 0;
    hover = false;
    blur = require("../windows/backdrop")();
    const instance = (win = new BrowserWindow({
      parent: blur?.plane,
      show: false,
      frame: false,
      transparent: true,
      hasShadow: false,
      alwaysOnTop: true,
      skipTaskbar: true,
      resizable: false,
      focusable: false,
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        backgroundThrottling: false,
        preload: path.join(__dirname, "dock-preload.js"),
      },
    }));
    win.setIgnoreMouseEvents(true, { forward: true });
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (e) => e.preventDefault());
    win.webContents.on("render-process-gone", () => {
      if (instance === win) stop();
    });
    win.on("closed", () => {
      if (instance === win) {
        win = null;
        stop();
      }
    });
    win
      .loadFile(path.join(__dirname, "dock.html"))
      .then(() => {
        if (instance !== win) return;
        win.webContents.send("options", prefs);
        win.webContents.send("track", getTrack());
        const child = (scanner = helper(process.pid));
        child.on("close", () => {
          if (child === scanner) stop();
        });
        readline
          .createInterface({ input: child.stdout })
          .on("line", async (line) => {
            try {
              if (child === scanner) await render(JSON.parse(line), instance);
            } catch (err) {
              console.error(err);
              if (instance === win) stop();
            } finally {
              if (child === scanner) waiting = false;
            }
          });
        let next = 0;
        interval = setInterval(() => {
          const now = Date.now();
          if (!waiting && now >= next) {
            waiting = true;
            child.stdin.write("list\n");
            next = now + (hover || panels.active || popup ? 160 : 360);
          }
          updateReveal();
        }, 16);
      })
      .catch(() => {
        if (instance === win) stop();
      });
  }
  function beat(e) {
    if (e.sender === win?.webContents) {
      lastBeat = Date.now();
      if (layout && !guard) {
        renew();
        bindStart();
        panels.preloadApps();
        notify(true);
      }
    }
  }
  function toggle() {
    if (enabled) stop();
    else start();
  }
  ipcMain.on("dock-surface", surface);
  ipcMain.on("dock-media", media);
  ipcMain.on("dock-preview", peek);
  ipcMain.on("dock-action", clicked);
  ipcMain.on("dock-beat", beat);
  const registered = globalShortcut.register(shortcut, toggle);
  if (!registered) console.warn("Atalho do Dock em uso");
  panels.configure(prefs);
  panels.album(getTrack().art);
  if (!prefs.nativeBar) start();
  return {
    configure(v) {
      const old = prefs;
      if (
        v.height !== old.height ||
        v.gap !== old.gap ||
        v.iconTheme !== old.iconTheme
      )
        panels.close();
      prefs = v;
      panels.configure(v);
      bindStart();
      if (v.nativeBar !== old.nativeBar && !v.nativeBar !== enabled) toggle();
      if (!v.art) popup = false;
      send("options", prefs);
      lastFrame = "";
    },
    toggle,
    refreshWidgets: panels.refreshWidgets,
    launchApp: panels.launchApp,
    library: panels.library,
    openPanel(mode) {
      preview.hide();
      panels.toggle(mode);
    },
    widget: panels.widget,
    update(s) {
      if ("art" in s || !s.connected) panels.album(s.art);
      send("track", s);
    },
    command: (id) => send("media-command", id),
    get enabled() {
      return enabled;
    },
    registered,
    close() {
      stop();
      ipcMain.off("dock-preview", peek);
      preview.destroy();
      panels.dispose();
      if (registered) globalShortcut.unregister(shortcut);
      ipcMain.off("dock-surface", surface);
      ipcMain.off("dock-media", media);
      ipcMain.off("dock-action", clicked);
      ipcMain.off("dock-beat", beat);
    },
  };
};
