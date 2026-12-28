const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function setup({ rectOk = true, parentFails = false, styleFails = false } = {}) {
  const calls = [];
  let error = 0;
  const functions = {
    FindWindowW: () => 1n,
    FindWindowExW: (parent, after, name) => name === "SHELLDLL_DefView" ? 2n : after ? 3n : 4n,
    SendMessageTimeoutW: () => 1,
    IsWindow: () => true,
    GetWindowRect: (_host, bounds) => { bounds.writeInt32LE(-20, 0); bounds.writeInt32LE(30, 4); return rectOk; },
    GetWindowLongW: () => -2147483648,
    SetWindowLongW: (_h, _index, style) => {
      calls.push(["style", style]);
      if (styleFails && calls.length === 1) { error = 5; return 0; }
      return -2147483648;
    },
    SetParent: (_h, host) => {
      calls.push(["parent", host]);
      if (parentFails) { error = 5; return 0n; }
      return 0n;
    },
    SetLastError: (value) => { error = value; },
    GetLastError: () => error,
    SetWindowPos: () => true,
  };
  const koffi = { load: () => ({ func: (signature) => {
    const name = signature.match(/\b(\w+)\(/)[1];
    return functions[name];
  } }) };
  const source = fs.readFileSync(path.join(__dirname, "../src/desktop/widgets.js"), "utf8");
  const context = { require: (name) => name === "koffi" ? koffi : name === "electron" ? {} : name === "../windows/foreground" ? () => null : require(name), module: { exports: {} }, Buffer };
  vm.runInNewContext(source + "\nmodule.exports = desktopLayer;", context);
  const handle = Buffer.alloc(8); handle.writeBigUInt64LE(10n);
  return { layer: context.module.exports(), win: { getNativeWindowHandle: () => handle }, calls };
}

test("não modifica a janela quando os limites do host falham", () => {
  const { layer, win, calls } = setup({ rectOk: false });
  assert.equal(layer.attach(win), null);
  assert.deepEqual(calls, []);
});

test("restaura o estilo quando SetParent falha", () => {
  const { layer, win, calls } = setup({ parentFails: true });
  assert.equal(layer.attach(win), null);
  assert.deepEqual(calls, [["style", 0x40000000], ["parent", 3n], ["style", -2147483648]]);
});

test("não altera o pai quando a mudança de estilo falha", () => {
  const { layer, win, calls } = setup({ styleFails: true });
  assert.equal(layer.attach(win), null);
  assert.deepEqual(calls, [["style", 0x40000000]]);
});

test("posicionamento respeita monitor secundário e áreas pequenas", () => {
  const source = fs.readFileSync(path.join(__dirname, "../src/desktop/widgets.js"), "utf8");
  const code = source.slice(source.indexOf("  function constrain("), source.indexOf("  function position("));
  const areas = [
    { x: 0, y: 0, width: 1920, height: 1040 },
    { x: -1280, y: 0, width: 1280, height: 720 },
  ];
  const screen = { getDisplayNearestPoint: (point) => ({ workArea: point.x < 0 ? areas[1] : areas[0] }) };
  const constrain = vm.runInNewContext(code + "\nconstrain", { screen });
  assert.deepEqual({ ...constrain({ x: -1000, y: 100 }, [200, 100]) }, { x: -1000, y: 100 });
  assert.deepEqual({ ...constrain({ x: -1000, y: 100 }, [2000, 900]) }, { x: -1000, y: 100 });
  assert.deepEqual({ ...constrain({ x: -190, y: 100 }, [200, 100]) }, { x: -190, y: 100 });
  assert.deepEqual({ ...constrain({ x: -90, y: 100 }, [200, 100]) }, { x: -90, y: 100 });
});

test("aceita pai anterior nulo quando SetParent tem sucesso", () => {
  const { layer, win, calls } = setup();
  const attached = layer.attach(win);
  assert.equal(attached.h, 10n);
  assert.equal(attached.x, -20);
  assert.equal(attached.y, 30);
  assert.deepEqual(calls, [["style", 0x40000000], ["parent", 3n]]);
});
