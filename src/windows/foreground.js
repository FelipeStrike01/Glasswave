// Read only the foreground window identity and its owner.
const koffi = require("koffi");
const user32 = koffi.load("user32.dll");
const active = user32.func("void *GetForegroundWindow()");
const owner = user32.func(
  "uint32_t GetWindowThreadProcessId(void *, _Out_ uint32_t *)",
);
module.exports = function foreground() {
  const handle = active();
  if (!handle) return null;
  const processId = [0];
  owner(handle, processId);
  return { id: koffi.address(handle).toString(), processId: processId[0] };
};
