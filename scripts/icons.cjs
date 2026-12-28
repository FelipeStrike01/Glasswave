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
  calendar: "M3 5H21V21H3ZM7 3v4m10-4v4M3 10h18M8 14h1m4 0h1m-6 3h1",
  camera: "M2 7h5l2-3h6l2 3h5v13H2ZM8 13a4 4 0 1 0 8 0 4 4 0 1 0-8 0",
  security: "M12 2 3 6q0 12 9 16 9-4 9-16ZM8 12l3 3 5-6",
  scheduler: "M5 5a10 10 0 1 1-2 11M2 2v6h6m4-2v6l4 2",
  helpdesk:
    "M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M9 9a3 3 0 1 1 4 3q-1 .5-1 2m0 3v.1",
  controlpanel: "M2 4h20v16H2zM2 9h20M8 9v11m4-7h6m-6 3h3",
  backup:
    "M6 18a5 5 0 0 1-1-10 7 7 0 0 1 14 1 5 5 0 0 1-1 9M8 14l4-4 4 4m-4-4v12",
  devices: "M2 4h14v12H2zM9 16v4m-4 0h8m5-11h4v11h-4z",
  recorder:
    "M8 6a4 4 0 1 1 8 0v5a4 4 0 0 1-8 0zM4 10q0 8 8 8t8-8M12 18v4m-4 0h8",
  disk: "M2 14l3-9h14l3 9v5H2ZM2 14h20m-5 2.5h1",
  magnifier: "M3 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0M15 15l7 7M7 10h6m-3-3v6",
  keypad:
    "M2 5h20v14H2ZM6 9h.1m4 0h.1m4 0h.1m4 0h.1M6 12h.1m4 0h.1m4 0h.1m4 0h.1M8 15h8",
  remote: "M2 4h20v14H2ZM8 21h8M7 11h10m-3-3 3 3-3 3",
  maps: "M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3ZM9 2v17m6-14v17",
  notes: "M3 3h18v12l-6 6H3zM15 21v-6h6M7 8h10M7 12h6",
  sos: "M2 13v-2a10 9 0 0 1 20 0v5q0 5-7 5h-2M2 11h4v6H2zM18 11h4v6h-4z",
  mail: "M2 5h20v14H2ZM2 6l10 8 10-8",
  people:
    "M5 8a4 4 0 1 0 8 0 4 4 0 1 0-8 0M2 20q0-6 7-6t7 6M16 4a4 4 0 0 1 0 8m2 3q4 1 4 5",
  registry: "M3 3h6v6H3zM15 15h6v6h-6zM3 15h6v6H3zM16 2l6 3-3 6-6-3Z",
  print: "M6 8V3h12v5M6 17H2V8h20v9h-4M6 13h12v8H6z",
  services: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 17h8m-4-4v8",
  drive: "M2 4h20v16H2ZM7 4v16M17 4v16M10 8h4m-4 4h4m-4 4h4",
  library: "M3 3v18m4-18v18M11 3l7-1 3 18-7 1Z",
  phone: "M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2ZM10 18h4M10 5h4",
  fonts: "M2 20 9 4l7 16M5 14h8m3-5h6m-3 0v11",

  minecraft:
    "M2 7l10-5 10 5v11l-10 5-10-5ZM2 7l10 5 10-5M12 12v11M2 11l4 2v2l3 1v-2l3 1 4-2v2l3-1v-2l3-2",
  explorer: "M2 19V5q0-1 1-1h6l2 3h10q1 0 1 1v11q0 1-1 1H3q-1 0-1-1ZM2 10h20",
  glasswave: "M4 11.4a8.1 8.1 0 0 1 13-5.8M4.6 15.1c5.4 0 4.4-6.1 9.9-6.1H20M7.4 18.6c5.2-.4 4.7-5.8 8.9-5.8H20a8.1 8.1 0 0 1-8 7.3",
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
    ? `<path d="${glyphs[id]}" stroke="${ink}" stroke-width="${id === "glasswave" ? 2.15 : 1.95}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`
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
  "Glasswave · Simple Icons 11.15.0 · https://github.com/simple-icons/simple-icons/tree/11.15.0\nBrand names and marks belong to their owners. See SIMPLE-ICONS-DISCLAIMER.md and the individual sources below.\n\n" +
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
