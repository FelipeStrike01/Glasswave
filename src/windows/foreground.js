// Read only the foreground window identity and its owner.
const koffi = require("koffi");
const user32 = koffi.load("user32.dll");
const active = user32.func("void *GetForegroundWindow()");
const owner = user32.func(
  "uint32_t GetWindowThreadProcessId(void *, _Out_ uint32_t *)",
);
const className = user32.func(
  "int GetClassNameW(void *, _Out_ uint8_t *, int)",
);
module.exports = function foreground() {
  const handle = active();
  if (!handle) return null;
  const processId = [0];
  owner(handle, processId);
  const buf = Buffer.alloc(128);
  const name = buf.toString("utf16le", 0, className(handle, buf, 64) * 2);
  return {
    id: koffi.address(handle).toString(),
    processId: processId[0],
    desktop: [
      "Progman",
      "WorkerW",
      "Shell_TrayWnd",
      "Shell_SecondaryTrayWnd",
    ].includes(name),
  };
};
