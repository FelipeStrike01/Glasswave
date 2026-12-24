const fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto");
const exec = require("node:util").promisify(
  require("node:child_process").execFile,
);
const settings = {
  Setting: {
    current_theme: "Glasswave",
    color_scheme: "Carbon",
    inject_css: "1",
    replace_colors: "1",
    inject_theme_js: "0",
    overwrite_assets: "0",
  },
  Preprocesses: { expose_apis: "1" },
};
const extension = "glasswave.js";
const read = (file) => fs.readFileSync(file, "utf8");
function put(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = file + "." + crypto.randomUUID() + ".tmp";
  fs.writeFileSync(temp, text, { flag: "wx" });
  fs.renameSync(temp, file);
}
function load(file) {
  if (!fs.existsSync(file)) return null;
  const state = JSON.parse(read(file));
  if (!/^[0-9a-f]{64}$/.test(state.token) || !state.before)
    throw Error("Backup inválido.");
  return state;
}
function rewrite(ini, restore = null) {
  const before = {},
    lines = ini.split(/\r?\n/);
  let section = "",
    found = false;
  for (let i = 0; i < lines.length; i++) {
    const header = lines[i].trim().match(/^\[(.+)\]$/);
    if (header) {
      section = header[1];
      continue;
    }
    const match = lines[i].match(/^(\s*(\w+)\s*=\s*)(.*)$/);
    if (!match) continue;
    const [, prefix, key, raw] = match;
    if (section === "AdditionalOptions" && key === "extensions") {
      const others = raw
        .split("|")
        .map((x) => x.trim())
        .filter((x) => x && x.toLowerCase() !== extension);
      if (!restore) others.push(extension);
      lines[i] = prefix + others.join("|");
      found = true;
    } else if (
      Object.hasOwn(settings, section) &&
      Object.hasOwn(settings[section], key)
    ) {
      before[key] = raw.trim();
      const target = settings[section][key];
      if (!restore || raw.trim() === target)
        lines[i] = prefix + (restore ? restore[key] : target);
    }
  }
  if (
    !found ||
    Object.values(settings).some((group) =>
      Object.keys(group).some((k) => !Object.hasOwn(before, k)),
    )
  )
    throw Error("Configuração incompatível. Atualize o Spicetify.");
  return { ini: lines.join(ini.includes("\r\n") ? "\r\n" : "\n"), before };
}
function files(root) {
  return [
    path.join(root, "Extensions", extension),
    ...["user.css", "color.ini"].map((n) =>
      path.join(root, "Themes", "Glasswave", n),
    ),
  ];
}
async function applyKit(config, backup, remove, run) {
  const root = path.dirname(config),
    previous = load(backup),
    originals = read(config),
    targets = files(root);
  if (remove && !previous) throw Error("Sem perfil salvo.");
  if (previous && previous.config !== config)
    throw Error(
      "O perfil do Spicetify mudou. Restaure o perfil original primeiro.",
    );
  const old = targets.map((p) => (fs.existsSync(p) ? read(p) : null));
  if (!previous && old.some((s) => s !== null))
    throw Error(
      "Já existe um tema ou extensão com o nome Glasswave. Renomeie antes de instalar.",
    );
  const { ini, before } = rewrite(originals, remove ? previous.before : null);
  const state = previous || {
    config,
    before,
    token: crypto.randomBytes(32).toString("hex"),
  };
  const bundle = [
    read(path.join(__dirname, extension)).replace(
      "__GLASSWAVE_PAIR__",
      state.token,
    ),
    ...["user.css", "color.ini"].map((n) =>
      read(path.join(__dirname, "Glasswave", n)),
    ),
  ];
  const args = fs.existsSync(path.join(root, "Backup", "xpui.spa"))
    ? ["-n", "apply"]
    : ["-n", "backup", "apply"];
  let applied = false;
  try {
    if (!previous) put(backup, JSON.stringify(state));
    if (!remove) targets.forEach((f, i) => put(f, bundle[i]));
    put(config, ini);
    applied = true;
    await run(args);
    if (remove) {
      targets.forEach((p, i) => {
        if (old[i] !== null) fs.unlinkSync(p);
      });
      fs.unlinkSync(backup);
    }
    return remove ? null : state;
  } catch (e) {
    put(config, originals);
    targets.forEach((p, i) =>
      old[i] === null ? fs.rmSync(p, { force: true }) : put(p, old[i]),
    );
    if (!previous) fs.rmSync(backup, { force: true });
    if (applied)
      try {
        await run(["-n", "apply"]);
      } catch {
        throw Error(
          "Configuração recuperada. Abra o Spotify uma vez, feche-o e tente novamente.",
        );
      }
    throw Error(
      "Alteração desfeita. Confira a instalação do Spotify e a versão do Spicetify.",
    );
  }
}
function locate() {
  const local = process.env.LOCALAPPDATA || "";
  return [
    path.join(local, "spicetify"),
    path.join(local, "Glasswave", "Spicetify"),
    ...(process.env.PATH || "").split(";"),
  ]
    .filter((p) => /^[a-z]:\\/i.test(p))
    .map((p) => path.join(p, "spicetify.exe"))
    .find((p) => fs.existsSync(p));
}
async function install(backup, remove) {
  let cli = locate();
  const options = {
    windowsHide: true,
    timeout: 150000,
    maxBuffer: 4 * 1024 * 1024,
  };
  if (!cli && !remove) {
    const body = read(path.join(__dirname, "bootstrap.ps1"));
    try {
      await exec(
        path.join(
          process.env.SystemRoot,
          "System32",
          "WindowsPowerShell",
          "v1.0",
          "powershell.exe",
        ),
        [
          "-NoProfile",
          "-NonInteractive",
          "-EncodedCommand",
          Buffer.from(body, "utf16le").toString("base64"),
        ],
        options,
      );
    } catch {
      throw Error(
        "Não consegui instalar ou verificar o Spicetify. Confira sua conexão com o GitHub.",
      );
    }
    cli = locate();
  }
  if (!cli) throw Error("Spicetify não encontrado.");
  const run = async (args) => {
    const { stdout, stderr } = await exec(cli, args, {
      ...options,
      cwd: path.dirname(cli),
    });
    const result = (stdout + "\n" + stderr).replace(/\x1b\[[0-9;]*m/g, "");
    if (/^\s*(?:error|fatal)\b/im.test(result))
      throw Error("Spicetify não aplicou a alteração.");
    return stdout;
  };
  const config = (await run(["-c"])).trim().split(/\r?\n/).at(-1);
  if (!path.isAbsolute(config) || path.basename(config) !== "config-xpui.ini")
    throw Error("Não localizei o perfil do Spicetify.");
  if (!fs.existsSync(config) && !remove) {
    try {
      await run(["config"]);
    } catch {
      throw Error("Abra o Spotify para Windows, faça login e tente novamente.");
    }
  }
  if (!fs.existsSync(config))
    throw Error("Não localizei o perfil do Spicetify.");
  return applyKit(config, backup, remove, run);
}
module.exports = { install, locate, load, applyKit, rewrite };
