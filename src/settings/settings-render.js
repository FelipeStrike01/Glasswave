const $ = (id) => document.getElementById(id),
  q = (s) => document.querySelector(s);
const api = window.settings;
const glyphs = [
  "M4 6h16q2 0 2 2v8q0 2-2 2H4q-2 0-2-2V8q0-2 2-2ZM7 12v.1M12 12v.1M17 12v.1",
  "M12 2a10 10 0 1 0 .01 20A10 10 0 0 0 12 2Zm0 4v12m3-10v8",
  "M9 17V6l12-3v12M9 17a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0Zm12-2a3.5 3 0 1 1-7 0 3.5 3 0 1 1 7 0Z",
  "M4 4h16q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V6q0-2 2-2ZM12 17v4m-4 0h8",
  "M5 3v11m0 4v3M12 3v3m0 4v11M19 3v8m0 4v6M3 16a2 2 0 1 0 4 0 2 2 0 1 0-4 0ZM10 8a2 2 0 1 0 4 0 2 2 0 1 0-4 0ZM17 13a2 2 0 1 0 4 0 2 2 0 1 0-4 0Z",
  "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  "M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4",
  "M4 4h7v10H4zM15 4h5v5h-5zM15 13h5v7h-5zM4 18h7",
  "M4 7h16a5 5 0 0 1 0 10H4a5 5 0 0 1 0-10ZM8 12h.1M16 12h.1",
  "M12 3Q11 11 3 12q8 1 9 9 1-8 9-9-8-1-9-9ZM19 2v6m-3-3h6",
  "M3 16v-4a9 9 0 0 1 18 0v4M3 13h5v8H6a3 3 0 0 1-3-3zM21 13h-5v8h2a3 3 0 0 0 3-3z",
  "M3 4h18v13H3zM8 21h8m-4-4v4",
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
  timer,
  selectedNav = 0,
  apps = [],
  page = 0;
const theme = () => (data.config.iconTheme === "white" ? "white" : "dark");
function gallery() {
  const key = simplify($("findApp").value.trim());
  const list = apps.filter((a) => simplify(a.name + " " + a.id).includes(key));
  const count = Math.ceil(list.length / 25);
  page = Math.max(0, Math.min(count - 1, page));
  const rows = list.slice(25 * page, 25 * (page + 1));
  $("category").textContent = key
    ? list.length + " resultados"
    : rows[0]?.category || "";
  $("page").textContent = (count ? page + 1 : 0) + " / " + count;
  $("previous").disabled = page === 0;
  $("next").disabled = page >= count - 1;
  $("tiles").replaceChildren(
    ...(galleryState === "error"
      ? [Object.assign(document.createElement("p"), { textContent: "Não foi possível carregar os ícones. Tente novamente." })]
      : rows.map((a) => {
      const item = document.createElement("div"),
        img = new Image(),
        label = document.createElement("span");
      img.src = "../icons/" + theme() + "/" + a.id + ".svg";
      img.alt = "";
      label.textContent = a.name;
      item.title = a.name;
      item.append(img, label);
      return item;
    })),
  );
  $("hint").textContent =
    data.config.iconTheme === "native"
      ? "Prévia do tema Dark. Selecione Dark ou White para aplicar ao Dock."
      : apps.length + " aplicativos · Os demais usam os ícones do sistema.";
}
$("findApp").oninput = () => {
  page = 0;
  gallery();
};
$("previous").onclick = () => {
  page--;
  gallery();
};
$("next").onclick = () => {
  page++;
  gallery();
};
let galleryState = "idle";
async function loadGallery() {
  if (galleryState === "loading" || galleryState === "ready") return;
  galleryState = "loading";
  if (data && section === 5) gallery();
  try {
    const result = await api.call("catalog");
    apps = Array.isArray(result) ? result : [];
    galleryState = "ready";
  } catch {
    galleryState = "error";
  }
  if (data && section === 5) gallery();
}
function updatePanel() {
  const u = data.update || { phase: "dev" };
  const dot = document.querySelector("nav button:nth-child(7)");
  dot?.classList.toggle("news", ["available", "ready"].includes(u.phase));
  const [text, button, op] = {
    idle: [
      "Busque a versão estável mais recente no GitHub.",
      "Verificar agora",
      "check",
    ],
    dev: ["As atualizações estão disponíveis na versão compilada."],
    checking: ["Verificando o GitHub…"],
    available: [
      "A versão " + u.version + " está disponível.",
      "Baixar atualização",
      "download",
    ],
    current: [
      "Você está na versão mais recente.",
      "Verificar novamente",
      "check",
    ],
    downloading: ["Baixando a versão " + u.version + " · " + u.percent + "%"],
    ready: [
      "Versão " + u.version + " verificada. O instalador será aberto.",
      "Instalar e reiniciar",
      "install",
    ],
    installing: ["Abrindo o instalador…"],
    error: [
      "Não foi possível verificar ou baixar a atualização.",
      "Tentar novamente",
      "check",
    ],
  }[u.phase];
  $("releaseTitle").textContent = "Glasswave " + data.version;
  $("releaseStatus").textContent = text;
  $("updateAction").hidden = !op;
  $("updateAction").textContent = button || "";
  $("updateAction").onclick = op ? () => api.call("update", op) : null;
  $("download").hidden = u.phase !== "downloading";
  $("download").value = u.percent || 0;
}
function preview() {
  updatePanel();
  const c = data.config,
    el = $("mock");
  $("preview").hidden = section > 1 || !!$("query").value;
  q(".art").style.backgroundImage = data.wall ? 'url("' + data.wall + '")' : "";
  if (section === 1 && !$("query").value)
    $("hint").textContent =
      c.palette === "wall"
        ? "Fonte da paleta · " + (data.wallSource || "Carregando…")
        : "A paleta do Dock segue a opção selecionada.";
  if (el.dataset.theme !== c.iconTheme) {
    el.dataset.theme = c.iconTheme;
    el.innerHTML =
      c.iconTheme === "native"
        ? sample
        : ["explorer", "googlechrome", "openai", "discord", "spotify"]
            .map(
              (id) =>
                '<i><img alt="" src="../icons/' +
                theme() +
                "/" +
                id +
                '.svg"></i>',
            )
            .join("");
  }
  el.style.setProperty("--size", c.height - 18 + "px");
  el.style.setProperty("--zoom", 1 + c.zoom / 100);
  el.style.gap = c.spacing + "px";
  el.style.height = c.height + "px";
  el.style.borderRadius = c.radius + "px";
  el.style.backgroundColor =
    (c.palette === "manual" ? c.accent : "#161821") +
    Math.round(c.density * (c.palette === "wall" ? 1.2 : 2.55)).toString(16);
  document.querySelectorAll("#styles button").forEach((b, i) => {
    const active = Object.keys(presets[i]).every((k) => c[k] === presets[i][k]);
    b.classList.toggle("active", active);
    b.setAttribute("aria-pressed", String(active));
  });
}
async function execute(op, v, redraw = true) {
  try {
    data = await api.call(op, v);
    if (redraw) draw();
    else preview();
    $("saved").textContent =
      data.warning ||
      (["read", "export", "spicetify"].includes(op) ? "" : "Salvo neste PC");
    clearTimeout(timer);
    timer = setTimeout(
      () => ($("saved").textContent = data.warning || ""),
      2300,
    );
  } catch {
    $("saved").textContent = "Não foi possível aplicar o ajuste";
  }
}
function widgetEditor() {
  const host = document.createElement("div");
  host.className = "widgets";
  host.innerHTML =
    '<div class="widgetTitle"><strong>Atalhos de apps</strong><output></output></div><p>Escolha o nome e a ação de cada aplicativo. O mixer destaca o canal quando há áudio ativo.</p><div class="configured"></div><input class="find" type="search" placeholder="Adicionar por nome ou ID do aplicativo" aria-label="Localizar aplicativo"><div class="matches">Lendo aplicativos…</div>';
  const list = data.config.widgets.map((w) => ({ ...w })),
    input = host.querySelector(".find"),
    matches = host.querySelector(".matches");
  host.querySelector("output").textContent = list.length + " / 6";
  const save = (redraw = true) => execute("set", { widgets: list }, redraw);
  function row(app) {
    const el = document.createElement("div");
    el.className = "widgetRow";
    const img = new Image();
    img.alt = "";
    img.onerror = () => {
      img.onerror = null;
      img.src = "../dock/app.svg";
    };
    img.src = app.icon || "../dock/app.svg";
    const text = document.createElement("div"),
      id = document.createElement("small");
    id.textContent = app.id;
    id.title = app.id;
    text.append(id);
    el.append(img, text);
    return el;
  }
  function button(text, title, action) {
    const b = document.createElement("button");
    b.textContent = text;
    b.title = title;
    b.setAttribute("aria-label", title);
    b.onclick = action;
    return b;
  }
  api
    .call("library")
    .then((library) => {
      list.forEach((w, i) => {
        const app = library.find((a) => a.id === w.id) || {
          name: "Indisponível",
          id: w.id,
        };
        const el = row(app),
          label = document.createElement("input"),
          action = document.createElement("select");
        label.maxLength = 32;
        label.value = w.label;
        label.placeholder = app.name;
        label.setAttribute("aria-label", "Nome de " + app.name);
        label.onchange = () => {
          w.label = label.value.trim();
          save(false);
        };
        action.setAttribute("aria-label", "Ação de " + app.name);
        action.add(new Option("Abrir ou focar", "focus"));
        action.add(new Option("Iniciar app", "launch"));
        action.add(new Option("Mixer de áudio", "audio"));
        action.value = w.action;
        action.onchange = () => {
          w.action = action.value;
          save(false);
        };
        const up = button("↑", "Mover para cima", () => {
          [list[i - 1], list[i]] = [list[i], list[i - 1]];
          save();
        });
        up.disabled = !i;
        el.lastChild.prepend(label);
        el.append(
          action,
          up,
          button("×", "Remover " + app.name, () => {
            list.splice(i, 1);
            save();
          }),
        );
        host.querySelector(".configured").append(el);
      });
      input.disabled = list.length >= 6;
      if (input.disabled) {
        input.placeholder = "Remova um widget para incluir outro.";
        matches.replaceChildren();
        return;
      }
      input.oninput = () => {
        const query = simplify(input.value.trim());
        const results = library.filter(
          (a) =>
            !list.some((w) => w.id === a.id) &&
            simplify(a.name + " " + a.id).includes(query),
        );
        matches.replaceChildren(
          ...results.map((a) => {
            const el = row(a),
              name = document.createElement("strong");
            name.textContent = a.name;
            el.lastChild.prepend(name);
            el.append(
              button("+", "Adicionar " + a.name, () => {
                if (list.length < 6 && !list.some((w) => w.id === a.id)) {
                  list.push({ id: a.id, label: "", action: "focus" });
                  save();
                }
              }),
            );
            return el;
          }),
        );
        if (!results.length)
          matches.textContent = "Nenhum aplicativo encontrado.";
      };
      input.oninput();
    })
    .catch(() => {
      matches.textContent = "Não foi possível carregar os aplicativos.";
    });
  return host;
}
function field([key, name, desc, def, opts, max, unit]) {
  if (key === "widgets") return widgetEditor();
  const row = document.createElement("label");
  row.className = "field";
  row.innerHTML =
    "<div><strong></strong><small></small></div><div class='control'></div>";
  row.querySelector("strong").textContent = name;
  row.querySelector("small").textContent = desc;
  const target = row.lastChild;
  const v = data.config[key];
  if (
    key === "protocol" &&
    !["openai", "xai", "openrouter"].includes(data.config.provider)
  )
    row.hidden = true;
  if (key === "pillAutoHide" && data.config.islandMode !== "pill")
    row.hidden = true;
  if (["quietBanners", "privateNotice"].includes(key) && !data.config.mirror)
    row.hidden = true;
  if (
    ["sharePlaylist", "appleArtwork"].includes(key) &&
    !data.config.richPresence
  )
    row.hidden = true;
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
  } else if (opts === "text") {
    el.type = "text";
    el.maxLength = 100;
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
    const paint = () =>
      el.style.setProperty(
        "--level",
        (100 * (+el.value - opts)) / (max - opts) + "%",
      );
    paint();
    el.oninput = () => {
      paint();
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
      [
        "iconTheme",
        "provider",
        "transcriber",
        "islandMode",
        "clockStyle",
        "mirror",
        "richPresence",
        "presenceColor",
        "sharePlaylist",
      ].includes(key),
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
  const preserveNavFocus = document.activeElement?.dataset?.section != null;
  if (!preserveNavFocus) selectedNav = section;
  studio(section, search, data.config);
  q("nav").replaceChildren();
  $("content").replaceChildren();
  $("extra").replaceChildren();
  data.groups.forEach(([name, rows], i) => {
    const b = document.createElement("button");
    b.innerHTML = "<i>" + icon(i) + "</i>" + name;
    b.dataset.section = i;
    b.classList.toggle("active", !search && section === i);
    if (!search && section === i) b.setAttribute("aria-current", "page");
    b.onclick = () => {
      section = i;
      selectedNav = i;
      $("query").value = "";
      draw();
      q('nav [data-section="' + i + '"]')?.focus({ preventScroll: true });
      q("main").scrollTop = 0;
    };
    q("nav").append(b);
    if (i === selectedNav) b.dataset.focusTarget = "true";
    const list = search
      ? rows.filter((r) => simplify(r[1] + r[2]).includes(search))
      : section === i
        ? rows
        : [];
    if (list.length) {
      const box = document.createElement("div");
      box.className = "box";
      if (search) {
        const h = document.createElement("h3");
        h.textContent = name;
        box.append(h);
      }
      const split = {
        0: { height: "Dimensões", zoom: "Interação" },
        1: { speed: "Movimento" },
        4: { login: "Inicialização" },
        7: { widgets: "" },
        8: { banners: "Notificações" },
        9: { transcriber: "Voz", aiKeys: "Interação" },
      };
      for (const row of list) {
        const title = split[i]?.[row[0]];
        if (title && !search) {
          const h = document.createElement("h3");
          h.textContent = title;
          box.append(h);
        }
        box.append(field(row));
      }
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
    const install = document.createElement("button");
    install.textContent = "Spotify e Discord";
    install.title = "Configurar o Spicetify e a presença do Discord";
    install.style.marginLeft = "10px";
    install.onclick = () => q('nav [data-section="10"]').click();
    $("extra").append(b, install);
  }
  if (!search && data.groups[section][0] === "Área de trabalho") {
    const b = document.createElement("button");
    b.textContent = "Adicionar fonte licenciada do Mond";
    const status = document.createElement("span");
    status.setAttribute("role", "status");
    b.onclick = async () => {
      const result = await api.call("desktop-font");
      status.textContent = result?.error || (result?.ok ? " Fonte adicionada neste computador." : "");
    };
    $("extra").append(b, status);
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
        "",
        "",
        "Na Ilha, abra Hoje para usar seus widgets.",
        "Alguns apps usam avisos próprios. Mantenha a Central de Notificações ativa para receber os avisos do Windows.",
        "Esc cancela. Para clicar ou digitar, selecione a janela desejada antes de usar o atalho.",
        "Use o Discord para desktop com o compartilhamento de atividades ativo. Se aparecer em dobro, desative a exibição nativa do Spotify no Discord.",
      ][section];
  $("gallery").hidden = !!search || section !== 5;
  $("updates").hidden = !!search || section !== 6;
  if (!$("gallery").hidden) {
    loadGallery();
    gallery();
  }
  if (!$("updates").hidden)
    $("hint").textContent =
      "A consulta é feita no GitHub. Você escolhe quando baixar e instalar. A versão portátil também abre o instalador do Windows.";
  $("version").textContent = "Glasswave  " + data.version;
  preview();
}
const sample = ["#c18c5f", "#46686e", "#428474", "#596774", "#a8705c"]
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
function displayNoticeStatus(status) {
  const label = $("noticeStatus");
  if (!label) return;
  label.textContent =
    {
      ready:
        "Espelhamento ativo. O Windows está entregando avisos ao Glasswave.",
      checking: "Verificando acesso às notificações do Windows…",
      denied: "O Windows não concedeu acesso às notificações.",
      failed: "O serviço de notificações não respondeu.",
      off: "O espelhamento de notificações do Windows está desligado.",
    }[status] || "";
  if (["failed", "denied"].includes(status)) {
    const retry = document.createElement("button");
    retry.textContent = "Verificar novamente";
    retry.onclick = () => api.call("retryNotices");
    label.append(" ", retry);
  }
}
api.listen((v) => {
  if (data?.noticeStatus !== v.noticeStatus)
    displayNoticeStatus(v.noticeStatus);
  const refresh =
    !data ||
    JSON.stringify(v.config) !== JSON.stringify(data.config) ||
    (section === 10 && JSON.stringify(data.kit) !== JSON.stringify(v.kit)) ||
    (section === 2 &&
      JSON.stringify(data.sources) !== JSON.stringify(v.sources));
  data = v;
  if (
    refresh &&
    (section === 10 || !document.activeElement?.id.startsWith("set-"))
  )
    draw();
  else preview();
});
api.onAssistant?.(() => {
  section = 9;
  $("query").value = "";
  if (data) draw();
  q("main").scrollTop = 0;
});
api.onWidgets?.(() => {
  section = 7;
  $("query").value = "";
  if (data) draw();
});
api.onDesktop?.(() => {
  section = data.groups.findIndex(([name]) => name === "Área de trabalho");
  $("query").value = "";
  if (data) draw();
  q("main").scrollTop = 0;
});
api.onUpdates?.(() => {
  section = 6;
  $("query").value = "";
  if (data) draw();
});
execute("read");
