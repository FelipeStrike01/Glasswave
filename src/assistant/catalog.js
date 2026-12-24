// Discovery is local. The model can propose a name but never a path or URI.
const path = require("node:path");
const fs = require("node:fs/promises");
const { execFile, spawn } = require("node:child_process");
const { once } = require("node:events");
const { match, candidates } = require("./intent");

async function executable(file) {
  if (!/^[a-z]:[\\/].+\.exe$/i.test(file)) return false;
  try {
    return (
      (await fs.stat(file)).isFile() &&
      (await fs.realpath(file)).toLowerCase() ===
        path.normalize(file).toLowerCase()
    );
  } catch {
    return false;
  }
}
async function readSmall(file) {
  try {
    if ((await fs.stat(file)).size < 2_000_000)
      return await fs.readFile(file, "utf8");
  } catch {}
  return "";
}
async function games(roots) {
  const folders = new Set();
  for (const root of roots) {
    if (!/^[a-z]:[\\/]/i.test(root)) continue;
    const dir = path.join(root, "steamapps");
    folders.add(dir);
    const vdf = await readSmall(path.join(dir, "libraryfolders.vdf"));
    for (const [, raw] of vdf.matchAll(/"path"\s+"([a-z]:[\\/][^"]+)"/gi))
      folders.add(path.join(raw.replaceAll("\\\\", "\\"), "steamapps"));
  }
  const result = new Map();
  for (const dir of folders) {
    const files = await fs.readdir(dir).catch(() => []);
    for (const file of files) {
      const id = /^appmanifest_([1-9]\d{0,9})\.acf$/i.exec(file)?.[1];
      if (!id) continue;
      const acf = await readSmall(path.join(dir, file));
      const game = manifest(id, acf);
      if (game) result.set(id, game);
    }
  }
  return [...result.values()];
}
function manifest(id, acf) {
  const name = /"name"\s+"([^"\r\n]{1,140})"/i.exec(acf)?.[1];
  const flags = /"StateFlags"\s+"(\d+)"/i.exec(acf)?.[1];
  if (
    !name ||
    !(Number(flags) & 4) ||
    !/^[1-9]\d{0,9}$/.test(id) ||
    /"appid"\s+"(\d+)"/i.exec(acf)?.[1] !== id
  )
    return;
  return {
    id: "steam:" + id,
    name,
    steam: id,
    aliases:
      id === "730"
        ? ["cs2", "cs 2", "counter strike", "counter strike dois", "cs dois"]
        : [],
  };
}
async function discover() {
  const { app } = require("electron");
  const bin = path.join(
    app?.isPackaged
      ? process.resourcesPath
      : path.join(__dirname, "../../native"),
    "Panels.exe",
  );
  const registry = await new Promise((resolve) => {
    execFile(
      bin,
      ["discover"],
      { windowsHide: true, timeout: 3500 },
      (err, out) => {
        try {
          if (!err) return resolve(JSON.parse(out));
        } catch {}
        resolve({ apps: {}, steam: [] });
      },
    );
  });
  const env = process.env;
  const paths = new Map(Object.entries(registry.apps));
  const add = (root, relative, name) => {
    if (root) paths.set(path.join(root, relative), name);
  };
  for (const root of [env.ProgramFiles, env["ProgramFiles(x86)"]]) {
    add(root, "Steam/steam.exe", "Steam");
    add(root, "Google/Chrome/Application/chrome.exe", "Google Chrome");
    add(root, "Microsoft/Edge/Application/msedge.exe", "Microsoft Edge");
    add(root, "Microsoft VS Code/Code.exe", "Visual Studio Code");
  }
  add(env.APPDATA, "Spotify/Spotify.exe", "Spotify");
  add(
    env.LOCALAPPDATA,
    "Programs/Microsoft VS Code/Code.exe",
    "Visual Studio Code",
  );
  for (const dir of registry.steam) add(dir, "steam.exe", "Steam");
  const entries = await Promise.all(
    [...paths].map(async ([file, name]) => {
      const alias = path.basename(file, ".exe");
      if (
        /unins|uninstall|update|setup|installer|crashpad|helper/i.test(alias) ||
        /[\r\n\0]/.test(name) ||
        !(await executable(file))
      )
        return;
      return { file, name, id: "exe:" + file.toLowerCase(), aliases: [alias] };
    }),
  );
  return [...(await games(registry.steam)), ...entries.filter(Boolean)];
}
function catalog(library, launch) {
  let snapshot,
    expires = 0;
  function refresh(force = false) {
    if (!snapshot || force || Date.now() > expires) {
      expires = Date.now() + 60000;
      snapshot = discover().catch(() => []);
    }
    return snapshot;
  }
  async function lookup(query, retry = false, steamOnly = false) {
    const [shell, extra] = await Promise.all([
      steamOnly ? [] : library(),
      refresh(retry),
    ]);
    const list = steamOnly
      ? extra.filter((a) => a.steam)
      : [
          ...extra.filter((a) => a.steam),
          ...shell,
          ...extra.filter((a) => a.file),
        ];
    return {
      item: match(list, query),
      choices: candidates(list, query).slice(0, 4),
    };
  }
  async function open(item) {
    if (item.steam && /^[1-9]\d{0,9}$/.test(item.steam)) {
      await require("electron").shell.openExternal(
        "steam://rungameid/" + item.steam,
      );
      return true;
    }
    if (!item.file) return launch(item.id);
    if (!(await executable(item.file))) return false;
    try {
      const child = spawn(item.file, [], {
        detached: true,
        shell: false,
        stdio: "ignore",
        cwd: path.dirname(item.file),
      });
      await once(child, "spawn");
      child.unref();
      return true;
    } catch {
      return false;
    }
  }
  return { lookup, open, refresh };
}
module.exports = { catalog, manifest, games, discover };
