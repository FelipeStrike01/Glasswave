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
  const root = path.join(
    process.env.GLASSWAVE_ASAR || path.resolve(__dirname, ".."),
    "src",
    folder,
  );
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
    snapshot: async (name) => {
      if (!process.env.GLASSWAVE_DOCS) return;
      await win.webContents.executeJavaScript(
        "Promise.all([...document.images].filter(i=>i.offsetWidth).map(i=>i.decode()))",
      );
      await win.webContents.capturePage();
      await wait(320);
      fs.writeFileSync(
        path.join(__dirname, "../docs/images", name + ".png"),
        (await win.webContents.capturePage()).toPNG(),
      );
    },
    send: (...a) => win.webContents.send(...a),
    js: (s) => win.webContents.executeJavaScript(s),
    resize: (width, height) => win.setContentSize(width, height),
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
    pill.resize(650, 500);
    await wait(150);
    const scaled = await pill.js(`(() => {
      const card = document.getElementById('card');
      const rect = card.getBoundingClientRect();
      return { left: rect.left, width: rect.width, origin: getComputedStyle(card).transformOrigin };
    })()`);
    assert(Math.abs(scaled.left) < 1, 'A Ilha escalada deve manter a origem horizontal');
    assert(Math.abs(scaled.width - 420 * 500 / 592) < 2, 'A Ilha deve caber na altura disponível');
    pill.resize(960, 720);
    await wait(100);
    console.log("Pílula: 6 atalhos alinhados, escala e travessão recolhido");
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
    const kit = { cli: true, colors: require("../src/brand/colors.json") };
    ipcMain.handle("settings", (_, op, value) => {
      if (op === "set")
        Object.assign(config, prefs.validate({ ...config, ...value }));
      if (op === "spicetify") kit.installed = value === "install";
      return op === "catalog"
        ? []
        : {
            groups: prefs.groups,
            config,
            version: require("../package.json").version,
            kit,
            sources: [],
            device: { name: "Teste" },
            update: { phase: "dev" },
            noticeStatus: "ready",
          };
    });
    const s = await page("settings", "settings", "settings-preload");
    await wait(150);
    await s.snapshot("preferencias");
    await s.js("section=10;draw()");
    assert.equal(
      await s.js('document.querySelectorAll(".swatches button").length'),
      6,
    );
    assert.equal(
      await s.js('document.querySelector("#set-richPresence").checked'),
      false,
    );
    await s.snapshot("spotify");
    const click = async (selector) => {
      await s.js(
        "document.querySelector(" + JSON.stringify(selector) + ").click()",
      );
      await wait(100);
    };
    await click('.swatches [aria-label="Âmbar"]');
    assert.equal(config.presenceColor, "amber");
    await click("#set-richPresence");
    assert.equal(
      await s.js(
        'document.getElementById("set-sharePlaylist").parentElement.parentElement.hidden',
      ),
      false,
    );
    await click("#set-sharePlaylist");
    assert.match(
      await s.js('document.getElementById("context").textContent'),
      /Fim de tarde/,
    );
    await click(".kitActions button");
    assert.equal(kit.installed, true);
    await click(".kitActions button:last-child");
    assert.equal(kit.installed, false);
    console.log(
      "Spotify e Discord: cor, privacidade, instalação e restauração simuladas.",
    );
    await s.js("section=8;draw()");
    assert.match(
      await s.js('document.getElementById("noticeStatus").textContent'),
      /ativo/,
    );
    assert(await s.js('document.getElementById("set-pillAutoHide").checked'));
    console.log("Preferências: recolhimento e estado das notificações");
    const panel = await page("dock", "panel", "panel-preload");
    for (const mode of ["start", "search"]) {
      panel.send("panel-data", "open", {
        mode,
        prefs: config,
        shortcuts: [],
        minimized: [],
      });
      panel.send("panel-data", "focus-query");
      await wait(120);
      assert.equal(await panel.js("document.activeElement.id"), "query");
    }
    panel.send("panel-data", "apps", [
      { id: 0, name: "Calculadora", uid: "Microsoft.WindowsCalculator" },
      { id: 1, name: "Editor", uid: "example.editor" },
    ]);
    await wait(100);
    await panel.js(`(() => {
      const input = document.getElementById('query');
      input.value = 'calculadora';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    })()`);
    assert.match(await panel.js('document.getElementById("searchStatus").textContent'), /Calculadora, Microsoft\.WindowsCalculator/);
    assert.equal(await panel.js('document.querySelectorAll("#apps button").length'), 1);
    console.log("Pesquisa: filtro e anúncio de seleção");
    panel.send("panel-data", "dismiss", 42);
    await wait(80);
    assert.equal(await panel.js('document.querySelector("main").inert'), true);
    panel.send("panel-data", "open", { mode: "search", generation: 43, prefs: config, shortcuts: [], minimized: [] });
    await wait(80);
    assert.equal(await panel.js('document.querySelector("main").inert'), false);
    console.log("Painel: reversão de fechamento");
    const desktop = await page("desktop", "widget");
    desktop.send("widget:data", {
      kind: "Apps", color: "white", accent: "#ffffff", locked: false,
      locale: "pt-BR", font: "normal", scale: 1,
      apps: Array.from({ length: 6 }, (_, i) => ({ id: `app${i}`, name: `Aplicativo ${i + 1}`, icon: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=" })),
    });
    desktop.resize(520, 118);
    await wait(150);
    const shortcuts = await desktop.js(`(() => {
      const buttons = [...document.querySelectorAll('.desktop-app')];
      return buttons.map(b => { const r = b.getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; });
    })()`);
    assert.equal(shortcuts.length, 6);
    assert(shortcuts.every(r => r.top >= 0 && r.bottom <= 118));
    console.log("Widgets: seis atalhos na área disponível");
    if (process.platform === "win32") {
      const ctl = require("../src/dock/window-control");
      const source = new BrowserWindow({
        width: 320,
        height: 210,
        show: false,
      });
      const w = {
        id: Number(source.getNativeWindowHandle().readBigUInt64LE()),
        pid: process.pid,
        title: "Teste de janela",
      };
      assert(ctl.valid(w));
      assert(!ctl.valid({ ...w, pid: 0 }));
      const preview = require("../src/dock/preview")(() => {}, ctl.close);
      preview.open([w], { x: 350, y: 420 });
      await wait(1100);
      const view = BrowserWindow.getAllWindows().find((v) =>
        v.webContents.getURL().endsWith("/preview.html"),
      );
      assert(view?.isVisible());
      assert.equal(
        await view.webContents.executeJavaScript(
          "document.querySelector('span').textContent",
        ),
        w.title,
      );
      console.log(
        "DWM:",
        await view.webContents.executeJavaScript(
          "document.querySelector('#activate').textContent || 'miniatura ativa'",
        ),
      );
      await view.webContents.executeJavaScript(
        "document.querySelector('#close').click()",
      );
      await wait(200);
      assert(source.isDestroyed());
      preview.destroy();
    }
    console.log(
      "Iniciar e Spotlight recebem texto. A prévia fecha a janela de teste.",
    );
    assert.deepEqual(errors, []);
    for (const win of BrowserWindow.getAllWindows()) win.destroy();
    await wait(120);
    app.exit(0);
  })
  .catch((e) => {
    console.error(e, errors);
    app.exit(1);
  });
setTimeout(() => app.exit(2), 18000);
