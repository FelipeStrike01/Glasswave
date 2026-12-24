const root = document.getElementById("widget");
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (cls === "day") n.style.fontFamily = "inherit"; if (text !== undefined) n.textContent = text; return n; };
const fmt = (d, o) => new Intl.DateTimeFormat(data.locale || "pt-BR", o).format(d);
let data = {}, last = "";
function render() {
  if (!data.kind) return;
  const now = new Date(), kind = data.kind;
  const key = kind === "Analog" || kind === "Mond" || kind === "Glass" ? now.getTime() >> 10 : JSON.stringify([kind, now.toDateString(), data.track, data.metrics, data.weather]);
  if (key === last) return;
  last = key;
  root.replaceChildren(); root.className = kind === "Glass" ? "glass" : kind === "Music" ? "music" : "";
  if (kind === "Mond") {
    root.append(el("div", "day", fmt(now, { weekday: "long" })), el("div", "rule"));
    const row = el("div", "row");
    row.append(el("span", "time", fmt(now, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })), el("span", "sub", fmt(now, { day: "numeric", month: "short", year: "numeric" })));
    root.append(row);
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
    if (t.art && /^data:image\/(png|jpeg|webp|bmp);base64,/i.test(t.art)) { const img = el("img"); img.src = t.art; root.append(img); }
    const content = el("div", "content");
    content.append(el("div", "title", t.title || "Sem reprodução"), el("div", "sub", t.artist || "Tocando agora"));
    const controls = el("div", "controls");
    for (const [label, cmd] of [["‹", "prev"], [t.playing ? "Ⅱ" : "▶", "toggle"], ["›", "next"]]) {
      const b = el("button", "", label); b.onclick = () => window.desktop.send("control", cmd); controls.append(b);
    }
    content.append(controls); root.append(content);
  } else if (kind === "System") {
    root.append(el("div", "label", "Memória em uso"), el("div", "metric", (data.metrics?.memory ?? "—") + "%"), el("div", "sub", "Ligado há " + (data.metrics?.hours ?? 0) + " h"));
  } else if (kind === "Weather") {
    root.append(el("div", "label", data.weather?.city || "Clima"), el("div", "metric", data.weather?.temp != null ? data.weather.temp + " °C" : "—"), el("div", "sub", data.weather?.temp != null ? "Temperatura atual" : "Sem dados disponíveis"));
  }
}
window.desktop.listen((next) => {
  data = next; document.body.dataset.color = next.color;
  document.body.style.setProperty("--accent", next.accent);
  document.body.style.fontFamily = next.font === "mono" ? "Consolas, monospace" : next.font === "normal" ? "Segoe UI, sans-serif" : "Segoe UI Light, Segoe UI, sans-serif";
  root.style.width = 100 / next.scale + "%"; root.style.height = 100 / next.scale + "%";
  root.style.transformOrigin = "top left"; root.style.transform = `scale(${next.scale})`;
  document.body.classList.toggle("locked", next.locked); last = ""; render();
});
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
