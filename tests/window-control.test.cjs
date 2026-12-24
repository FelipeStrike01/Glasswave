const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

test("Restaurar a prioridade usa todos os argumentos de SetWindowPos", () => {
  let foreground = 100, now = 0, tick;
  const calls = [];
  const ffi = { load: () => ({ func: (signature) => {
    if (signature.includes("GetForegroundWindow")) return () => foreground;
    if (signature.includes("GetWindowThreadProcessId")) return (_id, pid) => { if (pid) pid[0] = 42; return 1; };
    if (signature.includes("SetWindowPos")) return (...args) => { calls.push(args); return 1; };
    return () => 0;
  } }) };
  const context = {
    require: () => ffi, module: { exports: {} }, process: { once() {} },
    Date: { now: () => now },
    setInterval: (fn) => { tick = fn; return { unref() {} }; },
    clearInterval() {}, setTimeout() {},
  };
  const source = fs.readFileSync(path.join(__dirname, "../src/dock/window-control.js"), "utf8");
  vm.runInNewContext(source, context);
  context.module.exports.focus({ id: 100, pid: 42 });
  tick();
  foreground = 200; now = 1500; tick();
  assert.equal(calls.length, 2);
  assert.deepEqual(calls.map((args) => args.length), [7, 7]);
  assert.equal(calls[1][1], -2);
});
