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
function geometry(screen, layout, bounds, start) {
  const width = Math.min(start ? 506 : 370, screen.width - 20);
  const bottom = screen.y + screen.height - layout.bottom - layout.bar - 13;
  const height = Math.min(start ? 526 : 397, bottom - screen.y - 10);
  const left = bounds.x + layout.margin;
  const x = start ? left : left + layout.base - layout.player - width;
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
module.exports = { symbol, geometry, normalize };
