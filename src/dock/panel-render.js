const $ = (id) => document.getElementById(id);
const main = document.querySelector("main"),
  api = window.panels;
let all = false,
  apps = [],
  shortcuts = [],
  lens,
  prefs = {},
  colors = neutral,
  source = "",
  frame;
const spring = new Spring(0, 0.29);
function enter() {
  cancelAnimationFrame(frame);
  let last = performance.now();
  spring.value =
    prefs.motion || matchMedia("(prefers-reduced-motion: reduce)").matches
      ? 1
      : 0;
  spring.velocity = 0;
  spring.target = 1;
  function draw(now) {
    const value = spring.step(Math.min(0.05, (now - last) / 1000));
    last = now;
    main.style.transform =
      "translateY(" +
      (1 - value) * 9 +
      "px) scale(" +
      (0.955 + 0.045 * value) +
      ")";
    main.style.opacity = 0.52 + 0.48 * value;
    if (spring.moving) frame = requestAnimationFrame(draw);
  }
  draw(last);
}
function paint() {
  if (!lens) return;
  lens.resize(innerWidth, innerHeight);
  lens.draw(
    {
      x: 0,
      y: 0,
      width: innerWidth,
      height: innerHeight,
      radius: 27,
      density: Math.max(0.74, prefs.density / 100),
      opaque: false,
    },
    1,
    -0.4,
    -0.5,
    1,
    colors,
  );
}
function glass() {
  try {
    if (!lens) lens = makeLens($("lens"));
    if (prefs.wall !== source) {
      source = prefs.wall;
      if (source) {
        const img = new Image(),
          last = source;
        img.onload = () => {
          if (last === source) {
            lens.art(img);
            colors = extractPalette(img);
            paint();
          }
        };
        img.src = source;
      } else {
        lens.art(null);
        colors = neutral;
      }
    }
    paint();
    main.classList.add("glass");
  } catch {
    main.classList.remove("glass");
  }
}
window.addEventListener("resize", paint);
function image(item) {
  const el = document.createElement(item.icon ? "img" : "span");
  if (item.icon) {
    el.alt = "";
    el.src = item.icon;
  } else {
    el.className = "initial";
    el.textContent = item.name.slice(0, 1).toUpperCase();
  }
  return el;
}
function tile(item, op) {
  const b = document.createElement("button"),
    text = document.createElement("span");
  b.title = item.title || item.name;
  b.onclick = () => api.action(op, item.id);
  if (op === "launch") b.dataset.app = item.id;
  if (item.title) {
    const name = document.createElement("strong"),
      detail = document.createElement("small");
    name.textContent = item.name;
    detail.textContent = item.title;
    text.append(name, detail);
  } else
    text.textContent =
      item.name === "Explorador de Arquivos" ? "Explorador" : item.name;
  b.append(image(item), text);
  return b;
}
function fill(target, items, op, empty) {
  const el = $(target);
  el.replaceChildren(...items.map((item) => tile(item, op)));
  if (!items.length) {
    const p = document.createElement("p");
    p.textContent = empty;
    el.append(p);
  }
}
const clean = (value) =>
  value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
function search() {
  const query = clean($("query").value.trim());
  const browse = all || query || !shortcuts.length;
  $("subtitle").textContent = query
    ? "Resultados"
    : browse
      ? "Todos os apps"
      : "No Dock";
  $("all").hidden = !!query || !shortcuts.length;
  $("all").textContent = browse ? "‹ Voltar" : "Todos os apps ›";
  const matches = apps
    .filter((a) => clean(a.name).includes(query))
    .sort(
      (a, b) =>
        Number(clean(b.name).startsWith(query)) -
          Number(clean(a.name).startsWith(query)) ||
        a.name.localeCompare(b.name, "pt-BR"),
    );
  fill(
    "apps",
    browse ? matches : shortcuts,
    browse ? "launch" : "shortcut",
    apps.length
      ? "Nenhum aplicativo encontrado."
      : "Lendo os aplicativos do Windows…",
  );
  if (!browse && apps.length) {
    const common = [
      "calculadora",
      "bloco de notas",
      "fotos",
      "paint",
      "ferramenta de captura",
      "configuracoes",
      "relogio",
      "terminal",
      "microsoft store",
      "microsoft edge",
      "camera",
      "calendario",
      "word",
      "excel",
      "calculador",
      "calculator",
      "notepad",
      "photos",
      "snipping tool",
      "settings",
      "clock",
    ];
    const names = new Set(shortcuts.map((item) => clean(item.name)));
    const suggested = common
      .map((name) => apps.find((a) => clean(a.name) === name))
      .filter((a) => a && !names.has(clean(a.name)));
    const icons = new Set(shortcuts.map((item) => item.icon).filter(Boolean));
    for (const a of apps) {
      if (suggested.length >= 10) break;
      if (
        !a.icon?.endsWith(".svg") ||
        icons.has(a.icon) ||
        suggested.includes(a) ||
        names.has(clean(a.name))
      )
        continue;
      suggested.push(a);
    }
    if (suggested.length) {
      const h = document.createElement("h2");
      h.textContent = "Acesso rápido";
      $("apps").append(
        h,
        ...suggested.slice(0, 10).map((a) => tile(a, "launch")),
      );
    }
  }
  $("apps").scrollTop = 0;
}
$("query").oninput = search;
$("query").onkeydown = (e) => {
  if (e.key === "Enter") $("apps").querySelector("button")?.click();
};
$("all").onclick = () => {
  all = !all;
  search();
  $("query").focus();
};
$("close").onclick = () => api.action("close");
for (const button of document.querySelectorAll("[data-op]"))
  button.onclick = () => api.action(button.dataset.op);
document.onkeydown = (e) => {
  if (e.key === "Escape") api.action("close");
};
function windows(items) {
  fill("windows", items, "restore", "Nenhuma janela minimizada.");
}
api.listen((kind, data) => {
  if (kind === "open") {
    const start = data.mode === "start";
    prefs = data.prefs;
    shortcuts = data.shortcuts;
    main.style.transformOrigin = start ? "12% 100%" : "80% 100%";
    $("title").textContent = start ? "Iniciar" : "Aplicativos";
    $("start").hidden = !start;
    $("tray").hidden = start;
    all = false;
    $("query").value = "";
    if (start) {
      search();
      $("query").focus();
    } else {
      windows(data.minimized);
      fill("background", [], "tray", "Consultando a bandeja…");
      $("tray").querySelector(".scroll").scrollTop = 0;
    }
    glass();
    enter();
  } else if (kind === "apps") {
    apps = data;
    search();
  } else if (kind === "icon") {
    if (!apps[data.id]) return;
    apps[data.id].icon = data.icon;
    const el = document.querySelector('[data-app="' + data.id + '"]');
    if (el) el.firstChild.replaceWith(image(apps[data.id]));
  } else if (kind === "tray")
    fill(
      "background",
      data,
      "tray",
      "Consulte os ícones na bandeja do Windows.",
    );
  else if (kind === "minimized") windows(data);
});
