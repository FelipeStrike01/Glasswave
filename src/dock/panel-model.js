const { catalog, identify } = require("../icons");
const normalize = (s) =>
  s
    .toLowerCase()
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
const labels = catalog
  .flatMap((app) =>
    [app.name, ...app.aliases, ...app.exe].map((name) => [
      normalize(name),
      app.id,
    ]),
  )
  .filter(([name]) => name.length >= 4)
  .sort(([a], [b]) => b.length - a.length);
function symbol(name, theme) {
  if (theme !== "dark" && theme !== "white") return null;
  const label = normalize(name);
  const id =
    identify("", name)?.id ||
    labels.find(
      ([n]) =>
        label === n || label.startsWith(n + " ") || label.endsWith(" " + n),
    )?.[1];
  return id ? "../icons/" + theme + "/" + id + ".svg" : null;
}
function appId(item) {
  const raw = item.appId || item.key;
  if (raw && raw.length < 220 && !/[\\/:\r\n]/.test(raw)) return raw;
  // Do not put local file paths into exported profiles.
  const path = require("node:path").win32;
  const base = path.basename(item.key).replace(/\.exe$/i, "");
  return (
    base +
    "." +
    require("node:crypto")
      .createHash("sha256")
      .update(item.key.toLowerCase())
      .digest("hex")
      .slice(0, 8)
  );
}
function geometry(screen, layout, bounds, start) {
  const width = Math.min(
    start ? Math.max(448, layout.base) : 376,
    screen.width - 20,
  );
  const bottom =
    screen.y + screen.height - layout.bottom - layout.bar - (start ? 0 : 9);
  const height = Math.min(start ? 512 : 425, bottom - screen.y - 10);
  const left = bounds.x + layout.margin;
  const x = start
    ? left + Math.round((layout.base - width) / 2)
    : left + layout.base - layout.player - width;
  return {
    width,
    height,
    x: Math.round(
      Math.max(
        screen.x + 10,
        Math.min(x, screen.x + screen.width - width - 10),
      ),
    ),
    y: bottom - height,
  };
}
module.exports = { symbol, geometry, normalize, appId };
