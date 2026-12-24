// Isolate IPC, time and platform services. Never touches a real app or user input.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { PassThrough } = require("node:stream");
const vm = require("node:vm");
const fs = require("node:fs");
function load(entry, mocks, clock = {}) {
  const file = require.resolve(entry);
  const mod = { exports: {} };
  vm.runInNewContext(fs.readFileSync(file, "utf8"), {
    module: mod,
    __dirname: require("node:path").dirname(file),
    require: (id) => mocks[id] ?? require(id),
    process,
    Buffer,
    performance,
    AbortController,
    ArrayBuffer,
    setTimeout,
    clearTimeout,
    ...clock,
  });
  return mod.exports;
}

test("Painel mantém rascunho durante aviso e repetição, expira somente o resultado", async () => {
  const timers = new Set();
  const clock = {
    setTimeout: (fn) => {
      timers.add(fn);
      return fn;
    },
    clearTimeout: (t) => timers.delete(t),
  };
  const tick = async () => {
    for (const t of [...timers]) {
      timers.delete(t);
      await t();
    }
    await Promise.resolve();
  };
  const ipcMain = new EventEmitter();
  const messages = [],
    runs = [];
  const webContents = {
    send: (_, data) => messages.push(data),
    on() {},
    setWindowOpenHandler() {},
  };
  class Window extends EventEmitter {
    constructor() {
      super();
      this.webContents = webContents;
    }
    isVisible() {
      return this.shown;
    }
    isFocused() {
      return true;
    }
    show() {
      this.shown = true;
    }
    showInactive() {
      this.show();
    }
    hide() {
      this.shown = false;
    }
    loadFile() {}
    setBounds() {}
    focus() {}
    isDestroyed() {
      return false;
    }
    setAlwaysOnTop() {}
    setIgnoreMouseEvents() {}
    destroy() {}
  }
  const create = load(
    "../src/assistant/assistant",
    {
      electron: {
        ipcMain,
        BrowserWindow: Window,
        globalShortcut: { register: () => true, unregister() {} },
        screen: {
          getPrimaryDisplay: () => ({ workArea: { x: 0, y: 0, width: 1200 } }),
          dipToScreenPoint: (p) => p,
          getCursorScreenPoint: () => ({ x: 10, y: 10 }),
        },
      },
      "./intent": require("../src/assistant/intent"),
      "./catalog": {
        catalog: () => ({
          refresh() {},
          lookup: async (text) => ({ item: { name: text, exact: true } }),
          open: async (item) => {
            runs.push(item);
            return true;
          },
        }),
      },
      "./control": {
        title: () => "Janela de teste",
        spotifyWindow: () => null,
        async activateSpotify(current, launch) {
          if (!current) await launch();
          return { id: "22" };
        },
        perform: async (target, job) => {
          if (job.spotify) assert.equal(target.id, "22");
          runs.push(job);
        },
      },
      "./providers": { ask: async () => ({ answer: "Resposta" }), stop() {} },
    },
    clock,
  );
  const assistant = create({
    config: () => ({ provider: "local", bannerTime: 2 }),
    getTarget: () => ({ id: "1" }),
    collapse() {},
  });
  const action = (op, v) =>
    ipcMain.listeners("assistant")[0]({ sender: webContents }, op, v);
  const phase = () => messages.at(-1).phase;
  await assistant.notice("Teste", "Aviso");
  await assistant.open();
  await action("text", "Como vai?");
  assert.equal(phase(), "answer");
  await action("typing");
  await assistant.notice("Aviso", "Não apagar entrada");
  await tick();
  assert.equal(phase(), "answer");
  await action("text", "abrir teste");
  assert.equal(phase(), "confirm");
  await tick();
  assert.equal(phase(), "confirm");
  await action("edit");
  await action("yes");
  assert.equal(runs.length, 0);
  await action("text", "Tente novamente");
  assert.equal(phase(), "confirm");
  await action("yes");
  assert.equal(runs.length, 1);
  assert.equal(phase(), "done");
  await assistant.open();
  await tick();
  assert.equal(phase(), "open");
  await action("text", "Pesquise exemplo");
  assert.equal(phase(), "confirm");
  assert.equal(runs.length, 1);
  await action("yes");
  assert.equal(runs[1].op, "search");
  await tick();
  assert.equal(phase(), "close");
  await tick();
  assert.equal(phase(), "notice");
  for (const prompts of [
    ["Abrir o Spotify e tocar Tempo Perdido da Legião Urbana"],
    ["Tocar Tempo Perdido da Legião Urbana", "Spotify."],
  ]) {
    runs.length = 0;
    await assistant.open();
    for (const text of prompts) await action("text", text);
    assert.equal(phase(), "confirm");
    assert.match(messages.at(-1).message, /Tempo Perdido da Legião Urbana/);
    assert.equal(runs.length, 0);
    await action("yes");
    assert.equal(runs.length, 2);
    assert.equal(runs[0].name, "Spotify");
    assert.equal(runs[1].op, "search");
    assert.equal(runs[1].text, "Tempo Perdido da Legião Urbana");
    assert.equal(phase(), "done");
  }
  assistant.dispose();
});

test("Avisos informam o estado real, respeitam o bloqueio e aceitam nova tentativa", () => {
  const powerMonitor = new EventEmitter(),
    outputs = [];
  let proc;
  const setup = load("../src/windows/notices", {
    electron: { powerMonitor },
    "node:child_process": {
      spawn: () => {
        proc = new EventEmitter();
        proc.stdout = new PassThrough();
        proc.stdin = new PassThrough();
        return proc;
      },
    },
  });
  const listener = setup((...args) => outputs.push(args));
  const cfg = { mirror: true };
  listener.configure(cfg);
  assert.equal(listener.status, "checking");
  proc.emit("close", 3);
  assert.equal(listener.status, "denied");
  listener.retry(cfg);
  proc.stdout.write('{"status":"ready"}\n');
  assert.equal(listener.status, "ready");
  const message = '{"title":"Teste","body":"Mensagem"}\n';
  powerMonitor.emit("lock-screen");
  proc.stdout.write(message);
  assert.equal(outputs.length, 1);
  powerMonitor.emit("unlock-screen");
  proc.stdout.write(message);
  assert.deepEqual(outputs[1], ["Teste", "Mensagem"]);
  listener.configure({ mirror: false });
  assert.equal(listener.status, "off");
  listener.close();
});

test("O Spotify deve receber o foco antes de localizar, clicar e digitar", async () => {
  const player = { id: "22", processId: 222 };
  const other = { id: "33", processId: 333 };
  let front = other,
    point = { x: 10, y: 10 };
  const ops = [];
  const functions = {
    OpenProcess: (_, __, id) => id,
    QueryFullProcessImageNameW: (id, _, buf, n) => {
      n[0] = buf.write(id === 222 ? "Spotify.exe" : "Other.exe", "utf16le") / 2;
      return 1;
    },
    GetWindowThreadProcessId: (_, o) => {
      o[0] = 222;
      return 1;
    },
    CloseHandle: () => 1,
    GetWindowTextW: (_, b) => b.write("Janela", "utf16le") / 2,
    IsIconic: () => 0,
    SetForegroundWindow: () => {
      front = player;
      return 1;
    },
    SetCursorPos: (x, y) => {
      point = { x, y };
      return 1;
    },
  };
  const ffi = { func: (s) => functions[s.match(/ (\w+)\(/)[1]] };
  const control = load("../src/assistant/control", {
    koffi: { load: () => ffi },
    "../windows/foreground": () => front,
    "./trajectory": require("../src/assistant/trajectory"),
    electron: {
      app: { isPackaged: false },
      screen: {
        dipToScreenPoint: (p) => p,
        screenToDipPoint: (p) => p,
        getCursorScreenPoint: () => point,
        getAllDisplays: () => [
          { bounds: { x: 0, y: 0, width: 800, height: 600 } },
        ],
      },
    },
    "node:child_process": {
      spawn: () => {
        const proc = new EventEmitter();
        proc.stdout = new PassThrough();
        proc.stdin = new PassThrough();
        proc.stdin.on("data", (buf) => {
          const job = JSON.parse(buf);
          assert.equal(job.hwnd, 22);
          assert.equal(job.pid, 222);
          ops.push(job);
          proc.stdout.end(
            JSON.stringify(
              job.op === "locate" ? { x: 74, y: 56 } : { ok: true },
            ),
          );
          proc.emit("close", 0);
        });
        return proc;
      },
    },
  });
  const signal = new AbortController().signal;
  const target = await control.activateSpotify(
    player,
    () => assert.fail("Spotify já aberto"),
    signal,
  );
  const job = { op: "search", text: "Tempo Perdido", spotify: true };
  await control.perform(
    target,
    job,
    { motion: true, pointer: false },
    signal,
    () => {},
  );
  assert.deepEqual(
    ops.map((j) => j.op),
    ["locate", "click", "type"],
  );
  assert.equal(ops[2].text, job.text);
  assert.equal(ops[2].search, true);
  assert.deepEqual(point, { x: 74, y: 56 });
  front = other;
  await assert.rejects(
    control.perform(target, job, {}, signal, () => {}),
    /perdeu o foco/,
  );
  assert.equal(ops.length, 3);
});
