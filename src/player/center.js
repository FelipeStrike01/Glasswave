function createCenter() {
  const call = window.glass.system;
  let page = 0,
    visible = false,
    details = false,
    pin = false,
    latest = {},
    hint = "",
    errorTimer,
    hovered = "";
  function expand(on) {
    details = on && page === 1;
    $("all").inert = !details;
    $("expand").setAttribute("aria-expanded", String(details));
    motion.details.target = +details;
    call("details", details);
    caption();
    animate();
  }
  function show(value) {
    const next = Number(value);
    if (next === page) return;
    page = next;
    visible = page !== 0;
    if (page !== 1 && details) expand(false);
    motion.panel.target = page;
    ["player", "center", "today"].forEach((name, i) => {
      $(name).inert = page !== i;
      $("dots").children[i].setAttribute("aria-pressed", String(page === i));
    });
    if (visible) focusTime();
    call("watch", visible);
    animate();
  }
  function back() {
    if (details) expand(false);
    else show(false);
  }
  $("bar").onclick = () => {
    call("controls");
    show(true);
  };
  $("toCenter").onclick = () => show(true);
  $("toToday").onclick = () => show(2);
  window.glass.onControls?.(show);
  for (const [id, cmd] of Object.entries({
    findApp: "spotlight",
    mixApp: "mixer",
    focusApp: "focus",
    editToday: "editWidgets",
  }))
    $(id).onclick = () => call(cmd);
  for (const b of document.querySelectorAll("[data-call]"))
    b.onclick = () => call(b.dataset.call);
  $("nowCard").onclick = () => $("toggle").click();
  window.glass.onStats?.((v) => {
    $("ram").textContent = v.ram + "%";
    $("machine").querySelector("i").style.width = v.ram + "%";
    $("uptime").textContent =
      "Ligado há " +
      Math.floor(v.minutes / 60) +
      "h " +
      (v.minutes % 60) +
      "min";
  });
  function widgets(items) {
    $("linksHeading").hidden = !items.length;
    const root = $("widgets");
    root.replaceChildren();
    root.hidden = !items.length;
    for (const item of items) {
      const b = document.createElement("button"),
        img = new Image(),
        name = document.createElement("strong"),
        status = document.createElement("small");
      img.alt = "";
      img.onerror = () => {
        img.onerror = null;
        img.src = "../dock/app.svg";
      };
      img.src = item.icon || "../dock/app.svg";
      name.textContent = item.name;
      b.title = item.id;
      b.disabled = !item.available;
      status.textContent = !item.available
        ? "Indisponível"
        : item.action === "audio"
          ? "Mixer"
          : item.action === "launch"
            ? "Iniciar"
            : item.count
              ? item.count + " janela" + (item.count > 1 ? "s" : "")
              : "Abrir";
      b.append(img, name, status);
      b.onclick = () => call("widget", item.id);
      root.append(b);
    }
  }
  widgets([]);
  window.glass.onWidgets?.(widgets);
  $("back").onclick =
    $("toMusic").onclick =
    $("toPlayer").onclick =
      () => show(false);
  $("expand").onclick = $("note").onclick = () => expand(!details);
  $("fold").onclick = () => expand(false);
  let amount = 0,
    stamp = 0;
  document.addEventListener(
    "wheel",
    (e) => {
      if (
        e.target.closest(".meter,#all") ||
        (e.target.closest("#widgetScroll") &&
          $("widgetScroll").scrollHeight > $("widgetScroll").clientHeight &&
          (e.deltaY > 0 || $("widgetScroll").scrollTop > 0)) ||
        e.ctrlKey ||
        Math.abs(e.deltaX) > Math.abs(e.deltaY) ||
        scrub
      )
        return;
      e.preventDefault();
      if (e.timeStamp - stamp > 140 || amount * e.deltaY < 0) amount = 0;
      stamp = e.timeStamp;
      amount += e.deltaY * (e.deltaMode ? 24 : 1);
      if (Math.abs(amount) < 14) return;
      show(clamp(page + Math.sign(amount) * (prefs.flip ? -1 : 1), 0, 2));
      amount = 0;
    },
    { passive: false },
  );
  function draw(f, p) {
    const a = $("player").style,
      b = $("center").style,
      d = clamp(motion.details.value);
    a.transform = "translate3d(0," + -548 * p + "px,0)";
    a.opacity = (1 - smooth(0.53, 1, p)) * (visible ? smooth(0.32, 0.9, f) : 1);
    const t = $("today").style;
    t.opacity = smooth(1.1, 1.82, p) * smooth(0.38, 0.94, f);
    t.transform = "translate3d(0," + 548 * (2 - p) + "px,0)";
    t.visibility = p <= 1 ? "hidden" : "visible";
    b.opacity = smooth(0, 0.65, 1 - Math.abs(1 - p)) * smooth(0.38, 0.94, f);
    b.transform = "translate3d(0," + 548 * (1 - p) + "px,0) scale(.9)";
    b.visibility = p === 0 ? "hidden" : "visible";
    $("dots").style.opacity = smooth(0.85, 1, f);
    $("dots").inert = f < 0.85;
    const side = $("all").style;
    side.visibility = d ? "visible" : "hidden";
    side.opacity = smooth(0.05, 0.93, d) * smooth(0.88, 1, f);
    side.transform =
      "translateX(" + -25 * (1 - d) + "px) scale(" + (0.94 + 0.06 * d) + ")";
  }
  for (const [mini, main] of [
    ["miniPlay", "toggle"],
    ["miniNext", "next"],
    ["miniPrev", "prev"],
  ]) {
    $(mini).onclick = () => $(main).click();
  }
  function label(el, text) {
    el.title = text;
    el.setAttribute("aria-label", text);
  }
  function sync(s, active) {
    $("nowCard").querySelector("strong").textContent = s.title || "Música";
    $("nowCard").querySelector("small").textContent =
      s.artist || "Sem reprodução";
    $("widgetPlay").textContent = active ? "Ⅱ" : "▶";
    $("nowCard").disabled = !s.connected;
    $("miniTitle").textContent = s.title || s.app || "Glasswave";
    $("miniArtist").textContent = s.connected
      ? s.artist || s.app || "Glasswave"
      : "Aguardando reprodução";
    $("toMusic").title = [
      $("miniTitle").textContent,
      $("miniArtist").textContent,
    ].join(" · ");
    label($("miniPlay"), active ? "Pausar" : "Reproduzir");
    $("miniPlay").classList.toggle("playing", !!active);
    for (const id of ["miniPrev", "miniPlay", "miniNext"])
      $(id).disabled =
        !s.connected ||
        (id === "miniPrev" && s.prev === false) ||
        (id === "miniNext" && s.next === false);
  }

  const options = [
    ["preferences", "Preferências", "Personalizar o Glasswave"],
    ["dark", "Apps no modo escuro", "Muda o tema dos aplicativos"],
    ["shellDark", "Windows escuro", "Muda o Iniciar e a barra nativa"],
    ["transparency", "Transparência", "Efeitos de vidro do Windows"],
    ["night", "Filtro quente", "Suaviza o azul da tela principal"],
    ["awake", "Manter tela ligada", "Evita a suspensão automática"],
    ["mic", "Silenciar microfone", "Entrada de áudio padrão"],
    ["mute", "Silenciar som", "Saída de áudio padrão", "muted"],
    ["volume", "Volume", "Arraste a barra do alto-falante"],
    ["brightness", "Brilho", "Ajusta a tela principal"],
    ["focus", "Foco", "Inicia a sessão configurada"],
    ["pin", "Fixar o painel", "Mantém aberto ao trocar de app"],
    ["dock", "Dock do Glasswave", "Substitui a barra do Windows"],
    ["network", "Wi-Fi", "Liga ou desliga o adaptador"],
    ["bluetooth", "Bluetooth", "Liga ou desliga o rádio"],
    ["calculator", "Calculadora", "Abre a calculadora do Windows"],
    ["clock", "Relógio", "Abre o relógio do Windows"],
  ];
  const names = new Map(),
    rows = new Map();
  function caption() {
    $("caption").textContent =
      hint ||
      names.get(hovered) ||
      (details ? "Recolher controles" : "Todos os controles");
  }
  function clock() {
    const now = new Date(),
      sec = now.getSeconds(),
      min = now.getMinutes(),
      hr = now.getHours();
    $("tinyTime").textContent = now.toLocaleTimeString("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
    });
    $("dial").hidden = prefs.clockStyle !== "analog";
    $("now").hidden = prefs.clockStyle === "off";
    $("dial").lastElementChild.hidden = prefs.clockSeconds === false;
    [hr * 30 + min * 0.5, min * 6 + sec * 0.1, sec * 6].forEach(
      (angle, i) =>
        ($("dial").children[i].style.transform = "rotate(" + angle + "deg)"),
    );
    $("calendar").hidden = prefs.calendarWidget === false;
    $("machine").hidden = prefs.statusWidget === false;
    $("nowCard").hidden = prefs.musicWidget === false;
    $("cards").hidden = $("machine").hidden && $("nowCard").hidden;
    if ($("calendar").dataset.day !== now.toDateString()) {
      $("calendar").dataset.day = now.toDateString();
      $("calendar").replaceChildren();
      [..."DSTQQSS"].forEach((day, i) => {
        const el = document.createElement("span"),
          num = document.createElement("b"),
          d = new Date(now);
        d.setDate(d.getDate() - now.getDay() + i);
        el.textContent = day;
        num.textContent = d.getDate();
        el.append(num);
        el.classList.toggle("current", i === now.getDay());
        $("calendar").append(el);
      });
    }
  }
  clock();
  function focusTime() {
    clock();
    const seconds = Math.ceil(
      Math.max(0, (latest.focus || 0) - Date.now()) / 1000,
    );
    $("now").textContent = new Date().toLocaleTimeString("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
      ...(prefs.clockStyle === "digital" && prefs.clockSeconds
        ? { second: "2-digit" }
        : {}),
    });
    $("date").textContent = new Date().toLocaleDateString("pt-BR", {
      weekday: "long",
      day: "numeric",
      month: "long",
    });
    $("focusApp").querySelector("span").textContent = seconds
      ? format(seconds)
      : "Foco";
    $("focusApp").setAttribute("aria-pressed", String(seconds > 0));
    $("focus").querySelector("span").textContent = seconds
      ? format(seconds)
      : "Foco";
    if (latest.focus)
      rows.get("focus").querySelector("small").textContent =
        "Tempo restante · " + format(seconds);
  }
  setInterval(() => {
    if (visible) focusTime();
    else if (prefs.islandMode === "pill") clock();
  }, 1000);
  for (const [id, name, explain] of options) {
    const btn = $(id),
      row = document.createElement("button");
    const slider = btn.tagName === "INPUT";
    const icon = (slider ? btn.parentElement : btn)
      .querySelector("svg")
      .cloneNode(true);
    row.className = "row";
    row.innerHTML = "<span><strong></strong><small></small></span><i></i>";
    row.prepend(icon);
    row.querySelector("strong").textContent = name;
    row.querySelector("small").textContent =
      id === "focus" ? "Timer de foco" : explain;
    $("list").append(row);
    rows.set(id, row);
    names.set(id, name);
    if (slider) {
      row.onclick = () => {
        if (innerWidth < 745) expand(false);
        btn.focus();
        if (!prefs.motion && !matchMedia("(prefers-reduced-motion: reduce)").matches)
          btn.parentElement.animate(
            [
              { outline: "2px solid white" },
              { outline: "2px solid transparent" },
            ],
            { duration: 680 },
          );
      };
    } else {
      label(btn, name);
      btn.onclick = row.onclick = () => call(id);
    }
    const target = slider ? btn.parentElement : btn;
    target.onpointerenter = () => {
      hovered = id;
      caption();
    };
    target.onpointerleave = () => {
      hovered = "";
      caption();
    };
  }
  function refresh() {
    for (const [id, name, explain, k = id] of options) {
      const row = rows.get(id),
        btn = $(id),
        mark = row.querySelector("i");
      const slider = btn.tagName === "INPUT",
        launch = id === "calculator" || id === "clock" || id === "preferences";
      const value = id === "pin" ? pin : latest[k];
      const active = !!value;
      row.hidden = (id === "network" || id === "bluetooth") && value == null;
      row.disabled = !launch && value == null;
      if (!slider) btn.disabled = row.disabled;
      if (slider || launch) {
        mark.className = "readout";
        mark.textContent = launch ? "↗" : value == null ? "–" : value + "%";
        if (id === "brightness") {
          row.querySelector("small").textContent = latest.software
            ? "Escurece a tela por software"
            : explain;
          names.set(id, latest.software ? "Brilho por software" : "Brilho");
        }
      } else {
        row.setAttribute("aria-pressed", String(active));
        btn.setAttribute("aria-pressed", String(active));
        const info =
          value == null ? "Indisponível" : active ? "Ativado" : "Desativado";
        names.set(id, name + " · " + info);
        btn.title = names.get(id);
        row.querySelector("small").textContent =
          value == null
            ? "Indisponível"
            : id === "dock" && active
              ? "Desative para restaurar a barra"
              : explain;
      }
    }
    focusTime();
    caption();
  }
  window.glass.onPinned((active) => {
    pin = active;
    refresh();
  });
  function meter(id) {
    const el = $(id),
      box = el.parentElement,
      fill = box.querySelector(".liquid"),
      percent = box.querySelector(".percent");
    let pointer = null,
      lastWrite = -Infinity;
    function paint(n) {
      el.disabled = n == null;
      el.value = n ?? 0;
      fill.style.transform = "scaleY(" + el.value / 100 + ")";
      percent.textContent = n == null ? "–" : el.value + "%";
      percent.classList.toggle("ink", n > 83);
      box.classList.toggle("low", n < 25);
      el.setAttribute(
        "aria-valuetext",
        n == null ? "Indisponível" : el.value + "%",
      );
    }
    function update(n) {
      const value = Math.round(clamp(n, 0, 100));
      lastWrite = performance.now();
      paint(value);
      call(id, value);
    }
    function move(e) {
      if (e.pointerId !== pointer) return;
      const rect = box.getBoundingClientRect();
      update(((rect.bottom - e.clientY) * 100) / rect.height);
    }
    el.onpointerdown = (e) => {
      if (el.disabled || e.button !== 0 || pointer !== null) return;
      e.preventDefault();
      pointer = e.pointerId;
      el.setPointerCapture(pointer);
      window.glass.drag(true);
      box.classList.add("held");
      move(e);
    };
    el.onpointermove = (e) => {
      if (e.buttons & 1) move(e);
      else if (e.pointerId === pointer) el.onpointerup();
    };
    el.onpointerup =
      el.onpointercancel =
      el.onlostpointercapture =
        () => {
          if (pointer === null) return;
          pointer = null;
          box.classList.remove("held");
          window.glass.drag(false);
        };
    el.oninput = () => update(+el.value);
    el.addEventListener(
      "wheel",
      (e) => {
        if (el.disabled || !e.deltaY) return;
        e.preventDefault();
        update(+el.value - 2 * Math.sign(e.deltaY));
      },
      { passive: false },
    );
    return (n) => {
      if (pointer === null && performance.now() - lastWrite > 330) paint(n);
    };
  }
  const volume = meter("volume"),
    brightness = meter("brightness");
  window.glass.onLevels((s) => {
    volume(s.volume);
    brightness(s.brightness);

    latest = s;
    if (s.error) {
      hint = s.error;
      clearTimeout(errorTimer);
      errorTimer = setTimeout(() => {
        hint = "";
        caption();
      }, 2400);
    }
    $("volume").parentElement.classList.toggle("muted", s.muted);
    refresh();
  });

  refresh();
  return {
    show,
    clock,
    back,
    draw,
    sync,
    get visible() {
      return visible;
    },
  };
}
