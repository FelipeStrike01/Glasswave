let prefs = { speed: 100, remain: true, focus: 25 };
const $ = (id) => document.getElementById(id);
const clamp = (n, min = 0, max = 1) => Math.min(max, Math.max(min, n));
const smooth = (a, b, t) => {
  const x = clamp((t - a) / (b - a));
  return x * x * (3 - 2 * x);
};
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const opaque = matchMedia(
  "(prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active)",
);
const motion = {
  panel: new Spring(0, Spring.response.islandPanel),
  details: new Spring(0, Spring.response.islandDetails),
  full: new Spring(0, Spring.response.islandFull),
  line: new Spring(1, Spring.response.islandLine),
  lightX: new Spring(-0.45, Spring.response.islandLight),
  lightY: new Spring(-0.55, Spring.response.islandLight),
};
let minimized = true,
  open = false,
  frame = 0,
  last = 0,
  lens,
  lastRect = "";
let cardScale = 1;
function resizeCard() {
  cardScale = Math.min(1, innerWidth / 420, innerHeight / 592);
  $("card").style.transformOrigin = "0 0";
  $("card").style.transform = `scale(${cardScale})`;
  lastRect = "";
  draw();
}
let current = { connected: false },
  pending = null,
  timer,
  scrub = false,
  seekUntil = 0,
  textureSource = null;
let startPosition = 0,
  stamp = 0;
function initLens() {
  try {
    lens = makeLens($("lens"));
    if (textureSource) lens.art(textureSource);
    document.body.classList.remove("fallback");
  } catch (err) {
    lens = null;
    document.body.classList.add("fallback");
    console.error(err);
  }
}
$("lens").onwebglcontextlost = (e) => {
  e.preventDefault();
  lens = null;
  document.body.classList.add("fallback");
};
$("lens").onwebglcontextrestored = () => {
  initLens();
  draw();
};
initLens();
const carousel = createCarousel();
motion.track = carousel.spring;
const center = createCenter();
const set = (el, x, y, s = 1) => {
  el.style.transform =
    "translate3d(" + x + "px," + y + "px,0) scale(" + s + ")";
};
function draw() {
  const f = clamp(motion.full.value),
    l = clamp(motion.line.value, 0, 1 - f),
    c = 1 - f - l;
  const mix = (a, b, d) => c * a + f * b + l * d;
  const floating = prefs.islandMode === "pill";
  const width = mix(floating ? 246 : 260, 376, 68),
    height = mix(floating ? 42 : 56, 548, 4),
    y = mix(10, 10, 4),
    x = 210 - width / 2;
  const radius = mix(floating ? 21 : 17, 35, 2);
  $("floatBar").hidden = !floating || f > 0.8 || l > 0.96;
  $("floatBar").inert = !floating || open || l > 0.25;
  $("floatBar").style.opacity = smooth(0.38, 0.93, c);
  $("floatBar").style.transformOrigin = "center";
  $("floatBar").style.transform =
    "translateY(" + -24 * l + "px) scale(" + (1 - l * 0.65) + ")";
  $("bar").hidden = floating;
  $("pages").style.opacity = floating ? smooth(0.25, 0.7, f) : 1;
  $("pages").style.visibility = floating && f < 0.15 ? "hidden" : "visible";
  const b = { x, y, width, height, radius, opaque: opaque.matches };
  const key = [x, y, width, height, radius, b.opaque].join();
  if (key !== lastRect) {
    window.glass.bounds({
      ...b,
      x: x * cardScale,
      y: y * cardScale,
      width: width * cardScale,
      height: height * cardScale,
      radius: radius * cardScale,
    });
    lastRect = key;
  }
  const dissolve = smooth(0, 0.085, 1 - l);
  const shadow = $("shadow").style;
  shadow.transform =
    "translate3d(" +
    x +
    "px," +
    y +
    "px,0) scale(" +
    width / 376 +
    "," +
    height / 548 +
    ")";
  shadow.borderRadius =
    (radius * 376) / width + "px / " + (radius * 548) / height + "px";
  shadow.opacity = dissolve;
  $("lens").style.opacity = dissolve;
  $("handle").style.opacity = 1 - dissolve;
  set($("handle"), 176, 4);
  const { progress: slide, colors } = carousel.draw();
  lens?.draw(b, f, motion.lightX.value, motion.lightY.value, slide, colors);
  center.draw(f, clamp(motion.panel.value, 0, 2));
  $("pages").style.clipPath =
    "inset(" +
    y +
    "px " +
    (420 - x - width) +
    "px " +
    (592 - y - height) +
    "px " +
    x +
    "px round " +
    radius +
    "px)";
  // One cover, one source, one transform. The two axes always share a scale.
  const side = mix(42, 314, 1);
  set($("sleeve"), mix(87, 53, 209.5), mix(17, 24, 5), side / 348);
  $("sleeve").style.borderRadius = (348 * mix(11, 22, 0.5)) / side + "px";
  $("sleeve").style.opacity = smooth(0.02, 0.22, 1 - l);
  const textAlpha = smooth(0.77, 0.99, c) + smooth(0.69, 0.98, f);
  set($("info"), mix(140, 46, 100), mix(21, 350, 8), mix(0.68, 1, 0.62));
  $("info").style.width = (f > 0.5 ? 277 : 218) + "px";
  $("info").style.opacity = clamp(textAlpha);
  set($("open"), mix(301, 334, 189), mix(23, 352, 6), mix(0.7, 1, 0.6));
  $("open").style.opacity = clamp(textAlpha);
  $("open").inert = textAlpha < 0.5;
  set($("deck"), 46, 401 - 170 * (1 - f));
  $("deck").style.opacity = smooth(0.91, 1, f);
  $("deck").inert = f < 0.86;
}
function tick(now) {
  const dt = clamp((now - last) / 1000, 0.001, 0.05);
  last = now;
  for (const s of Object.values(motion)) s.step((dt * prefs.speed) / 100);
  draw();
  frame = Object.values(motion).some((s) => s.moving)
    ? requestAnimationFrame(tick)
    : 0;
}
function animate() {
  if (prefs.motion || reduce.matches) {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    for (const s of Object.values(motion)) {
      s.value = s.target;
      s.velocity = 0;
    }
    draw();
  } else if (!frame) {
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }
}
function target() {
  motion.full.target = +open;
  motion.line.target = +(!open && (prefs.islandMode !== "pill" || minimized));
  animate();
}
window.glass.onExpanded((value) => {
  open = value;
  if (!value) center.show(false);
  target();
});
window.glass.onMinimized((value) => {
  minimized = value;
  target();
});
reduce.onchange = target;
opaque.onchange = draw;
document.addEventListener("pointermove", (e) => {
  if (!open || prefs.motion || reduce.matches) return;
  motion.lightX.target = clamp((e.clientX / cardScale - 210) / 188, -1, 1);
  motion.lightY.target = clamp((e.clientY / cardScale - 284) / 274, -1, 1);
  animate();
});
function format(n) {
  const s = Math.floor(Math.max(0, n || 0));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}
function position() {
  return clamp(
    startPosition +
      ((pending ?? current.playing) ? (performance.now() - stamp) / 1000 : 0),
    0,
    current.duration || 0,
  );
}
function progress() {
  const len = current.duration || 0;
  const t = scrub ? (len * Number($("seek").value)) / 1000 : position();
  const fraction = len ? clamp(t / len) : 0;
  $("progress").style.transform = "scaleX(" + fraction + ")";
  if (!scrub) $("seek").value = Math.round(fraction * 1000);
  $("elapsed").textContent = format(t);
  $("duration").textContent = len
    ? prefs.remain
      ? "−" + format(len - t)
      : format(len)
    : "0:00";
  $("seek").setAttribute("aria-valuetext", format(t) + " de " + format(len));
}
function playing() {
  const active = pending ?? current.playing;
  center.sync(current, active);
  $("toggle").classList.toggle("playing", !!active);
  $("toggle").title = active ? "Pausar" : "Reproduzir";
  $("toggle").setAttribute("aria-label", $("toggle").title);
  progress();
}
window.glass.onDockControl?.((id) => $(id).click());
function state(s) {
  const changed =
    s.title !== current.title || s.artist !== current.artist || !s.connected;
  if (changed) {
    scrub = false;
    seekUntil = 0;
  }
  if (!s.connected || changed || pending === !!s.playing) {
    pending = null;
    clearTimeout(timer);
  }
  current = s;
  if ("art" in s || changed) {
    for (const id of ["tinyArt", "widgetArt"]) {
      const img = $(id);
      img.hidden = !s.art;
      if (s.art) img.src = s.art;
      else img.removeAttribute("src");
    }
  }
  if (performance.now() > seekUntil && !scrub && pending === null) {
    startPosition = s.position || 0;
    stamp = performance.now();
  }
  $("title").textContent = s.title || "Glasswave";
  $("artist").textContent = s.connected
    ? s.artist || s.app || "Música"
    : "Aguardando reprodução";
  $("info").title = $("title").textContent + " · " + $("artist").textContent;
  for (const id of ["prev", "toggle", "next"])
    $(id).disabled = !s.connected || s[id] === false;
  $("info").title += s.app ? " · " + s.app : "";
  if (s.issue) $("artist").textContent = s.issue;
  $("seek").disabled = !s.canSeek || !(s.duration > 0);
  if ("art" in s || changed) carousel.change(s.art || "", changed);
  playing();
}
for (const id of ["prev", "toggle", "next", "open"])
  $(id).onclick = () => {
    if (id === "prev" || id === "next")
      carousel.direction(id === "prev" ? -1 : 1);
    if (id === "toggle") {
      startPosition = position();
      stamp = performance.now();
      pending = !(pending ?? current.playing);
      playing();
      clearTimeout(timer);
      timer = setTimeout(() => {
        pending = null;
        playing();
      }, 1400);
    }
    window.glass.command(id);
  };
const seek = $("seek");
function grab(value) {
  scrub = value;
  window.glass.drag(value);
}
seek.onpointerdown = (e) => {
  seek.setPointerCapture(e.pointerId);
  grab(true);
};
seek.oninput = () => {
  scrub = true;
  progress();
};
seek.onchange = () => {
  const ratio = Number(seek.value) / 1000;
  startPosition = ratio * current.duration;
  stamp = performance.now();
  seekUntil = stamp + 950;
  window.glass.command("seek:" + seek.value);
  grab(false);
  progress();
};
seek.onlostpointercapture = () => grab(false);
seek.onpointercancel = () => {
  grab(false);
  progress();
};
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape")
    center.visible ? center.back() : window.glass.command("close-card");
});
window.glass.onState(state);
setInterval(() => {
  if (open && !scrub && (pending ?? current.playing)) progress();
}, 100);
window.addEventListener("resize", resizeCard);
resizeCard();
state(current);

window.glass.options((v) => {
  prefs = v;
  center.clock();
  target();
  outputBadge($("open"), v.deviceInfo);
  $("open").hidden = !v.device;
  progress();
  animate();
});
