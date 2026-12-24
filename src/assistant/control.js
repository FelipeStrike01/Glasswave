const { app, screen, BrowserWindow } = require("electron");
const path = require("node:path"),
  { spawn } = require("node:child_process");
const { setTimeout: wait } = require("node:timers/promises");
const foreground = require("../windows/foreground");
const user = require("koffi").load("user32.dll");
const kernel = require("koffi").load("kernel32.dll");
const openProcess = kernel.func(
  "uintptr_t OpenProcess(uint32_t, int, uint32_t)",
);
const query = kernel.func(
  "int QueryFullProcessImageNameW(uintptr_t, uint32_t, _Out_ uint8_t *, _Inout_ uint32_t *)",
);
const closeHandle = kernel.func("int CloseHandle(uintptr_t)");
function spotify(target) {
  const h = openProcess(0x1000, 0, target.processId);
  if (!h) return false;
  try {
    const buf = Buffer.alloc(4096),
      len = [2048];
    return (
      !!query(h, 0, buf, len) &&
      path.basename(buf.toString("utf16le", 0, len[0] * 2)).toLowerCase() ===
        "spotify.exe"
    );
  } finally {
    closeHandle(h);
  }
}
const setFront = user.func("int SetForegroundWindow(uintptr_t)");
const move = user.func("int SetCursorPos(int,int)");
const pid = user.func(
  "uint32_t GetWindowThreadProcessId(uintptr_t,_Out_ uint32_t *)",
);
const windowTitle = user.func(
  "int GetWindowTextW(uintptr_t,_Out_ uint8_t *,int)",
);
function title(target) {
  if (!target) return "";
  const buf = Buffer.alloc(512);
  const size = windowTitle(Number(target.id), buf, 256);
  return buf.toString("utf16le", 0, size * 2).slice(0, 76);
}
const find = user.func(
  "uintptr_t FindWindowExW(uintptr_t,uintptr_t,str16,str16)",
);
const visible = user.func("int IsWindowVisible(uintptr_t)");
const minimized = user.func("int IsIconic(uintptr_t)");
const show = user.func("int ShowWindowAsync(uintptr_t,int)");
function spotifyWindow() {
  const front = foreground();
  if (front && spotify(front) && title(front)) return front;
  let handle = 0;
  while ((handle = find(0, handle, "Chrome_WidgetWin_1", null))) {
    if (!visible(handle)) continue;
    const owner = [0];
    pid(handle, owner);
    const candidate = { id: String(handle), processId: owner[0] };
    if (spotify(candidate) && title(candidate)) return candidate;
  }
}
async function activateSpotify(current, launch, signal) {
  signal.throwIfAborted();
  const before = foreground();
  if (!current && !(await launch()))
    throw Error("O Windows não conseguiu abrir o Spotify.");
  const deadline = performance.now() + 12000;
  let requested;
  while (performance.now() < deadline) {
    signal.throwIfAborted();
    const front = foreground();
    if (front && spotify(front) && title(front) && !minimized(Number(front.id)))
      return front;
    if (
      front &&
      !front.desktop &&
      front.processId !== process.pid &&
      front.id !== before?.id &&
      !spotify(front)
    )
      throw Error("Você mudou de janela. A busca foi cancelada.");
    const destination = current || spotifyWindow();
    current = null;
    if (destination && requested !== destination.id) {
      requested = destination.id;
      const handle = Number(destination.id);
      if (minimized(handle)) {
        show(handle, 9);
        await wait(120, undefined, { signal });
        const now = foreground();
        if (
          now &&
          now.id !== before?.id &&
          now.id !== destination.id &&
          !now.desktop
        )
          throw Error("Você mudou de janela. A busca foi cancelada.");
      }
      setFront(handle);
    }
    await wait(100, undefined, { signal });
  }
  throw Error(
    "O Spotify não ficou em primeiro plano. Ative a janela e tente novamente.",
  );
}
function same(target) {
  const w = foreground();
  return w && w.id === target.id && w.processId === target.processId;
}
function native(target, job, signal) {
  return new Promise((resolve, reject) => {
    const bin = path.join(
      app.isPackaged
        ? process.resourcesPath
        : path.resolve(__dirname, "../../native"),
      "Action.exe",
    );
    const proc = spawn(bin, [], { windowsHide: true, timeout: 5000, signal });
    let output = "";
    proc.stdout.on("data", (x) => (output += x));
    proc.stdin.on("error", () => {});
    proc.on("error", reject);
    proc.once("close", () => {
      try {
        const data = JSON.parse(output);
        if (data.error) reject(Error(data.error));
        else resolve(data);
      } catch {
        reject(Error("O aplicativo não respondeu."));
      }
    });
    proc.stdin.end(
      JSON.stringify({
        ...job,
        hwnd: Number(target.id),
        pid: target.processId,
      }) + "\n",
    );
  });
}
async function perform(target, job, config, signal, hide) {
  if (!target || !title(target))
    throw Error("Ative a janela de destino e use o atalho novamente.");
  const owner = [0];
  pid(Number(target.id), owner);
  if (owner[0] !== target.processId || target.processId === process.pid)
    throw Error("A janela mudou.");
  if (job.spotify && (!same(target) || !spotify(target)))
    throw Error("O Spotify perdeu o foco.");
  if (!same(target)) setFront(Number(target.id));
  hide();
  for (let i = 0; i < 18; i++) {
    await wait(30, undefined, { signal });
    if (same(target)) break;
  }
  if (!same(target)) throw Error("A janela mudou. Tente novamente.");
  if (job.op === "type") return native(target, job, signal);
  const searching = job.op === "search";
  const start = screen.dipToScreenPoint(screen.getCursorScreenPoint());
  const point = job.text
    ? await native(
        target,
        {
          op: "locate",
          text: searching ? "busca" : job.text,
          spotify: !!job.spotify,
        },
        signal,
      )
    : job;
  const end = screen.screenToDipPoint(point);
  if (
    !screen
      .getAllDisplays()
      .some(
        ({ bounds: b }) =>
          end.x >= b.x &&
          end.y >= b.y &&
          end.x < b.x + b.width &&
          end.y < b.y + b.height,
      )
  )
    throw Error("O ponto está fora da tela.");
  let cursor;
  try {
    if (config.pointer) {
      cursor = new BrowserWindow({
        show: false,
        width: 84,
        height: 84,
        transparent: true,
        frame: false,
        skipTaskbar: true,
        focusable: false,
        alwaysOnTop: true,
        hasShadow: false,
        resizable: false,
        webPreferences: { sandbox: true, contextIsolation: true },
      });
      cursor.setIgnoreMouseEvents(true);
      await cursor.loadFile(path.join(__dirname, "cursor.html"));
    }
    const pathToPoint = require("./trajectory")(start, point);
    let previous = start;
    const begin = performance.now(),
      duration = config.motion
        ? 0
        : Math.min(
            620,
            245 + Math.hypot(point.x - start.x, point.y - start.y) * 0.25,
          );
    for (;;) {
      signal.throwIfAborted();
      const current = screen.dipToScreenPoint(screen.getCursorScreenPoint());
      if (
        !same(target) ||
        Math.hypot(current.x - previous.x, current.y - previous.y) > 9
      )
        throw Error("Movimento cancelado.");
      const t = duration
        ? Math.min(1, (performance.now() - begin) / duration)
        : 1;
      previous = pathToPoint(t);
      if (!move(previous.x, previous.y))
        throw Error("O Windows bloqueou o movimento.");
      if (cursor) {
        const d = screen.screenToDipPoint(previous);
        cursor.setPosition(d.x - 35, d.y - 32);
        if (!cursor.isVisible()) cursor.showInactive();
      }
      if (t >= 1) break;
      await wait(8, undefined, { signal });
    }
    if (cursor) cursor.hide();
    await native(
      target,
      { op: "click", x: point.x, y: point.y, search: searching },
      signal,
    );
    if (cursor && !config.motion) {
      cursor.showInactive();
      await cursor.webContents.executeJavaScript(
        "document.querySelector('circle').getAnimations().forEach(a=>{a.currentTime=0;a.playbackRate=2;a.play()})",
      );
    }
    if (searching) {
      await native(
        target,
        { op: "type", search: true, text: job.text, spotify: !!job.spotify },
        signal,
      );
    }
    if (cursor && !config.motion) await wait(245, undefined, { signal });
  } finally {
    cursor?.destroy();
  }
}
module.exports = { perform, title, spotify, spotifyWindow, activateSpotify };
