// Windows sometimes wraps the square album in a transparent 300px tile.
// Use its opaque square only when all four edges match the known padding.
function albumFrame(img) {
  const n = img.naturalWidth;
  if (n !== 300 || img.naturalHeight !== 300) return img;
  const c = document.createElement("canvas");
  c.width = c.height = n;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  const pixels = ctx.getImageData(0, 0, n, n).data;
  const alpha = (x, y) => pixels[(y * n + x) * 4 + 3];
  if (
    ![12, 75, 155, 221].every(
      (y) =>
        alpha(31, y) < 10 &&
        alpha(269, y) < 10 &&
        alpha(37, y) > 245 &&
        alpha(263, y) > 245,
    ) ||
    ![60, 149, 240].every(
      (x) => alpha(x, 5) > 245 && alpha(x, 230) > 245 && alpha(x, 238) < 10,
    )
  )
    return img;
  const side = 232;
  c.width = c.height = side;
  ctx.drawImage(img, 34, 0, side, side, 0, 0, side, side);
  return c;
}
// Dominant and complementary clusters from the visible square. Favour
// recurring chromatic pixels over small specks, black framing and typography.
const neutral = [0.29, 0.34, 0.46, 0.14, 0.18, 0.25];
function extractPalette(source) {
  if (!source) return neutral;
  const sample = document.createElement("canvas");
  sample.width = sample.height = 32;
  const g = sample.getContext("2d", { willReadFrequently: true });
  g.drawImage(source, 0, 0, 32, 32);
  const data = g.getImageData(0, 0, 32, 32).data;
  const groups = new Map();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 180) continue;
    const rgb = [data[i] / 255, data[i + 1] / 255, data[i + 2] / 255];
    const high = Math.max(...rgb),
      low = Math.min(...rgb);
    if (high < 0.065 || low > 0.965) continue;
    const key = rgb.map((x) => Math.floor(x * 5)).join();
    const bucket = groups.get(key) || { mass: 0, sum: [0, 0, 0] };
    const weight = (0.045 + 2.1 * (high - low)) * (0.4 + high);
    bucket.mass += weight;
    rgb.forEach((v, j) => (bucket.sum[j] += v * weight));
    groups.set(key, bucket);
  }
  const list = Array.from(groups.values(), (b) => ({
    mass: b.mass,
    color: b.sum.map((v) => v / b.mass),
  })).sort((a, b) => b.mass - a.mass);
  if (!list.length) return [0.32, 0.32, 0.34, 0.2, 0.2, 0.22];
  const a = list[0].color;
  const score = (b) =>
    Math.sqrt(b.mass) * Math.hypot(...b.color.map((v, i) => v - a[i]));
  const b =
    list
      .slice(1)
      .filter((v) => v.mass > list[0].mass * 0.05)
      .sort((x, y) => score(y) - score(x))[0]?.color || a;
  function tone(rgb) {
    const high = Math.max(...rgb),
      low = Math.min(...rgb),
      mid = (high + low) / 2;
    const gain = Math.min(2.2, 0.92 / Math.max(high, 0.01));
    return rgb.map((v) =>
      Math.min(1, Math.max(0.025, (mid + (v - mid) * 1.22) * gain)),
    );
  }
  return [...tone(a), ...tone(b)];
}
function createCarousel() {
  const front = document.getElementById("cover"),
    back = document.getElementById("outgoing");
  const mini = document.getElementById("miniArt");
  const fallback = document.getElementById("fallback");
  let from = neutral,
    to = neutral,
    progress = 1,
    srcKey,
    serial = 0,
    dir = 1;
  let haveCover = false,
    nextDir = 1,
    expires = 0;
  const spring = new Spring(1, Spring.response.artwork);
  const paint = (canvas, img) => {
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const w = img.naturalWidth || img.width,
      h = img.naturalHeight || img.height,
      n = Math.min(w, h);
    ctx.drawImage(
      img,
      (w - n) / 2,
      (h - n) / 2,
      n,
      n,
      0,
      0,
      canvas.width,
      canvas.height,
    );
  };
  function palette() {
    return from.map((v, i) => v + (to[i] - v) * progress);
  }
  function snapshot() {
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    const g = c.getContext("2d");
    if (progress < 1) {
      g.globalAlpha = reduce.matches ? 1 - progress : 1;
      g.drawImage(back, reduce.matches ? 0 : -dir * progress * 512, 0);
    }
    g.globalAlpha = reduce.matches ? progress : 1;
    g.drawImage(front, reduce.matches ? 0 : dir * (1 - progress) * 512, 0);
    return c;
  }
  function draw() {
    progress = clamp(spring.value);
    front.style.transform =
      "translate3d(" +
      (reduce.matches ? 0 : dir * (1 - progress) * 100) +
      "%,0,0)";
    back.style.transform =
      "translate3d(" + (reduce.matches ? 0 : -dir * progress * 100) + "%,0,0)";
    front.style.opacity = reduce.matches ? progress : 1;
    back.style.opacity = reduce.matches ? 1 - progress : 1;
    back.hidden = progress === 1;
    if (haveCover && mini) {
      const g = mini.getContext("2d");
      g.clearRect(0, 0, mini.width, mini.height);
      if (progress < 1)
        g.drawImage(
          back,
          -dir * progress * mini.width,
          0,
          mini.width,
          mini.height,
        );
      g.drawImage(
        front,
        dir * (1 - progress) * mini.width,
        0,
        mini.width,
        mini.height,
      );
    }
    const colors = palette();
    const css = (i) =>
      colors
        .slice(i, i + 3)
        .map((n) => Math.round(n * 255))
        .join(" ");
    $("card").style.setProperty("--primary", css(0));
    $("card").style.setProperty("--secondary", css(3));
    return { progress, colors };
  }
  async function change(src, changed) {
    if (src === srcKey && (!changed || !src)) return;
    const ticket = ++serial;
    srcKey = src;
    const direction = performance.now() < expires ? nextDir : 1;
    expires = 0;
    let source = null;
    if (src) {
      try {
        const img = new Image();
        img.src = src;
        await img.decode();
        if (ticket !== serial) return;
        source = albumFrame(img);
      } catch {
        if (ticket !== serial) return;
      }
    }
    const transition =
      haveCover &&
      !!source &&
      !reduce.matches &&
      prefs.slide !== false &&
      !prefs.motion;
    if (transition) paint(back, snapshot());
    from = palette();
    to = extractPalette(source);
    if (source) paint(front, source);
    else front.getContext("2d").clearRect(0, 0, 512, 512);
    haveCover = !!source;
    front.hidden = !source;
    if (mini) mini.hidden = !source;
    fallback.toggleAttribute("hidden", haveCover);
    textureSource = source ? front : null;
    if (typeof dockTexture === "function" && prefs.palette !== "album")
      dockTexture();
    else lens?.art(textureSource, transition ? back : textureSource);
    dir = direction;
    spring.value = transition ? 0 : 1;
    spring.target = 1;
    spring.velocity = 0;
    if (!transition) from = to;
    progress = spring.value;
    animate();
  }
  return {
    change,
    draw,
    spring,
    direction(d) {
      nextDir = d;
      expires = performance.now() + 3000;
    },
  };
}
