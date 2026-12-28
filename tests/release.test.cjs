const test = require("node:test"),
  assert = require("node:assert/strict");
const { EventEmitter } = require("node:events"),
  fs = require("node:fs"),
  path = require("node:path");
const { catalog, identify, themedIcon } = require("../src/icons");
const { validate } = require("../src/settings/preferences");
const { selected } = require("../src/windows/wallpaper");
const updates = require("../src/updates");
test("238 apps em grupos de 25, cada um com dois SVG únicos", () => {
  const count = new Map(),
    files = new Set();
  assert.equal(catalog.length, 238);
  for (const app of catalog) {
    count.set(app.category, (count.get(app.category) || 0) + 1);
    for (const exe of app.exe)
      assert.equal(identify(exe.toUpperCase() + ".EXE")?.id, app.id, exe);
    for (const theme of ["dark", "white"]) {
      const url = themedIcon(app.exe[0] + ".exe", app.name, theme);
      assert.equal(url, "../icons/" + theme + "/" + app.id + ".svg");
      const svg = fs.readFileSync(
        path.resolve(__dirname, "../src/dock", url),
        "utf8",
      );
      assert.match(svg, /width="512" height="512"/);
      assert.doesNotMatch(svg, /<script|<image|href=/i);
      files.add(svg);
    }
  }
  assert.equal(files.size, 476);
  assert.deepEqual([...count.values()], [...Array(9).fill(25), 13]);
});
test("Ícones nativos, apps da Store e perfis importados", () => {
  assert.equal(themedIcon("chrome.exe", "Chrome", "native"), null);
  assert.equal(themedIcon("other.exe", "Spotify", "white"), null);
  assert.equal(themedIcon("warp.exe", "Cloudflare WARP", "dark"), null);
  assert.equal(
    identify("ApplicationFrameHost.exe", "Calculadora").id,
    "calculator",
  );
  assert.equal(validate({ iconTheme: "unknown" }).iconTheme, "dark");
  assert.equal(validate({ iconTheme: "white" }).iconTheme, "white");
});
test("A prévia usa Monitor0 e ignora caminhos remotos", () => {
  const p = (file) => ({
    general: {
      wallpaperconfig: {
        selectedwallpapers: {
          Monitor1: { file: "D:/other" },
          Monitor0: { file },
        },
      },
    },
  });
  assert.equal(
    selected({ a: p("C:/app/scene.pkg"), b: p("D:/demo/movie.mp4") }, "b"),
    "D:/demo/movie.mp4",
  );
  assert.equal(selected({ a: p("//server/network") }), undefined);
  assert.equal(selected({}), undefined);
});
function fixture() {
  const api = new EventEmitter();
  const file = {
    url: "Glasswave-Setup-1.2.0-x64.exe",
    sha512: Buffer.alloc(64).toString("base64"),
  };
  api.checkForUpdates = async () => ({
    isUpdateAvailable: true,
    updateInfo: { version: "1.2.0", files: [file] },
  });
  api.downloadUpdate = async () => {
    api.emit("download-progress", { percent: 45 });
    return ["installer"];
  };
  let installs = 0;
  api.quitAndInstall = () => installs++;
  const events = [];
  const client = updates(api, () => events.push(client.state));
  return { api, file, client, events, installs: () => installs };
}
test("Atualizar exige download e confirmação separados", async () => {
  const { client, api, events, installs } = fixture();
  assert.equal(api.autoDownload, false);
  assert.equal(api.autoInstallOnAppQuit, false);
  await client.run("install");
  await client.run("download");
  assert.equal(client.state.phase, "idle");
  await client.run("check");
  await client.run("install");
  assert.equal(client.state.phase, "available");
  await Promise.all([client.run("download"), client.run("download")]);
  assert.equal(client.state.phase, "ready");
  assert.equal(events.filter((e) => e.percent === 45).length, 1);
  assert.equal(installs(), 0);
  await client.run("install");
  await client.run("install");
  assert.equal(installs(), 1);
});
test("Falhas de rede, manifesto inválido e download incompleto não instalam", async () => {
  const { api, client, file, installs } = fixture();
  const check = api.checkForUpdates;
  api.checkForUpdates = async () => {
    throw Error("offline");
  };
  await client.run("check");
  assert.equal(client.state.phase, "error");
  api.checkForUpdates = check;
  const valid = file.url;
  file.url = "outro.exe";
  await client.run("check");
  assert.equal(client.state.phase, "error");
  file.url = valid;
  await client.run("check");
  api.downloadUpdate = async () => {
    throw Error("checksum");
  };
  await client.run("download");
  await client.run("install");
  assert.equal(installs(), 0);
  assert.equal(client.state.phase, "error");
  api.checkForUpdates = async () => ({ isUpdateAvailable: false });
  await client.run("check");
  assert.equal(client.state.phase, "current");
});
