// Keep passive Glasswave overlays available when Explorer shows the desktop.
const koffi = require("koffi");
const foreground = require("./foreground");

function desktopGuard(deps = {}) {
  const platform = deps.platform || process.platform;
  if (platform !== "win32") return () => {};
  const electron = deps.electron || require("electron");
  const native = deps.native || (() => {
    const user = koffi.load("user32.dll");
    return {
      visible: user.func("bool IsWindowVisible(uintptr_t)"),
      iconic: user.func("bool IsIconic(uintptr_t)"),
      show: user.func("bool ShowWindow(uintptr_t,int)"),
      position: user.func("bool SetWindowPos(uintptr_t, intptr_t,int,int,int,int,uint32_t)"),
    };
  })();
  const { visible, iconic, show, position } = native;
  const getForeground = deps.foreground || foreground;
  const shown = new Set(),
    candidates = new Set(),
    passive = new Set(),
    removers = new Map(),
    states = new Map();
  function refresh(win) {
    if (win.isDestroyed()) return;
    const eligible = !win.isFocusable() && win.isAlwaysOnTop();
    if (eligible) candidates.add(win);
    else { candidates.delete(win); shown.delete(win); passive.delete(win); }
  }
  function track(win) {
    if (removers.has(win)) return;
    const state = { intentional: false, shellHidden: false };
    const onShow = () => {
      state.intentional = false;
      state.shellHidden = false;
      refresh(win);
      if (candidates.has(win)) { shown.add(win); passive.add(win); }
    };
    const onHide = () => {
      const hwnd = win.getNativeWindowHandle().readBigUInt64LE();
      state.shellHidden = iconic(hwnd);
      state.intentional = !state.shellHidden;
      shown.delete(win);
      if (state.shellHidden && candidates.has(win)) {
        passive.add(win);
        shown.add(win);
      } else passive.delete(win);
    };
    const onAlwaysOnTop = () => refresh(win);
    const onClosed = () => {
      shown.delete(win); candidates.delete(win); passive.delete(win);
      removers.get(win)?.();
      removers.delete(win); states.delete(win);
    };
    win.on("show", onShow);
    win.on("hide", onHide);
    win.on("always-on-top-changed", onAlwaysOnTop);
    win.once("closed", onClosed);
    removers.set(win, () => {
      win.removeListener("show", onShow);
      win.removeListener("hide", onHide);
      win.removeListener("always-on-top-changed", onAlwaysOnTop);
      win.removeListener("closed", onClosed);
    });
    states.set(win, state);
    refresh(win);
    if (win.isVisible() && candidates.has(win)) { shown.add(win); passive.add(win); }
  }
  const { app, powerMonitor, screen } = electron;
  const onCreated = (_event, win) => track(win);
  app.on("browser-window-created", onCreated);
  for (const win of app.getAllWindows()) track(win);
  let onDesktop = false;
  const schedule = deps.setInterval || setInterval;
  const cancel = deps.clearInterval || clearInterval;
  const timer = schedule(() => {
    for (const win of [...candidates]) if (!win.isDestroyed()) refresh(win);
    const front = getForeground();
    const desktop = !!front?.desktop;
    const entered = desktop && !onDesktop;
    onDesktop = desktop;
    if (!desktop) return;
    for (const win of shown) {
      if (win.isDestroyed() || win.isFocusable() || !win.isAlwaysOnTop()) continue;
      const hwnd = win.getNativeWindowHandle().readBigUInt64LE();
      const state = states.get(win);
      if (!state || state.intentional) continue;
      const shellHidden = passive.has(win) && visible(hwnd) && iconic(hwnd);
      // Only undo iconic state observed on a previously visible, passive
      // overlay; a normal Electron hide remains intentional until show().
      if (entered && shellHidden) {
        show(hwnd, 4);
        state.shellHidden = false;
        passive.delete(win);
      }
      if (entered && visible(hwnd) && !iconic(hwnd))
        position(hwnd, -1, 0, 0, 0, 0, 0x0013);
    }
  }, 400);
  timer.unref();
  const recover = () => {
    onDesktop = false;
    for (const win of [...candidates]) {
      refresh(win);
      if (win.isDestroyed()) continue;
      const state = states.get(win);
      if (win.isVisible() && state && !state.intentional) {
        shown.add(win);
        passive.add(win);
      } else shown.delete(win);
    }
  };
  powerMonitor.on("resume", recover);
  screen.on("display-metrics-changed", recover);
  screen.on("display-added", recover);
  screen.on("display-removed", recover);
  return () => {
    cancel(timer);
    app.removeListener("browser-window-created", onCreated);
    powerMonitor.removeListener("resume", recover);
    screen.removeListener("display-metrics-changed", recover);
    screen.removeListener("display-added", recover);
    screen.removeListener("display-removed", recover);
    for (const dispose of removers.values()) dispose();
    removers.clear(); states.clear(); shown.clear(); candidates.clear(); passive.clear();
  };
}
module.exports = desktopGuard;
module.exports.createGuard = desktopGuard;
