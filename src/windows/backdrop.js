// A passive HWND is the blur plane. Clip only that window, so the cover,
// antialiased rim and outer shadow can all move without native clipping.
const { BrowserWindow, screen } = require("electron");
function createBackdrop() {
  if (process.platform !== "win32") return null;
  let plane;
  try {
    const ffi = require("koffi");
    const user = ffi.load("user32.dll");
    const data = ffi.struct({
      attribute: "uint32",
      policy: "void *",
      size: "size_t",
    });
    const setAccent = user.func("SetWindowCompositionAttribute", "int", [
      "uintptr_t",
      ffi.pointer(data),
    ]);
    const move = user.func(
      "int SetWindowPos(uintptr_t,uintptr_t,int,int,int,int,uint32_t)",
    );
    plane = new BrowserWindow({
      width: 1,
      height: 1,
      show: false,
      frame: false,
      transparent: true,
      focusable: false,
      resizable: false,
      skipTaskbar: true,
      hasShadow: false,
      alwaysOnTop: true,
      backgroundColor: "#00000000",
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    plane.setIgnoreMouseEvents(true);
    const hwnd = plane.getNativeWindowHandle().readBigUInt64LE();
    const policy = new Uint32Array([3, 0, 0, 0]);
    if (!setAccent(hwnd, { attribute: 19, policy, size: policy.byteLength }))
      throw Error("Blur unavailable");
    let previous = "";
    function position(bounds) {
      previous = "";
    }
    function mask(bounds, rect) {
      if (plane.isDestroyed()) return;
      const { x, y, width: w, height: h, radius, opaque } = rect;
      // DWM blur ignores a layered window's region on some Win10 builds.
      // Inscribe the blur plane inside the rounded, refractive rim.
      const inset = Math.ceil(radius * (1 - Math.SQRT1_2)) + 1;
      const a = screen.dipToScreenPoint({
        x: bounds.x + Math.round(x + inset),
        y: bounds.y + Math.round(y + inset),
      });
      const b = screen.dipToScreenPoint({
        x: bounds.x + Math.round(x + w - inset),
        y: bounds.y + Math.round(y + h - inset),
      });
      const coords =
        !opaque && h > 16 && b.x > a.x && b.y > a.y
          ? [a.x, a.y, b.x - a.x, b.y - a.y]
          : [a.x, a.y, 0, 0];
      const key = coords.join(",");
      if (key === previous) return;
      if (move(hwnd, 0, ...coords, 0x0014 | 0x0400)) previous = key;
    }
    return { plane, position, mask };
  } catch (err) {
    if (plane && !plane.isDestroyed()) plane.destroy();
    console.warn("Desktop blur unavailable:", err.message);
    return null;
  }
}
module.exports = createBackdrop;
