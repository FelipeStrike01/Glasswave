const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { createGuard } = require("../src/windows/desktop-guard");

function harness() {
  const app = new EventEmitter();
  const powerMonitor = new EventEmitter();
  const screen = new EventEmitter();
  const windows = [];
  const calls = [];
  let front = { desktop: false };
  let tick;
  let cleared = false;
  app.getAllWindows = () => windows;
  const guard = createGuard({
    platform: "win32",
    electron: { app, powerMonitor, screen },
    app,
    powerMonitor,
    screen,
    foreground: () => front,
    native: {
      visible: (hwnd) => windows.find((win) => win.hwnd === Number(hwnd))?.nativeVisible ?? false,
      iconic: (hwnd) => windows.find((win) => win.hwnd === Number(hwnd))?.iconic ?? false,
      show: (hwnd, cmd) => {
        calls.push(["show", Number(hwnd), cmd]);
        const win = windows.find((item) => item.hwnd === Number(hwnd));
        if (win) { win.iconic = false; win.visible = true; win.nativeVisible = true; }
        return true;
      },
      position: (...args) => { calls.push(["position", ...args]); return true; },
    },
    setInterval: (fn) => { tick = fn; return { unref() {} }; },
    clearInterval: () => { cleared = true; },
  });
  function createWindow({ focusable = false, top = true, visible = false } = {}) {
    const win = new EventEmitter();
    Object.assign(win, {
      hwnd: windows.length + 1, focusable, top, visible, nativeVisible: visible, iconic: false,
      isDestroyed: () => false,
      isFocusable: () => win.focusable,
      isAlwaysOnTop: () => win.top,
      isVisible: () => win.visible,
      isMinimized: () => win.iconic,
      getNativeWindowHandle: () => ({ readBigUInt64LE: () => BigInt(win.hwnd) }),
    });
    windows.push(win);
    app.emit("browser-window-created", {}, win);
    return win;
  }
  return {
    app, powerMonitor, screen, windows, calls, createWindow,
    tick: () => tick(),
    desktop: (value) => { front = { desktop: value }; },
    stop: guard,
    cleared: () => cleared,
  };
}

test("registra overlay configurado após criação e repara a ordem só ao entrar no desktop", () => {
  const h = harness();
  const preexisting = h.createWindow({ visible: true, top: true });
  const win = h.createWindow({ top: false });
  assert(h.windows.includes(preexisting));
  assert(h.windows.includes(win));
  assert.equal(typeof h.calls.length, "number");
  assert.equal(h.tick instanceof Function, true);
  win.top = true;
  win.emit("always-on-top-changed", {}, true);
  win.visible = true;
  win.nativeVisible = true;
  win.emit("show");
  h.tick();
  assert.equal(h.calls.length, 0);
  h.desktop(true);
  h.tick();
  assert.equal(h.calls.filter(([op]) => op === "position").length, 2);
  h.tick();
  assert.equal(h.calls.filter(([op]) => op === "position").length, 2);
  h.stop();
  assert.equal(h.cleared(), true);
});

test("não reexibe ocultação intencional e ignora janela focável", () => {
  const h = harness();
  const passive = h.createWindow({ visible: true });
  passive.emit("show");
  const normal = h.createWindow({ focusable: true, visible: true });
  normal.emit("show");
  h.tick();
  passive.visible = false;
  passive.nativeVisible = false;
  passive.emit("hide");
  h.desktop(true);
  h.tick();
  assert.equal(h.calls.some(([op]) => op === "show"), false);
  assert.equal(h.calls.some((call) => call[0] === "position" && Number(call[1]) === normal.hwnd), false);
  h.stop();
});

test("retomada e mudança de monitor preservam ocultação intencional", () => {
  const h = harness();
  const win = h.createWindow({ visible: true });
  win.emit("show");
  win.visible = false;
  win.nativeVisible = false;
  win.emit("hide");
  h.powerMonitor.emit("resume");
  h.screen.emit("display-added");
  h.desktop(true);
  h.tick();
  assert.equal(h.calls.some(([op]) => op === "show"), false);
  assert.equal(h.calls.some((call) => call[0] === "position"), false);
  h.stop();
});

test("restaura minimização passiva observada pelo Windows sem ativar janela", () => {
  const h = harness();
  const win = h.createWindow({ visible: true });
  win.emit("show");
  h.tick();
  win.iconic = true;
  win.nativeVisible = true;
  win.emit("hide");
  h.desktop(true);
  h.tick();
  assert(h.calls.some((call) => call[0] === "show" && Number(call[1]) === win.hwnd));
  assert.equal(h.calls.find((call) => call[0] === "show")[2], 4); // SW_SHOWNOACTIVATE.
  assert.equal(win.iconic, false);
  h.stop();
});

test("retomada e mudança de monitor reavaliam overlays ainda visíveis", () => {
  const h = harness();
  const win = h.createWindow({ visible: true });
  win.emit("show");
  h.desktop(true);
  h.tick();
  const first = h.calls.filter(([op]) => op === "position").length;
  h.powerMonitor.emit("resume");
  h.tick();
  assert(h.calls.filter(([op]) => op === "position").length > first);
  h.screen.emit("display-added");
  h.tick();
  assert(h.calls.filter(([op]) => op === "position").length > first + 1);
  h.stop();
});

test("remove listeners e timer ao encerrar a guarda", () => {
  const h = harness();
  h.createWindow();
  h.stop();
  assert.equal(h.app.listenerCount("browser-window-created"), 0);
  assert.equal(h.powerMonitor.listenerCount("resume"), 0);
  assert.equal(h.screen.listenerCount("display-added"), 0);
  assert.equal(h.cleared(), true);
});
