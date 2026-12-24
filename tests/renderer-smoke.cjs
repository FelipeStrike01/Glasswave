// Electron renderer integration with a disposable profile. No desktop input, shortcuts, or music sessions.
const { app, BrowserWindow, ipcMain } = require("electron");
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os"),
  assert = require("node:assert/strict");
const prefs = require("../src/settings/preferences");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "glasswave-render-"));
app.setPath("userData", profile);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const config = { ...prefs.defaults, islandMode: "pill", motion: true };
const errors = [];
async function page(folder, name, preload = "preload") {
  const root = path.join(__dirname, "../src", folder);
  const win = new BrowserWindow({
    width: 960,
    height: 720,
    show: false,
    transparent: true,
    frame: false,
    webPreferences: {
      preload: path.join(root, preload + ".js"),
      sandbox: true,
      contextIsolation: true,
      backgroundThrottling: false,
    },
  });
  win.webContents.on("console-message", (e) => {
    if (e.level === "error") errors.push(e.message);
  });
  await win.loadFile(path.join(root, name + ".html"));
  return {
    send: (...a) => win.webContents.send(...a),
    js: (s) => win.webContents.executeJavaScript(s),
  };
}
app
  .whenReady()
  .then(async () => {
    const pill = await page("player", "pill");
    pill.send("options", config);
    pill.send("minimized", true);
    await wait(150);
    assert.equal(
      await pill.js('document.getElementById("floatBar").hidden'),
      true,
    );
    pill.send("minimized", false);
    await wait(150);
    const boxes = await pill.js(
      '[...document.querySelectorAll("#floatBar button")].map(b=>{const r=b.getBoundingClientRect();return [r.left,r.right,r.top,r.bottom]})',
    );
    assert.equal(boxes.length, 6);
    assert(
      boxes.every(
        ([x, r, y, b], i) =>
          x >= 87 &&
          r <= 333 &&
          y >= 10 &&
          b <= 52 &&
          r > x &&
          (!i || x >= boxes[i - 1][1]),
      ),
    );
    console.log("Pílula: 6 atalhos alinhados e travessão recolhido");
    const a = await page("assistant", "assistant");
    a.send("view", { phase: "open", motion: true, provider: "local" });
    await wait(60);
    await a.js('input.value="teste"; form.requestSubmit()');
    a.send("view", { phase: "answer", error: true, message: "Erro simulado" });
    await wait(60);
    assert.equal(await a.js("input.value"), "teste");
    a.send("view", {
      phase: "choose",
      names: ["Um", "Dois"],
      message: "Escolha",
    });
    await wait(60);
    assert.equal(
      await a.js('document.querySelectorAll("#choices button").length'),
      2,
    );
    a.send("view", { phase: "edit" });
    await wait(60);
    assert.equal(await a.js("input.value"), "teste");
    console.log("Assistente: edição, opções e rascunho");
    ipcMain.handle("settings", (_, op) =>
      op === "catalog"
        ? []
        : {
            groups: prefs.groups,
            config,
            version: "teste",
            sources: [],
            device: { name: "Teste" },
            update: { phase: "dev" },
            noticeStatus: "ready",
          },
    );
    const s = await page("settings", "settings", "settings-preload");
    await wait(150);
    await s.js("section=8;draw()");
    assert.match(
      await s.js('document.getElementById("noticeStatus").textContent'),
      /ativo/,
    );
    assert(await s.js('document.getElementById("set-pillAutoHide").checked'));
    console.log("Preferências: recolhimento e estado das notificações");
    assert.deepEqual(errors, []);
    app.exit(0);
  })
  .catch((e) => {
    console.error(e, errors);
    app.exit(1);
  });
setTimeout(() => app.exit(2), 18000);
