const ffi = require("koffi"),
  user = ffi.load("user32.dll");
const foreground = user.func("uintptr_t GetForegroundWindow()");
const current = ffi.load("kernel32.dll").func("uint32_t GetCurrentThreadId()");
const owner = user.func(
  "uint32_t GetWindowThreadProcessId(uintptr_t,_Out_ uint32_t*)",
);
const minimized = user.func("int IsIconic(uintptr_t)");
const show = user.func("int ShowWindowAsync(uintptr_t,int)");
const activate = user.func("int SetForegroundWindow(uintptr_t)");
const attach = user.func("int AttachThreadInput(uint32_t,uint32_t,int)");
const raise = user.func(
  "int SetWindowPos(uintptr_t,intptr_t,int,int,int,int,uint32_t)",
);
const style = user.func("int32_t GetWindowLongW(uintptr_t,int)");
const post = user.func("int PostMessageW(uintptr_t,uint,uintptr_t,intptr_t)");
let serial = 0;
const lifted = new Map();
function lift(w) {
  const previous = lifted.get(w.id);
  if (previous) clearTimeout(previous);
  // Preserve windows that were already pinned above other windows.
  if (!previous && (style(w.id, -20) & 0x8)) return;
  if (!previous && !raise(w.id, -1, 0, 0, 0, 0, 0x4013)) return;
  lifted.set(w.id, setTimeout(() => {
    lifted.delete(w.id);
    if (valid(w)) raise(w.id, -2, 0, 0, 0, 0, 0x4013);
  }, 180));
}
function valid(w) {
  const pid = [0];
  return !!w && !!owner(w.id, pid) && pid[0] === w.pid;
}
function close(w) {
  if (valid(w)) return post(w.id, 0x10, 0, 0);
}
function focus(w) {
  const ticket = ++serial;
  if (!valid(w)) return;
  const before = Number(foreground());
  if (minimized(w.id)) show(w.id, 9);
  function attempt(retry) {
    if (ticket !== serial || !valid(w)) return;
    const top = Number(foreground());
    if (top === w.id && !minimized(w.id)) {
      if (!retry) lift(w);
      return;
    }
    if (retry && top && top !== before && top !== w.id) return;
    // Briefly raise the window, then restore its original topmost state.
    lift(w);
    if (!activate(w.id) || Number(foreground()) !== w.id) {
      const thread = owner(top, null),
        me = current();
      if (thread && thread !== me && attach(me, thread, 1)) {
        try {
          activate(w.id);
        } finally {
          attach(me, thread, 0);
        }
      }
    }
    if (!retry && (minimized(w.id) || Number(foreground()) !== w.id))
      setTimeout(() => attempt(true), 110);
  }
  attempt(false);
}
module.exports = {
  focus,
  valid,
  close,
  active: (w) => Number(foreground()) === w.id && !minimized(w.id),
};
