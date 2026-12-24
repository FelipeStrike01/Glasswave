const fs = require("node:fs");
const { Resvg } = require("@resvg/resvg-js");
const mark = fs.readFileSync("src/brand/glasswave.svg", "utf8");
const save = (file, source, width) =>
  fs.writeFileSync(
    file,
    new Resvg(source, { fitTo: { mode: "width", value: width } })
      .render()
      .asPng(),
  );
save("build/icon.png", mark, 512);
fs.mkdirSync("build/presence", { recursive: true });
for (const [id, ink] of Object.entries(require("../src/brand/colors.json"))) {
  const badge = mark.replace("url(#silk)", ink).replace('rx="128"', 'rx="252"');
  save("build/presence/gw_" + id + ".png", badge, 512);
}
save("build/presence/glasswave.png", mark, 512);
