const $ = (id) => document.getElementById(id),
  q = (s) => document.querySelector(s);
const api = window.settings;
const glyphs = [
  "M4 6h16q2 0 2 2v8q0 2-2 2H4q-2 0-2-2V8q0-2 2-2ZM7 12v.1M12 12v.1M17 12v.1",
  "M12 2a10 10 0 1 0 .01 20A10 10 0 0 0 12 2Zm0 4v12m3-10v8",
  "M9 17V6l12-3v12M9 17a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0Zm12-2a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0Z",
  "M4 4h16q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V6q0-2 2-2ZM12 17v4m-4 0h8",
  "M5 3v11m0 4v3M12 3v3m0 4v11M19 3v8m0 4v6M3 16a2 2 0 1 0 4 0 2 2 0 1 0-4 0ZM10 8a2 2 0 1 0 4 0 2 2 0 1 0-4 0ZM17 13a2 2 0 1 0 4 0 2 2 0 1 0-4 0Z",
  "M3 12h3l3-9 5 18 3-9h4",
  "M2 6l10 8 10-8M2 6h20v13H2Z",
];
const icon = (i) =>
  '<svg viewBox="0 0 24 24"><path d="' + glyphs[i] + '"/></svg>';
const presets = [
  { height: 48, gap: 5, zoom: 40, spacing: 10 },
  { height: 58, gap: 8, zoom: 72, spacing: 12 },
  { height: 70, gap: 13, zoom: 85, spacing: 15 },
];
let data,
  section = 0,
  timer;
function preview() {
  const c = data.config,
    el = $("mock");
  $("preview").hidden = section > 1 || !!$("query").value;
  q(".art").style.backgroundImage = data.wall ? 'url("' + data.wall + '")' : "";
  el.style.setProperty("--size", c.height - 18 + "px");
  el.style.setProperty("--zoom", 1 + c.zoom / 100);
  el.style.gap = c.spacing + "px";
  el.style.height = c.height + "px";
  el.style.borderRadius = c.radius + "px";
  el.style.backgroundColor =
    (c.palette === "manual" ? c.accent : "#253044") +
    Math.round(c.density * 2.55).toString(16);
  document.querySelectorAll("#styles button").forEach((b, i) =>
    b.classList.toggle(
      "active",
      Object.keys(presets[i]).every((k) => c[k] === presets[i][k]),
    ),
  );
}
async function execute(op, v, redraw = true) {
  try {
    data = await api.call(op, v);
    if (redraw) draw();
    else preview();
    $("saved").textContent =
      data.warning ||
      (op === "read" ? "" : op === "export" ? "" : "Salvo neste PC");
    clearTimeout(timer);
    timer = setTimeout(
      () => ($("saved").textContent = data.warning || ""),
      2300,
    );
  } catch {
    $("saved").textContent = "Não foi possível aplicar o ajuste";
  }
}
function field([key, name, desc, def, opts, max, unit]) {
  const row = document.createElement("label");
  row.className = "field";
  row.innerHTML =
    "<div><strong></strong><small></small></div><div class='control'></div>";
  row.querySelector("strong").textContent = name;
  row.querySelector("small").textContent = desc;
  const target = row.lastChild;
  const v = data.config[key];
  const select = typeof opts === "object" || opts === "sources";
  const el = document.createElement(select ? "select" : "input");
  target.append(el);
  if (select) {
    const values =
      opts === "sources"
        ? {
            auto: "Automático",
            ...Object.fromEntries(
              data.sources.map((a) => [
                a.id,
                a.name + (a.playing ? "  •" : ""),
              ]),
            ),
          }
        : opts;
    if (!Object.hasOwn(values, v)) values[v] = "Sem sessão ativa";
    for (const [value, text] of Object.entries(values))
      el.add(new Option(text, value));
    el.value = v;
  } else if (typeof def === "boolean") {
    el.type = "checkbox";
    el.checked = v;
  } else if (opts === "color") {
    el.type = "color";
    el.value = v;
  } else {
    el.type = "range";
    el.min = opts;
    el.max = max;
    el.value = v;
    const out = document.createElement("output");
    out.textContent = v + " " + unit;
    target.append(out);
    el.oninput = () => {
      out.textContent = el.value + " " + unit;
      data.config[key] = +el.value;
      preview();
    };
  }
  el.id = "set-" + key;
  el.onchange = () =>
    execute(
      "set",
      {
        [key]:
          el.type === "checkbox"
            ? el.checked
            : el.type === "range"
              ? +el.value
              : el.value,
      },
      false,
    );
  return row;
}
const simplify = (s) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
function draw() {
  const search = simplify($("query").value.trim());
  q("h1").textContent = search ? "Resultados" : data.groups[section][0];
  q("nav").replaceChildren();
  $("content").replaceChildren();
  $("extra").replaceChildren();
  data.groups.forEach(([name, rows], i) => {
    const b = document.createElement("button");
    b.innerHTML = icon(i) + name;
    b.classList.toggle("active", !search && section === i);
    b.onclick = () => {
      section = i;
      $("query").value = "";
      draw();
      q("main").scrollTop = 0;
    };
    q("nav").append(b);
    const list = search
      ? rows.filter((r) => simplify(r[1] + r[2]).includes(search))
      : section === i
        ? rows
        : [];
    if (list.length) {
      const box = document.createElement("div");
      box.className = "box";
      box.append(...list.map(field));
      $("content").append(box);
    }
  });
  if (!$("content").children.length)
    $("content").textContent = "Nenhum ajuste encontrado.";
  if (!search && section === 2) {
    const b = document.createElement("button");
    b.textContent = data.until
      ? "Cancelar pausa programada"
      : "Iniciar pausa programada";
    b.onclick = () => execute("sleep");
    $("extra").append(b);
  }
  $("hint").textContent = search
    ? ""
    : [
        "Ctrl + Alt + Shift + D alterna entre o Dock e a barra do Windows.",
        "A paleta acompanha o papel de parede do monitor principal.",
        (data.current || "Sem sessão") +
          " · " +
          data.device.name +
          (data.until
            ? " · Pausa às " + new Date(data.until).toLocaleTimeString()
            : ""),
        "Use a Central de Controle para ligar o filtro e iniciar uma sessão de foco.",
        "Ctrl + Alt + Shift + G abre estas preferências.",
      ][section];
  $("version").textContent = "Glasswave  " + data.version;
  preview();
}
$("mock").innerHTML = ["#e58155", "#655edb", "#28a09e", "#3087ee", "#c34a77"]
  .map(
    (c, i) =>
      '<i style="background:linear-gradient(150deg,' +
      c +
      ", " +
      c +
      '99)">' +
      icon([6, 2, 5, 3, 4][i]) +
      "</i>",
  )
  .join("");
document
  .querySelectorAll("#styles button")
  .forEach((b, i) => (b.onclick = () => execute("set", presets[i])));
$("query").oninput = draw;
for (const op of ["import", "export"]) $(op).onclick = () => execute(op);
$("reset").onclick = () => q("dialog").showModal();
q("dialog").onclose = () => {
  if (q("dialog").returnValue === "reset") execute("reset");
};
api.listen((v) => {
  const refresh =
    !data ||
    JSON.stringify(v.config) !== JSON.stringify(data.config) ||
    (section === 2 &&
      JSON.stringify(data.sources) !== JSON.stringify(v.sources));
  data = v;
  if (refresh && !document.activeElement?.id.startsWith("set-")) draw();
  else preview();
});
execute("read");
