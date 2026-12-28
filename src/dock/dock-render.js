let prefs = { speed: 100, zoom: 72, density: 77, art: true };
let wallColors = neutral,
  wallImage = null,
  popup = false;
let previousPalette = neutral;
const paletteFade = new Spring(1, Spring.response.dockPalette);
const displayPalette = () =>
  wallColors.map(
    (value, i) =>
      previousPalette[i] + (value - previousPalette[i]) * paletteFade.value,
  );
function tint(colors, image) {
  previousPalette = displayPalette();
  wallColors = colors;
  paletteFade.value = 0;
  paletteFade.velocity = 0;
  paletteFade.target = 1;
  lens?.art(image, wallImage || image);
  animate();
}
const popSpring = new Spring(0, Spring.response.dockPopup);
const joinSpring = new Spring(0, Spring.response.dockJoin);
const $ = (id) => document.getElementById(id);
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(v, hi));
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const opaque = matchMedia(
  "(prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active)",
);
const nav = document.querySelector("nav"),
  tip = $("tip"),
  card = $("card");
const reveal = new Spring(0, Spring.response.dockReveal);
const shift = new Spring(0, Spring.response.dockPointer),
  light = new Spring(-0.5, Spring.response.dockLight),
  labelAlpha = new Spring(0, Spring.response.dockLabel);
const carousel = createCarousel();
let lens,
  textureSource = null,
  layout,
  buttons = [],
  frame = 0,
  last = 0,
  hover = -1,
  pointer = null,
  oldSurface = "",
  tipWidth = 0;
let inside = false;
let media = { connected: false },
  pending = null,
  expiry,
  stamp = 0;
function init() {
  try {
    lens = makeLens($("lens"));
    dockTexture();
    card.classList.remove("fallback");
  } catch {
    lens = null;
    card.classList.add("fallback");
  }
}
$("lens").onwebglcontextlost = (e) => {
  e.preventDefault();
  lens = null;
  card.classList.add("fallback");
  animate();
};
$("lens").onwebglcontextrestored = () => {
  init();
  animate();
};
init();
function animate() {
  if (!frame && layout) {
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }
}
function tick(t) {
  const dt = clamp((t - last) / 1000, 0.001, 0.05);
  last = t;
  frame = 0;
  const {
    margin,
    bar,
    bottom,
    height,
    pad,
    step,
    base,
    player,
    radius,
    size,
    width,
  } = layout;
  let moving = false;
  function advance(s) {
    if (reduce.matches || prefs.motion) {
      s.value = s.target;
      s.velocity = 0;
    } else s.step((dt * prefs.speed) / 100);
    moving = moving || s.moving;
    return s.value;
  }
  const amount = clamp(advance(reveal));
  const offset = (1 - amount) * (bar + bottom + 16);
  card.style.transform = "translate3d(0," + offset + "px,0)";
  card.style.opacity = clamp(amount * 3);
  card.style.visibility = amount > 0 ? "visible" : "hidden";
  const pop = advance(popSpring);
  $("pop").style.opacity = pop;
  $("pop").style.visibility = pop > 0 ? "visible" : "hidden";
  $("pop").style.transform =
    "translateY(" + (1 - pop) * 22 + "px) scale(" + (0.78 + 0.22 * pop) + ")";
  const left = margin - advance(shift);
  let cursor = left + pad,
    tipX = null;
  for (let i = 0; i < buttons.length; i++) {
    const b = buttons[i],
      v = advance(b.spring);
    const growth = v * layout.growth;
    const span = step + growth,
      center = cursor + span * 0.5;
    // The clickable slot grows with its artwork. Adjacent slots share an edge.
    b.el.style.transform = "translate3d(" + cursor + "px,0,0)";
    b.el.style.width = span + "px";
    b.art.style.transform =
      "translate3d(-50%," + -v * 7 + "px,0) scale(" + (1 + growth / size) + ")";
    b.el.style.height =
      bar + Math.max(0, growth + v * 7 - (bar - size) * 0.5 + 1) + "px";
    if (i === hover) tipX = center;
    cursor += span;
  }
  const playerStart = cursor + 8;
  $("player").style.transform = "translate3d(" + playerStart + "px,0,0)";
  const join = clamp(advance(joinSpring));
  const naturalLength = playerStart + player + pad - left;
  const joinedLength = attached?.width ?? naturalLength;
  const length = naturalLength + (joinedLength - naturalLength) * join;
  const joinedEdge = attached?.x ?? margin + (base - joinedLength) / 2;
  const edge = left + (joinedEdge - left) * join;
  if (!join && !joinSpring.target) attached = null;
  $("shadow").style.transform = "translate3d(" + edge + "px,0,0)";
  $("shadow").style.width = length + "px";
  const b = {
    x: edge,
    density: prefs.density / 100,
    seam: attached && join > 0 ? [length, attached.height, 0] : null,
    offset,
    y: height - bottom - bar,
    width: length,
    height: bar,
    radius,
    opaque: opaque.matches,
  };
  const key = [
    Math.round(edge),
    Math.round(length),
    Math.round(offset),
    b.y, b.height, b.radius,
    !!b.seam,
    b.opaque,
  ].join();
  if (key !== oldSurface) {
    oldSurface = key;
    window.dock.surface(b);
  }
  advance(carousel.spring);
  const { progress, colors } = carousel.draw();
  const mix = advance(paletteFade);
  const glass = prefs.palette === "album" ? colors : displayPalette();
  if (prefs.palette !== "album") {
    const css = (i) =>
      glass
        .slice(i, i + 3)
        .map((n) => Math.round(n * 255))
        .join(" ");
    card.style.setProperty("--primary", css(0));
    card.style.setProperty("--secondary", css(3));
  }
  lens?.draw(
    b,
    0.48,
    advance(light),
    -0.45,
    prefs.palette === "album" ? progress : mix,
    glass,
  );
  const alpha = advance(labelAlpha);
  tip.style.opacity = alpha;
  if (tipX != null)
    tip.style.transform =
      "translate3d(" +
      clamp(tipX - tipWidth / 2, 2, width - tipWidth - 2) +
      "px," +
      (1 - alpha) * 5 +
      "px,0)";
  if (moving) frame = requestAnimationFrame(tick);
}
let attached = null;
window.dock.attached?.((v) => {
  if (v) attached = v;
  joinSpring.target = v ? 1 : 0;
  card.classList.toggle("joined", !!v);
  point(null);
  animate();
});
function point(x, y) {
  if (joinSpring.target) x = null;
  if (!layout) return;
  const { step, pad, margin, base, height, bottom, bar, growth } = layout;
  if (
    x != null &&
    y != null &&
    (y < height - bottom - bar - 38 || y > height - bottom)
  )
    x = null;
  pointer = x;
  const slot = x == null ? -1 : (x - margin - pad) / step;
  const i = Math.floor(slot);
  const active = i >= 0 && i < buttons.length;
  if (active && hover !== i) {
    tip.textContent = buttons[i].name;
    tipWidth = tip.offsetWidth;
  }
  hover = active ? i : -1;
  labelAlpha.target = active && prefs.hints ? 1 : 0;
  light.target =
    x == null || reduce.matches || prefs.motion
      ? -0.5
      : clamp((2 * (x - margin)) / base - 1, -1, 1);
  // Allocate the extra width on either side of the pointer, without using
  // moving DOM bounds as input. The common response preserves each gap.
  let before = 0;
  for (let j = 0; j < buttons.length; j++) {
    const distance = j + 0.5 - slot;
    const weight =
      active && !(reduce.matches || prefs.motion)
        ? Math.exp(-0.67 * distance * distance)
        : 0;
    buttons[j].spring.target = weight;
    before += weight * growth * clamp(slot - j);
  }
  shift.target = before;
  animate();
}
function render(items, metrics) {
  const { step, bar, bottom, radius, player, width, height, margin } = metrics;
  const size = Math.min(bar - 20, step * 0.81);
  layout = {
    ...metrics,
    size,
    growth: Math.min((size * prefs.zoom) / 100, (margin - 8) / 2.23),
  };
  if (
    width !== innerWidth ||
    $("lens").width !== Math.round(width * Math.min(devicePixelRatio, 2))
  )
    lens?.resize(width, height);
  $("pop").style.left = metrics.popX + "px";
  $("pop").style.top = metrics.popY + "px";

  const cover = bar - 18;
  for (const [name, value] of Object.entries({
    size,
    step,
    height: bar,
    bottom,
    radius,
    player,
    cover,
  }))
    card.style.setProperty("--" + name, value + "px");
  tip.style.bottom =
    bottom + bar * 0.5 + size * 0.5 + layout.growth + 18 + "px";
  buttons = items.map(({ name, icon, active, running }, i) => {
    let b = buttons[i];
    if (!b || b.name !== name || b.icon !== icon) {
      const el = document.createElement("button"),
        art = document.createElement("span");
      el.setAttribute("aria-label", name);
      art.className = "art";
      const img = new Image();
      img.alt = "";
      img.draggable = false;
      img.onerror = () => {
        img.onerror = null;
        img.src = "app.svg";
      };
      img.src = icon || "app.svg";
      art.append(img);
      el.append(art);
      el.onpointerenter = () => {
        const r = el.getBoundingClientRect();
        window.dock.peek(i, r.left + r.width / 2);
      };
      el.onpointerleave = () => window.dock.peek(-1);
      el.onpointerdown = (e) => {
        if (e.button === 0) window.dock.action(i);
      };
      el.onclick = (e) => { if (e.detail === 0) window.dock.action(i); };
      el.oncontextmenu = (e) => {
        e.preventDefault();
        e.stopPropagation();
        window.dock.action(i, true);
      };
      b = { el, art, name, icon, spring: new Spring(0, Spring.response.dockPointer) };
    }
    b.el.className = !prefs.dots
      ? ""
      : active
        ? "active"
        : running
          ? "running"
          : "";
    return b;
  });
  if (
    nav.children.length !== buttons.length ||
    buttons.some((b, i) => nav.children[i] !== b.el)
  )
    nav.replaceChildren(...buttons.map((b) => b.el));
  oldSurface = "";
  hover = -1;
  point(pointer);
  requestAnimationFrame(() => window.dock.beat());
}
function position() {
  const d = media.duration || 0;
  const time =
    (media.position || 0) +
    ((pending ?? media.playing) ? (performance.now() - stamp) / 1000 : 0);
  $("progress").style.transform = "scaleX(" + (d ? clamp(time / d) : 0) + ")";
}
function playing() {
  const on = pending ?? media.playing;
  $("toggle").classList.toggle("playing", !!on);
  $("toggle").title = on ? "Pausar" : "Reproduzir";
  $("toggle").setAttribute("aria-label", $("toggle").title);
  position();
}
function track(s) {
  const changed =
    media.title !== s.title ||
    media.artist !== s.artist ||
    media.connected !== s.connected;
  media = s;
  $("source").textContent = s.issue || s.app || "Sem reprodução";
  for (const id of ["rewind", "forward"])
    $(id).disabled = !s.canSeek || !s.duration;
  stamp = performance.now();
  if (changed || pending === !!s.playing || !s.connected) {
    pending = null;
    clearTimeout(expiry);
  }
  if (changed || "art" in s) carousel.change(s.art || "", changed);
  $("title").textContent = s.title || "Glasswave";
  $("artist").textContent = s.artist || s.app || "Escolha uma fonte";
  $("open").title = $("title").textContent + " · " + $("artist").textContent;
  $("title").parentNode.title = $("open").title;
  for (const id of ["prev", "toggle", "next"])
    $(id).disabled = !s.connected || s[id] === false;
  playing();
}
function command(id) {
  if (id === "toggle") {
    if (pending ?? media.playing)
      media.position =
        (media.position || 0) + (performance.now() - stamp) / 1000;
    stamp = performance.now();
    pending = !(pending ?? media.playing);
    clearTimeout(expiry);
    expiry = setTimeout(() => {
      pending = null;
      playing();
    }, 1400);
    playing();
  } else carousel.direction(id === "prev" ? -1 : 1);
}
$("open").onauxclick = (e) => {
  if (e.button === 1 && prefs.middle && media.connected)
    window.dock.media("toggle");
};
for (const id of ["prev", "toggle", "next"])
  $(id).onclick = () => window.dock.media(id);
setInterval(() => {
  if (popup && (media.playing || pending)) position();
}, 300);
document.onpointermove = (e) => {
  if (inside) point(e.clientX, e.clientY);
};
document.onpointerleave = () => point(null);
document.oncontextmenu = (e) => {
  e.preventDefault();
  window.dock.action(-1, true);
};
reduce.onchange = () => point(pointer);
opaque.onchange = animate;
window.dock.listen(
  render,
  (x, y) => {
    inside = x != null;
    if (!inside) window.dock.peek(-1);
    point(x, y);
  },
  track,
  command,
  (value) => {
    if (!value) {
      inside = false;
      point(null);
    }
    reveal.target = Number(value);
    animate();
  },
);
setInterval(() => {
  if (layout) window.dock.beat();
}, 900);

function openPop(value) {
  popup = value;
  if (value) position();
  $("pop").inert = !value;
  popSpring.target = Number(value);
  window.dock.media(value ? "popup" : "dismiss");
  animate();
}
window.dock.onDismiss?.(() => openPop(false));
$("open").onclick = () => openPop(!popup);
$("close").onclick = () => openPop(false);
$("settings").onclick = $("device").onclick = () => {
  openPop(false);
  window.dock.media("settings");
};
$("open").onwheel = (e) => {
  if (prefs.wheel && e.deltaY)
    window.dock.media("volume:" + -Math.sign(e.deltaY) * prefs.step);
};
function jump(sign) {
  const t =
    (media.position || 0) +
    (media.playing ? (performance.now() - stamp) / 1000 : 0) +
    sign * prefs.jump;
  window.dock.media("seek:" + Math.round(clamp(t / media.duration) * 1000));
}
$("rewind").onclick = () => jump(-1);
$("forward").onclick = () => jump(1);
function dockTexture() {
  if (prefs.palette === "album") lens?.art(textureSource);
  else lens?.art(prefs.palette === "wall" ? wallImage : null);
}
window.dock.options((v) => {
  const changed = v.wall !== prefs.wall;
  const styleChanged = v.palette !== prefs.palette || v.accent !== prefs.accent;
  prefs = v;
  $("player").hidden = !v.art;
  if (!v.art && popup) openPop(false);
  $("device").hidden = !v.device;
  outputBadge($("device"), v.deviceInfo);
  $("rewind").textContent = "−" + v.jump + "s";
  $("forward").textContent = "+" + v.jump + "s";
  if (changed && v.wall) {
    const img = new Image();
    img.onload = () => {
      if (prefs.wall !== v.wall) return;
      if (prefs.palette === "wall") tint(extractPalette(img), img);
      wallImage = img;
    };
    img.src = v.wall;
  }
  if (!v.wall) wallImage = null;
  if (styleChanged || (changed && !v.wall)) {
    if (v.palette === "album") dockTexture();
    else {
      const rgb = v.accent
        .slice(1)
        .match(/../g)
        .map((x) => parseInt(x, 16) / 255);
      const fromWall = v.palette === "wall" && wallImage;
      tint(
        v.palette === "manual"
          ? [...rgb, ...rgb.map((n) => n * 0.56)]
          : fromWall
            ? extractPalette(wallImage)
            : neutral,
        fromWall || null,
      );
    }
  }
  animate();
});
