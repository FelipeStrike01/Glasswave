const root = document.getElementById("widget");
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (cls === "day") n.style.fontFamily = "inherit"; if (text !== undefined) n.textContent = text; return n; };
const fmt = (d, o) => new Intl.DateTimeFormat(data.locale || "pt-BR", o).format(d);
let data = {}, last = "";
const loadedFonts = new Map();
function applyFonts(fonts = {}) {
  for (const name of ["Anurati", "Aquatico"]) {
    const source = fonts[name];
    if (!source || loadedFonts.get(name) === source) continue;
    loadedFonts.set(name, source);
    const face = new FontFace("Mond " + name, `url(${source})`);
    face.load().then((font) => { document.fonts.add(font); }).catch(() => loadedFonts.delete(name));
  }
}
function render() {
  if (!data.kind) return;
  const now = new Date(), kind = data.kind;
  const key = kind === "Analog" ? Math.floor(now.getTime() / 1000)
    : kind === "Mond" || kind === "Glass" ? Math.floor(now.getTime() / 60000)
    : JSON.stringify([kind, now.toDateString(), data.track, data.metrics, data.weather, data.bin, data.apps]);
  if (key === last) return;
  last = key;
  root.replaceChildren(); root.className = kind === "Apps" ? "apps" : kind === "Mond" ? "mond" : kind === "Glass" ? "glass" : kind === "Music" ? "mond-music" : kind === "Weather" ? "mond-weather" : kind === "Recycle" ? "mond-recycle" : "";
  if (kind === "Mond") {
    root.append(
      el("div", "day", fmt(now, { weekday: "long" })),
      el("div", "mond-date", fmt(now, { month: "long", day: "2-digit", year: "numeric" })),
      el("div", "mond-time", fmt(now, { hour: "2-digit", minute: "2-digit", hour12: !data.mond24 })),
    );
  } else if (kind === "Glass") {
    root.append(el("div", "label", fmt(now, { weekday: "long" })), el("div", "time", fmt(now, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })));
  } else if (kind === "Analog") {
    const dial = el("div", "dial");
    for (let i = 0; i < 12; i++) { const tick = el("i", "tick"); tick.style.transform = `rotate(${i * 30}deg)`; dial.append(tick); }
    for (const [cls, angle] of [["hour", now.getHours() * 30 + now.getMinutes() / 2], ["", now.getMinutes() * 6 + now.getSeconds() / 10], ["second", now.getSeconds() * 6]]) {
      const hand = el("i", "hand " + cls); hand.style.transform = `translateX(-50%) rotate(${angle}deg)`; dial.append(hand);
    }
    root.append(dial);
  } else if (kind === "Calendar") {
    root.append(el("div", "month", fmt(now, { month: "long", year: "numeric" })));
    const grid = el("div", "grid");
    for (let i = 0; i < 7; i++) grid.append(el("span", "sub", fmt(new Date(2023, 0, 1 + i), { weekday: "short" }).slice(0, 1).toUpperCase()));
    const first = new Date(now.getFullYear(), now.getMonth(), 1).getDay();
    for (let i = 0; i < first; i++) grid.append(el("span"));
    const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    for (let i = 1; i <= days; i++) grid.append(el("span", i === now.getDate() ? "today" : "", i));
    root.append(grid);
  } else if (kind === "Music") {
    const t = data.track || {};
    root.append(el("div", "song-name", t.title ? t.title + " - " + t.artist : "Sem reprodução"));
    if (t.art && /^data:image\/(png|jpeg|webp|bmp);base64,/i.test(t.art)) { const img = el("img", "cover"); img.src = t.art; root.append(img); }
    const clock = (n) => `${String(Math.floor(Math.max(0, n) / 60)).padStart(2, "0")}:${String(Math.floor(Math.max(0, n) % 60)).padStart(2, "0")}`;
    root.append(el("span", "song-time elapsed", clock(t.position || 0)), el("span", "song-time remaining", "-" + clock((t.duration || 0) - (t.position || 0))));
    const progress = el("div", "progress"), fill = el("i");
    fill.style.width = (t.duration ? Math.min(100, 100 * t.position / t.duration) : 0) + "%";
    progress.append(fill); root.append(progress);
    const controls = el("div", "song-controls");
    for (const [label, cmd] of [["‹", "prev"], [t.playing ? "Ⅱ" : "▶", "toggle"], ["›", "next"]]) {
      const b = el("button", "", label); b.onclick = () => window.desktop.send("control", cmd); controls.append(b);
    }
    root.append(controls);
  } else if (kind === "System") {
    root.append(el("div", "label", "Memória em uso"), el("div", "metric", (data.metrics?.memory ?? "—") + "%"), el("div", "sub", "Ligado há " + (data.metrics?.hours ?? 0) + " h"));
  } else if (kind === "Weather") {
    const w = data.weather || {};
    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.setAttribute("viewBox", "0 0 48 48"); icon.classList.add("weather-icon");
    const shape = document.createElementNS(icon.namespaceURI, "path");
    shape.setAttribute("fill", "none"); shape.setAttribute("stroke", "currentColor"); shape.setAttribute("stroke-width", "2.5");
    shape.setAttribute("stroke-linecap", "round");
    shape.setAttribute("d", w.code === 0 ? "M24 13a11 11 0 1 0 0 22 11 11 0 0 0 0-22ZM24 3v5m0 32v5M3 24h5m32 0h5M9 9l4 4m22 22 4 4M9 39l4-4m22-22 4-4" : "M12 33a8 8 0 1 1 1-16 12 12 0 0 1 23 5 6 6 0 0 1-1 12H12Z" + (w.code >= 51 ? "M15 38l-2 5m12-5-2 5m12-5-2 5" : ""));
    icon.append(shape); root.append(icon);
    root.append(el("div", "weather-city", w.city || "Clima"), el("div", "weather-temp", w.temp != null ? w.temp + " °C" : "Sem dados"), el("div", "weather-wind", w.wind != null ? "Vento " + Math.round(w.wind) + " km/h" : ""));
  } else if (kind === "Recycle") {
    root.append(el("div", "bin-name", "Lixeira"), el("div", "bin-info", `${data.bin?.count || 0} arquivos`), el("div", "bin-info", `${((data.bin?.size || 0) / 1048576).toFixed(1)} MB`));
  } else if (kind === "Apps") {
    const apps = Array.isArray(data.apps) ? data.apps.slice(0, 6) : [];
    for (const app of apps) {
      if (!app || typeof app.id !== "string") continue;
      const button = el("button", "desktop-app", ""); button.type = "button"; button.title = app.name;
      const image = el("img", "desktop-app-icon"); image.alt = ""; image.src = typeof app.icon === "string" ? app.icon : "";
      image.onerror = () => { image.onerror = null; image.src = data.fallbackIcon || ""; };
      button.append(image, el("span", "desktop-app-name", app.name));
      button.addEventListener("click", () => window.desktop.send("launch-app", app.id)); root.append(button);
    }
    if (!apps.length) root.append(el("div", "desktop-app-empty", "Configure atalhos em Preferências → Widgets"));
  }
}
window.desktop.listen((next) => {
  data = next; document.body.dataset.color = next.color;
  applyFonts(next.fonts);
  document.body.style.setProperty("--accent", next.accent);
  document.body.style.fontFamily = next.font === "mono" ? "Consolas, monospace" : next.font === "normal" ? "Segoe UI, sans-serif" : "Segoe UI Light, Segoe UI, sans-serif";
  root.style.width = 100 / next.scale + "%"; root.style.height = 100 / next.scale + "%";
  root.style.transformOrigin = "top left"; root.style.transform = `scale(${next.scale})`;
  document.body.classList.toggle("locked", next.locked); last = ""; render();
});
root.addEventListener("dblclick", () => {
  if (data.kind === "Recycle") window.desktop.send("open-bin");
  if (data.kind === "Mond") window.desktop.send("menu");
});
let wheelTimer, wheelDirection;
root.addEventListener("wheel", (e) => {
  if (data.kind !== "Mond" || data.locked || !e.deltaY) return;
  e.preventDefault(); wheelDirection = e.deltaY < 0 ? 1 : -1;
  clearTimeout(wheelTimer);
  wheelTimer = setTimeout(() => window.desktop.send("scale", wheelDirection), 150);
}, { passive: false });
setInterval(render, 1000);
root.addEventListener("contextmenu", (e) => { e.preventDefault(); window.desktop.send("menu"); });
let pointer = null;
root.addEventListener("pointerdown", (e) => {
  if (e.button !== 0 || data.locked || e.target.closest("button")) return;
  pointer = e.pointerId; root.setPointerCapture(pointer); window.desktop.send("drag", "start");
});
root.addEventListener("pointermove", (e) => { if (pointer === e.pointerId) window.desktop.send("drag", "move"); });
function finish(e) { if (pointer === e.pointerId) { pointer = null; window.desktop.send("drag", "end"); } }
root.addEventListener("pointerup", finish); root.addEventListener("lostpointercapture", finish);
