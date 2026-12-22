const path = require("node:path");
const catalog = require("./catalog.json");
const executables = new Map(),
  labels = new Map();
for (const app of catalog) {
  for (const exe of app.exe) executables.set(exe, app);
  for (const label of [app.name, ...app.aliases])
    labels.set(label.toLowerCase(), app);
}
function identify(file, label) {
  const exe = path.win32
    .basename(file || "")
    .toLowerCase()
    .replace(/\.exe$/, "");
  if (!exe || exe === "applicationframehost")
    return labels.get(label?.trim().toLowerCase());
  if (exe === "firefox" && /[\\/]tor browser[\\/]/i.test(file))
    return executables.get("torbrowser");
  if (/^godot_v\d/.test(exe)) return executables.get("godot");
  if (/^ableton live \d+ /.test(exe))
    return executables.get("ableton live 12 suite");
  if (exe === "javaw" && /^Minecraft (\d|\*)/.test(label))
    return executables.get("minecraft");
  return executables.get(exe);
}
function themedIcon(file, label, theme) {
  if (!["dark", "white"].includes(theme)) return null;
  const app = identify(file, label);
  return app ? "../icons/" + theme + "/" + app.id + ".svg" : null;
}
module.exports = { catalog, identify, themedIcon };
