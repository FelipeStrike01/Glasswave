const fs = require("node:fs"),
  path = require("node:path");
const icons = new Map(
  Object.values(require("simple-icons")).map((i) => [i.slug, i]),
);
const dir = path.join(__dirname, "../src/icons");
const lines = fs
  .readFileSync(path.join(__dirname, "apps.txt"), "utf8")
  .trim()
  .split(/\r?\n/);
const glyphs = {
  minecraft:
    "M2 7l10-5 10 5v11l-10 5-10-5ZM2 7l10 5 10-5M12 12v11M2 11l4 2v2l3 1v-2l3 1 4-2v2l3-1v-2l3-2",
  explorer: "M2 19V5q0-1 1-1h6l2 3h10q1 0 1 1v11q0 1-1 1H3q-1 0-1-1ZM2 10h20",
  glasswave: "M2 10v4m5-9v14m5-17v20m5-15v10m5-8v6",
  notepad:
    "M4 5q0-2 2-2h12q2 0 2 2v15q0 2-2 2H6q-2 0-2-2ZM8 1v4m4-4v4m4-4v4M8 10h8m-8 4h8m-8 4h5",
  calculator:
    "M4 4q0-2 2-2h12q2 0 2 2v16q0 2-2 2H6q-2 0-2-2ZM8 6h8M8 10h.1m4 0h.1m4 0h.1M8 14h.1m4 0h.1m4 0v4M8 18h.1m4 0h.1",
  photos:
    "M2 6Q2 3 5 3h14q3 0 3 3v12q0 3-3 3H5q-3 0-3-3ZM3 18l6-7 5 6 4-5 4 5M15 8a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0",
  settings:
    "M2 6h4m6 0h10M2 12h11m6 0h3M2 18h4m6 0h10M6 6a3 3 0 1 0 6 0 3 3 0 1 0-6 0m7 6a3 3 0 1 0 6 0 3 3 0 1 0-6 0m-7 6a3 3 0 1 0 6 0 3 3 0 1 0-6 0",
  snipping:
    "M3 6a3 3 0 1 0 6 0 3 3 0 1 0-6 0M3 18a3 3 0 1 0 6 0 3 3 0 1 0-6 0M8 8l13 12M8 16L21 4",
  paint: "M11 14Q13 9 21 2q2-1 1 1-6 10-9 13M12 16q1 7-10 5c5-1 1-8 8-7Z",
  clock: "M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M12 6v7l5 2",
  monitor:
    "M2 19v-14q0-2 2-2h16q2 0 2 2v14q0 2-2 2H4q-2 0-2-2ZM6 16l4-8 4 7 4-5",
  wallpaper:
    "M2 6q0-2 2-2h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2ZM9 22h6m-3-4v4M6 13l4-5 4 5 2-3 2 3",
  deezer: "M2 12v3m4-6v9m4-12v15m4-12v12m4-16v13m4-15v12",
  abletonlive: "M2 5v14M5 5v14M8 5v14m3 0V5m3 0h8m-8 4.66h8m-8 4.67h8M14 19h8",
  flstudio:
    "M14 7C5 5 5 17 10 22c5-2 13-13 4-15ZM14 7q0-7 8-4-1 3-8 4ZM14 7Q11 1 5 4q3 4 9 3Z",
};
function tile(id, dark) {
  const brand = icons.get(id);
  const ink = dark ? "#f9fafd" : "#1d1e24";
  const shape = glyphs[id]
    ? `<path d="${glyphs[id]}" stroke="${ink}" stroke-width="${id === "glasswave" ? 2.8 : 1.95}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`
    : `<path fill="${ink}" d="${brand.path}"/>`;
  const size = ["amd", "primevideo", "vmware", "zoom", "soundcloud"].includes(
    id,
  )
    ? 73
    : [
          "spotify",
          "googlechrome",
          "steam",
          "openai",
          "firefoxbrowser",
          "obsstudio",
          "github",
          "microsoftedge",
        ].includes(id)
      ? 65
      : 60;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 100 100">
<defs><linearGradient id="g" x2=".2" y2="1"><stop stop-color="${dark ? "#404148" : "#fff"}"/><stop offset="1" stop-color="${dark ? "#101115" : "#dedfe5"}"/></linearGradient>
<linearGradient id="r" x2=".4" y2="1"><stop stop-color="#fff" stop-opacity="${dark ? ".42" : ".97"}"/><stop offset="1" stop-color="${dark ? "#888a96" : "#c5c6cd"}" stop-opacity=".43"/></linearGradient></defs>
<path d="M50 1C72 1 83 1 91 9S99 28 99 50 99 83 91 91 72 99 50 99 17 99 9 91 1 72 1 50 1 17 9 9 28 1 50 1Z" fill="url(#g)" stroke="url(#r)" stroke-width="1.6"/>
<g transform="translate(${(100 - size) / 2} ${(100 - size) / 2}) scale(${size / 24})">${shape}</g></svg>\n`;
}
const apps = [],
  sources = [];
let category;
for (const theme of ["dark", "white"])
  fs.mkdirSync(path.join(dir, theme), { recursive: true });
for (const row of lines) {
  if (row.startsWith("# ")) {
    category = row.slice(2);
    continue;
  }
  const [id, name, exe, aliases] = row.split("|");
  if (!/^[a-z0-9]+$/.test(id) || apps.some((a) => a.id === id)) throw Error(id);
  apps.push({
    id,
    name,
    category,
    exe: exe.split(","),
    aliases: aliases?.split(",") || [],
  });
  if (!glyphs[id]) {
    const brand = icons.get(id);
    sources.push(
      [
        brand.title,
        brand.source,
        brand.license?.url || brand.license?.type || "",
        brand.guidelines || "",
      ]
        .filter(Boolean)
        .join(" · "),
    );
  }
  for (const theme of ["dark", "white"])
    fs.writeFileSync(
      path.join(dir, theme, id + ".svg"),
      tile(id, theme === "dark"),
    );
}
fs.writeFileSync(
  path.join(dir, "catalog.json"),
  JSON.stringify(apps, null, 2) + "\n",
);
fs.writeFileSync(
  path.join(dir, "SOURCES.txt"),
  "Glasswave · Simple Icons 11.15.0 · https://github.com/simple-icons/simple-icons/tree/11.15.0\nBrand names and marks belong to their owners. See DISCLAIMER.md and the individual sources below.\n\n" +
    sources.join("\n") +
    "\n",
);
for (const file of ["DISCLAIMER.md", "LICENSE.md"])
  fs.writeFileSync(
    path.join(dir, "SIMPLE-ICONS-" + file),
    fs
      .readFileSync(
        path.join(__dirname, "../node_modules/simple-icons", file),
        "utf8",
      )
      .trimEnd() + "\n",
  );
console.log(apps.length + " apps, " + 2 * apps.length + " SVG");
