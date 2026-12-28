const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const hover = require("../src/player/hover");

test("Pílula recolhida usa somente a borda, mesmo com geometria antiga", () => {
  const oldCard = { x: 22, y: 10, width: 376, height: 548, radius: 20 };
  assert.deepEqual(hover({ x: 210, y: 200 }, oldCard, true, false, false, true), { inside: false, intercept: false });
  assert.deepEqual(hover({ x: 210, y: 0 }, oldCard, true, false, false, true), { inside: true, intercept: false });
});

test("Troca de foco permite revelar na borda; fechamento explícito exige saída", () => {
  const source = fs.readFileSync(require.resolve("../src/main.js"), "utf8");
  const functions = source.slice(source.indexOf("function minimize("), source.indexOf("let fastUntil")) +
    source.slice(source.indexOf("function setOpen("), source.indexOf("function applySettings("));
  let now = 200, front = { id: "one", processId: 1, desktop: false }, cursor = { x: 210, y: 0 }, tick;
  const sent = [];
  const context = {
    performance: { now: () => now }, process: { pid: 2 }, foreground: () => front,
    screen: { getCursorScreenPoint: () => cursor }, overCard: hover,
    settings: { config: { islandMode: "pill", pillAutoHide: true, linger: 200 } },
    pill: { isDestroyed: () => false, getBounds: () => ({ x: 0, y: 0, width: 770, height: 592 }), setIgnoreMouseEvents() {}, webContents: { isLoading: () => false, send: (...args) => sent.push(args) } },
    setTimeout: (fn) => { tick = fn; }, card: { x: 22, y: 10, width: 376, height: 548, radius: 20 },
    expanded: false, minimized: true, dragging: false, pinned: false, details: false,
    locked: false, ignore: true, outsideSince: 0, lastExternal: null, inApp: false, revealUntil: 0,
  };
  vm.createContext(context);
  vm.runInContext(functions + "\nobserve();", context);
  assert.equal(context.minimized, false);
  front = { id: "two", processId: 3, desktop: false };
  now += 120; tick();
  assert.equal(context.minimized, false);
  assert.equal(context.locked, false);
  vm.runInContext("toLine()", context);
  now += 10; tick();
  assert.equal(context.minimized, true);
  cursor = { x: 20, y: 200 }; now += 10; tick();
  assert.equal(context.locked, false);
  cursor = { x: 210, y: 0 }; now += 10; tick();
  assert.equal(context.minimized, false);
  assert(sent.some(([name, value]) => name === "minimized" && value === false));
});
