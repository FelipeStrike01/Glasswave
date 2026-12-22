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
let seam = null,
  mode = "",
  selection = 0,
  focusAudio = "";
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
      radius: seam ? prefs.radius : 27,
      seam,
      density: prefs.density / 100,
      opaque: false,
    },
    seam ? 0.48 : 1,
    -0.5,
    -0.5,
    1,
    colors,
  );
}
function glass() {
  try {
    if (!lens) lens = makeLens($("lens"));
    const texture =
      prefs.palette === "album"
        ? prefs.art
        : prefs.palette === "wall"
          ? prefs.wall
          : "";
    if (texture !== source) {
      source = texture;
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
    if (prefs.palette === "manual") {
      const rgb = prefs.accent
        .slice(1)
        .match(/../g)
        .map((x) => parseInt(x, 16) / 255);
      colors = [...rgb, ...rgb.map((n) => n * 0.56)];
    } else if (!texture) colors = neutral;
    paint();
    main.classList.add("glass");
  } catch {
    main.classList.remove("glass");
  }
}
window.addEventListener("resize", paint);
function image(item) {
  const el = new Image();
  el.alt = "";
  el.onerror = () => {
    el.onerror = null;
    el.src = "app.svg";
  };
  el.src = item.icon || "app.svg";
  return el;
}
function tile(item, op) {
  const b = document.createElement("button"),
    text = document.createElement("span");
  b.title = item.title || item.name;
  b.onclick = () => api.action(op, item.id);
  if (op === "launch") b.dataset.app = item.id;
  if (item.title || (mode === "search" && item.uid)) {
    const name = document.createElement("strong"),
      detail = document.createElement("small");
    name.textContent = item.name;
    detail.textContent = item.title || item.uid;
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
  const browse = mode === "search" || all || query || !shortcuts.length;
  $("subtitle").textContent = query
    ? "Resultados"
    : browse
      ? "Todos os apps"
      : "No Dock";
  $("all").hidden = !!query || !shortcuts.length;
  $("all").textContent = browse ? "‹ Voltar" : "Todos os apps ›";
  const matches = apps
    .filter((a) => clean(a.name + " " + (a.uid || "")).includes(query))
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
  selection = 0;
  highlight();
  if (mode === "search")
    $("subtitle").textContent =
      matches.length + " aplicativo" + (matches.length === 1 ? "" : "s");
}
$("query").oninput = search;
function highlight() {
  const results = $("apps").querySelectorAll("button");
  for (let i = 0; i < results.length; i++)
    results[i].classList.toggle(
      "chosen",
      i === selection && (mode === "search" || !!$("query").value),
    );
  results[selection]?.scrollIntoView({ block: "nearest" });
}
$("query").onkeydown = (e) => {
  const results = $("apps").querySelectorAll("button");
  if (!results.length) return;
  if (e.key === "Enter") {
    e.preventDefault();
    results[selection]?.click();
  }
  if (["ArrowDown", "ArrowUp"].includes(e.key)) {
    e.preventDefault();
    selection =
      (selection + (e.key === "ArrowDown" ? 1 : -1) + results.length) %
      results.length;
    highlight();
  }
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
    mode = data.mode;
    seam = data.seam || null;
    main.dataset.mode = mode;
    const start = mode === "start" || mode === "search";
    prefs = data.prefs;
    shortcuts = data.shortcuts;
    main.style.transformOrigin = start ? "12% 100%" : "80% 100%";
    $("title").textContent = {
      start: "Iniciar",
      tray: "Aplicativos",
      mixer: "Mixer de áudio",
      search: "Spotlight",
    }[mode];
    $("query").placeholder =
      mode === "search" ? "Buscar por aplicativo ou ID" : "Buscar aplicativos";
    $("mixer").hidden = mode !== "mixer";
    main.style.setProperty("--curve", prefs.radius + "px");
    $("start").hidden = !start;
    $("tray").hidden = mode !== "tray";
    all = false;
    $("query").value = "";
    if (start) {
      search();
      $("query").focus();
    } else if (mode === "mixer") {
      focusAudio = data.focusAudio || "";
      $("audioList").textContent = "Carregando canais…";
    } else {
      windows(data.minimized);
      fill("background", [], "tray", "Consultando a bandeja…");
      $("tray").querySelector(".scroll").scrollTop = 0;
    }
    glass();
    enter();
  } else if (kind === "audio" && mode === "mixer") audio(data);
  else if (kind === "seam" && mode === "start") {
    seam = data;
    paint();
  } else if (kind === "album") {
    prefs.art = data;
    glass();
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

function audio(rows) {
  const root = $("audioList");
  if (!rows.length) {
    root.textContent = "Saída de áudio indisponível.";
    return;
  }
  const key = JSON.stringify(rows.map((row) => [row.id, row.key]));
  if (root.dataset.channels !== key || !root.children.length) {
    root.dataset.channels = key;
    root.replaceChildren(
      ...rows.map((row) => {
        const box = document.createElement("div");
        box.className = "channel";
        const label = document.createElement("strong"),
          volume = document.createElement("input"),
          output = document.createElement("output"),
          mute = document.createElement("button");
        label.textContent = row.name;
        volume.type = "range";
        volume.min = 0;
        volume.max = 100;
        volume.setAttribute("aria-label", "Volume de " + row.name);
        const update = () => {
          output.textContent = volume.value + "%";
          volume.style.setProperty("--level", volume.value + "%");
        };
        volume.oninput = () => {
          box.until = performance.now() + 500;
          update();
          api.volume(row.id, +volume.value);
        };
        mute.innerHTML =
          '<svg viewBox="0 0 24 24"><path d="M3 9h4l6-5v16l-6-5H3z"/><path class="sound" d="M16 8q4 4 0 8m3-11q6 7 0 14"/><path class="silent" d="m16 9 6 6m0-6-6 6"/></svg>';
        mute.onclick = () =>
          api.volume(
            row.id,
            mute.getAttribute("aria-pressed") === "true" ? -3 : -2,
          );
        box.append(
          image({ ...row, icon: row.id ? row.icon : "mixer.svg" }),
          label,
          output,
          mute,
          volume,
        );
        box.sync = (r) => {
          if (!(performance.now() < box.until) && !volume.matches(":active")) {
            volume.value = r.level;
            update();
          }
          mute.setAttribute("aria-pressed", String(r.mute));
          mute.setAttribute(
            "aria-label",
            (r.mute ? "Ativar " : "Silenciar ") + r.name,
          );
        };
        if (
          focusAudio &&
          ((row.key && clean(focusAudio).includes(clean(row.key))) ||
            clean(focusAudio) === clean(row.name))
        )
          box.classList.add("selected");
        return box;
      }),
    );
    root.querySelector(".selected")?.scrollIntoView({ block: "nearest" });
  }
  rows.forEach((row, i) => root.children[i].sync(row));
}
