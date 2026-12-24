// Keep passive Glasswave overlays available when Explorer shows the desktop.
const koffi = require("koffi");
const foreground = require("./foreground");

module.exports = function desktopGuard() {
  if (process.platform !== "win32") return () => {};
  const user = koffi.load("user32.dll");
  const visible = user.func("bool IsWindowVisible(uintptr_t)");
  const iconic = user.func("bool IsIconic(uintptr_t)");
  const show = user.func("bool ShowWindow(uintptr_t,int)");
  const position = user.func(
    "bool SetWindowPos(uintptr_t, intptr_t,int,int,int,int,uint32_t)",
  );
  const shown = new Set();
  function track(win) {
    // Settings and other normal application windows still minimize normally.
    if (win.isFocusable() || !win.isAlwaysOnTop()) return;
    win.on("show", () => shown.add(win));
    win.on("hide", () => shown.delete(win));
    win.once("closed", () => shown.delete(win));
  }
  const { app } = require("electron");
  app.on("browser-window-created", onCreated);
  function onCreated(_event, win) {
    // Constructors may finish configuring the window after creation.
    track(win);
  }
  let onDesktop = false;
  const timer = setInterval(() => {
    const desktop = !!foreground()?.desktop;
    const entered = desktop && !onDesktop;
    onDesktop = desktop;
    if (!desktop) return;
    for (const win of shown) {
      if (win.isDestroyed() || win.isFocusable() || !win.isAlwaysOnTop()) continue;
      const hwnd = win.getNativeWindowHandle().readBigUInt64LE();
      const hidden = !visible(hwnd) || iconic(hwnd);
      if (!hidden && !entered) continue;
      // SW_SHOWNOACTIVATE and HWND_TOPMOST preserve keyboard focus.
      if (hidden) show(hwnd, 4);
      position(hwnd, -1, 0, 0, 0, 0, 0x0013);
    }
  }, 200);
  timer.unref();
  return () => {
    clearInterval(timer);
    app.removeListener("browser-window-created", onCreated);
    shown.clear();
  };
};
