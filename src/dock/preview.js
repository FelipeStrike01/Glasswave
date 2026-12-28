const { BrowserWindow, screen, ipcMain } = require("electron");
const path = require("node:path"),
  ffi = require("koffi"),
  ctl = require("./window-control");
const dwm = ffi.load("dwmapi.dll");
const register = dwm.func(
  "int DwmRegisterThumbnail(uintptr_t,uintptr_t,_Out_ uintptr_t*)",
);
const release = dwm.func("int DwmUnregisterThumbnail(uintptr_t)");
const size = dwm.func(
  "int DwmQueryThumbnailSourceSize(uintptr_t,_Out_ int32_t*)",
);
const update = dwm.func("int DwmUpdateThumbnailProperties(uintptr_t,void*)");
module.exports = function previews(select, requestClose) {
  let win,
    ready = false,
    thumb,
    target,
    group = [],
    timer,
    leave,
    idle,
    anchor;
  function clear() {
    if (thumb) release(thumb);
    thumb = null;
  }
  function hide() {
    clearTimeout(timer);
    clearTimeout(leave);
    clearTimeout(idle);
    target = null;
    group = [];
    clear();
    if (win) {
      win.hide();
      idle = setTimeout(dispose, 20000);
    }
  }
  function dispose() {
    hide();
    clearTimeout(idle);
    const old = win;
    win = null;
    ready = false;
    old?.destroy();
  }
  function draw() {
    if (!ready || !target) return;
    if (!ctl.valid(target)) return hide();
    clear();
    const display = screen.getDisplayNearestPoint({
        x: Math.round(anchor.x),
        y: Math.round(anchor.y),
      }),
      b = display.workArea;
    const width = 246,
      height = 174;
    win.setBounds({
      width,
      height,
      x: Math.round(
        Math.max(
          b.x + 6,
          Math.min(anchor.x - width / 2, b.x + b.width - width - 6),
        ),
      ),
      y: Math.round(Math.max(b.y, Math.min(anchor.y - height - 5, b.y + b.height - height))),
    });
    const handle = win.getNativeWindowHandle().readBigUInt64LE(),
      out = [0],
      dims = new Int32Array(2);
    let live = false;
    if (register(handle, target.id, out) === 0) {
      thumb = out[0];
      if (size(thumb, dims) === 0 && dims[0] > 0 && dims[1] > 0) {
        const scale = display.scaleFactor,
          ratio = Math.min(226 / dims[0], 124 / dims[1]);
        const w = (dims[0] * ratio) / 2,
          h = (dims[1] * ratio) / 2;
        const props = Buffer.alloc(45);
        props.writeUInt32LE(13);
        [123 - w, 102 - h, 123 + w, 102 + h].forEach((n, i) =>
          props.writeInt32LE(Math.round(n * scale), 4 + i * 4),
        );
        props[36] = 255;
        props.writeInt32LE(1, 37);
        live = update(thumb, props) === 0;
      }
    }
    if (!live) clear();
    win.webContents.send("preview-data", {
      title: target.title,
      id: target.id,
      live,
      index: group.indexOf(target),
      total: group.length,
    });
    // Keep the hover preview above other topmost windows without taking focus.
    win.setAlwaysOnTop(true, "pop-up-menu");
    win.showInactive();
    win.moveTop();
  }
  function open(windows, pos) {
    clearTimeout(timer);
    clearTimeout(leave);
    clearTimeout(idle);
    if (!windows.length) return hide();
    const present = !!target;
    if (present && group[0]?.id === windows[0].id) {
      const selected = windows.find((w) => w.id === target.id) || windows[0];
      const changed = group.length !== windows.length ||
        group.some((w, i) => w.id !== windows[i]?.id) ||
        selected.title !== target.title || anchor.x !== pos.x || anchor.y !== pos.y;
      group = windows;
      target = selected;
      anchor = pos;
      if (changed) draw();
      return;
    }
    timer = setTimeout(
      () => {
        group = windows;
        target = group[0];
        anchor = pos;
        if (!win) {
          const view = (win = new BrowserWindow({
            width: 246,
            height: 174,
            frame: false,
            focusable: false,
            show: false,
            alwaysOnTop: true,
            skipTaskbar: true,
            resizable: false,
            backgroundColor: "#171a1c",
            webPreferences: {
              sandbox: true,
              contextIsolation: true,
              preload: path.join(__dirname, "preview-preload.js"),
            },
          }));
          view.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
          view.webContents.on("will-navigate", (e) => e.preventDefault());
          view.on("closed", () => {
            if (win === view) {
              win = null;
              ready = false;
              hide();
            }
          });
          view
            .loadFile(path.join(__dirname, "preview.html"))
            .then(() => {
              if (view === win) {
                ready = true;
                draw();
              }
            })
            .catch(() => {
              if (view === win) dispose();
            });
        } else draw();
      },
      present ? 70 : 340,
    );
  }
  function exit() {
    clearTimeout(timer);
    clearTimeout(leave);
    if (target) leave = setTimeout(hide, 290);
  }
  function action(e, op, id) {
    if (!target || e.sender !== win?.webContents) return;
    if (op === "enter") {
      clearTimeout(leave);
      return;
    }
    if (op === "exit") return exit();
    if (id !== target.id) return;
    if (op === "next" || op === "prev") {
      target =
        group[
          (group.indexOf(target) + (op === "next" ? 1 : -1) + group.length) %
            group.length
        ];
      draw();
      return;
    }
    if (op !== "close" && op !== "activate") return;
    const w = target;
    if (!ctl.valid(w)) return hide();
    hide();
    if (op === "close") requestClose(w);
    if (op === "activate") select(w, false);
  }
  ipcMain.on("preview-action", action);
  return {
    open,
    hide,
    exit,
    get visible() {
      return !!target;
    },
    dispose,
    destroy() {
      dispose();
      ipcMain.off("preview-action", action);
    },
  };
};
