const path = require("node:path");
const fs = require("node:fs/promises");
const execFile = require("node:util").promisify(
  require("node:child_process").execFile,
);
function selected(config, account) {
  const profiles = [config[account], config, ...Object.values(config)];
  for (const profile of profiles) {
    const picks = profile?.general?.wallpaperconfig?.selectedwallpapers;
    if (!picks) continue;
    const item = picks.Monitor0 || Object.values(picks)[0];
    if (typeof item?.file === "string" && /^[A-Za-z]:[\\/]/.test(item.file))
      return item.file;
  }
}
async function json(file) {
  if ((await fs.stat(file)).size > 16 * 1024 * 1024)
    throw Error("Configuration too large");
  return JSON.parse((await fs.readFile(file, "utf8")).replace(/^\uFEFF/, ""));
}
async function enginePreview(root) {
  const active = selected(
    await json(path.join(root, "config.json")),
    process.env.USERNAME,
  );
  if (!active) return;
  const folder = path.dirname(active);
  if (/\.(png|jpe?g|webp|bmp)$/i.test(active)) return active;
  let preview;
  try {
    preview = (await json(path.join(folder, "project.json"))).preview;
  } catch {}
  const candidates = [
    "preview.jpg",
    "preview.png",
    "preview.gif",
    "preview.jpeg",
    "preview.webp",
  ];
  if (
    typeof preview === "string" &&
    path.basename(preview) === preview &&
    /\.(png|jpe?g|gif|webp|bmp)$/i.test(preview)
  )
    candidates.unshift(preview);
  for (const item of candidates) {
    const file = path.join(folder, item);
    try {
      if ((await fs.stat(file)).isFile()) return file;
    } catch {}
  }
}
// Only consult local project metadata and a thumbnail. Never capture the desktop.
function createReader({ app, nativeImage }) {
  const helper = path.join(
    app.isPackaged
      ? process.resourcesPath
      : path.join(__dirname, "../../native"),
    "Desktop.exe",
  );
  const windows = path.join(
    app.getPath("appData"),
    "Microsoft",
    "Windows",
    "Themes",
    "TranscodedWallpaper",
  );
  let cached;
  return async function read(engine) {
    let preview;
    if (engine) {
      try {
        const { stdout } = await execFile(helper, ["wallpaper"], {
          windowsHide: true,
          timeout: 3500,
        });
        if (stdout.trim()) preview = await enginePreview(stdout.trim());
      } catch {}
    }
    for (const file of [preview, windows]) {
      if (!file) continue;
      try {
        const stat = await fs.stat(file);
        if (!stat.isFile() || stat.size > 60000000) continue;
        const key = file + "|" + stat.mtimeMs + "|" + stat.size;
        if (cached?.key === key) return cached;
        let img = nativeImage.createFromBuffer(await fs.readFile(file));
        if (img.isEmpty() && file !== windows)
          img = await nativeImage.createThumbnailFromPath(file, {
            width: 192,
            height: 108,
          });
        if (img.isEmpty()) continue;
        cached = {
          key,
          source: file === windows ? "Windows" : "Wallpaper Engine",
          wall: img
            .resize({ width: 160, height: 90, quality: "good" })
            .toDataURL(),
        };
        return cached;
      } catch {}
    }
    return { key: "", source: "Sem prévia", wall: "" };
  };
}
module.exports = { selected, enginePreview, createReader };
