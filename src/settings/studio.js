function studio(section, search, c) {
  const host = $("studio");
  host.replaceChildren();
  host.hidden = !!search || section < 7 || section === 11;
  $("subtitle").textContent = search
    ? "Ajustes que correspondem à sua busca."
    : [
        "Personalize a barra de aplicativos e a forma como ela responde ao ponteiro.",
        "Escolha a cor, o acabamento do vidro e o movimento dos painéis.",
        "Escolha o que toca na Ilha e como controlar a reprodução.",
        "Ajuste o conforto visual e programe seus intervalos.",
        "Gerencie a inicialização, as teclas do Windows e os atalhos.",
        "Explore a coleção e escolha o acabamento dos aplicativos.",
        "Mantenha o Glasswave em dia com as versões do GitHub.",
        "Monte sua página Hoje com informações ao vivo e atalhos.",
        "Escolha o que fica no topo da tela e como os avisos aparecem.",
        "Fale ou escreva um pedido. Revise o destino antes de executar uma ação.",
        "Instale o tema no Spotify e escolha o que aparece no seu perfil do Discord.",
        "Ative os widgets da área de trabalho e arraste cada um para a posição desejada.",
      ][section];
  if (host.hidden) return;
  function button(text, fn) {
    const b = document.createElement("button");
    b.textContent = text;
    b.onclick = fn;
    return b;
  }
  function connect(id) {
    const panel = document.createElement("div");
    panel.className = "provider";
    panel.innerHTML =
      "<div><strong></strong><small role='status'>Verificando…</small></div>";
    panel.querySelector("strong").textContent = {
      openai: "OpenAI API",
      xai: "Grok · xAI",
      openrouter: "OpenRouter",
      codex: "ChatGPT · Codex",
    }[id];
    const status = panel.querySelector("small");
    const model = document.createElement("input"),
      key = document.createElement("input");
    model.placeholder = "ID do modelo";
    key.placeholder = "Chave da API";
    key.autocomplete = "off";
    key.type = "password";
    model.setAttribute("aria-label", "Modelo de " + id);
    key.setAttribute("aria-label", "Chave de " + id);
    async function update(op) {
      const info = await api.call("connection", {
        id,
        op,
        key: key.value.trim(),
        model: model.value.trim(),
      });
      key.value = "";
      status.textContent = info.message;
      if (info.model) model.value = info.model;
      key.placeholder = info.signed
        ? "Chave salva · substituir"
        : "Chave de API";
    }
    if (id === "codex")
      panel.append(
        button("Entrar", () => update("login")),
        button("Verificar", () => update("read")),
      );
    else
      panel.append(
        model,
        key,
        button("Salvar", () => update("save")),
        button("Excluir", () => update("clear")),
      );
    host.append(panel);
    update("read");
  }
  if (section === 10) {
    const k = data.kit || {},
      colors = k.colors || {};
    const selected = colors[c.presenceColor] || "#82ebc1";
    host.innerHTML =
      '<div class="kit"><div class="kitInfo"><strong>Glasswave para Spotify</strong><small></small></div><div class="kitActions"></div><p role="status"></p></div><div class="record"><div class="jacket"><img src="../brand/record.svg" alt=""><i></i></div><div class="song"><small>PRÉVIA DO DISCORD</small><strong>Maré baixa</strong><span>Estúdio Glasswave<span id="context"></span></span><div class="ruler">1:24 <i></i> 3:46</div></div><div class="swatches"></div></div>';
    host.style.setProperty("--ink", selected);
    q("#context").textContent =
      c.richPresence && c.sharePlaylist ? " · Fim de tarde" : "";
    q(".kitInfo small").textContent = k.installed
      ? "Tema Carbon e extensão instalados"
      : k.cli
        ? "Spicetify detectado · Tema Carbon e extensão"
        : "Inclui Spicetify, tema Carbon e extensão";
    const run = (action) => execute("spicetify", action);
    const install = button(
      k.busy ? "Aguarde…" : k.installed ? "Reaplicar" : "Instalar kit",
      () => run("install"),
    );
    install.disabled = !!k.busy;
    q(".kitActions").append(install);
    if (k.installed) {
      const undo = button("Restaurar tema", () => run("restore"));
      undo.disabled = !!k.busy;
      q(".kitActions").append(undo);
    }
    const connection = {
      waiting: "Aguardando a extensão. Reabra o Spotify.",
      unavailable: "A porta local 47831 está ocupada.",
      connected: "Spotify conectado.",
    };
    const rpc = {
      connecting: "Conectando ao Discord…",
      offline: "Abra o Discord.",
      sent:
        k.via === "windows"
          ? "Discord atualizado pela sessão do Spotify no Windows."
          : "Discord atualizado pelo Spicetify.",
      text: "Discord atualizado. Aguardando uma capa disponível no Spotify.",
      idle: "Aguardando música.",
      rejected: "O Discord recusou a atividade.",
    };
    const hint = k.installed
      ? connection[k.connection]
      : "O perfil atual fica salvo para restauração. Reabra o Spotify depois de instalar.";
    q(".kit p").textContent = [
      k.message,
      k.busy || (k.message && k.connection !== "unavailable") ? null : hint,
      c.richPresence && k.installed ? rpc[k.rpc] : null,
    ]
      .filter(Boolean)
      .join(" ");
    const labels = data.groups[10][1].find((r) => r[0] === "presenceColor")[4];
    for (const [id, color] of Object.entries(colors)) {
      const b = button("", () => execute("set", { presenceColor: id }));
      b.style.setProperty("--color", color);
      b.title = labels[id];
      b.setAttribute("aria-label", labels[id]);
      b.setAttribute("aria-pressed", String(c.presenceColor === id));
      q(".swatches").append(b);
    }
    return;
  }
  if (section === 9) {
    host.innerHTML =
      '<div class="sampleAI"><div class="orb"><i></i><i></i><i></i><i></i><i></i></div><div><strong>Como posso ajudar?</strong><small>“Abra o Spotify” · “Digite bom dia”</small></div></div>';
    const strip = host.firstChild;
    strip.append(button("Experimentar", () => api.call("tryAssistant")));
    const message = document.createElement("p");
    message.textContent =
      (c.provider === "local"
        ? "Os comandos são interpretados neste computador."
        : "Pedidos que exigem IA são enviados ao provedor escolhido.") +
      " " +
      (c.transcriber === "openai"
        ? "O áudio será enviado à OpenAI."
        : "O Whisper processa o áudio neste computador.");
    host.append(message);
    if (c.provider !== "local") connect(c.provider);
    if (c.transcriber === "openai" && c.provider !== "openai")
      connect("openai");
    if (c.provider === "codex")
      message.textContent +=
        " Requer o Codex CLI oficial. O login do ChatGPT não inclui créditos de API.";
  } else if (section === 8) {
    host.innerHTML = '<div class="modeSelect"></div><div class="try"></div>';
    for (const [id, name, content] of [
      ["line", "Travessão", ""],
      ["pill", "Pílula flutuante", "<i></i><i></i><b>09:41</b><i></i><i></i>"],
    ]) {
      const b = button("", () => execute("set", { islandMode: id }));
      b.setAttribute("aria-pressed", String(c.islandMode === id));
      b.innerHTML =
        '<div><span class="' + id + '">' + content + "</span></div>" + name;
      host.firstChild.append(b);
    }
    host.lastChild.append(
      button("Testar aviso local", () => api.call("previewNotice")),
      button("Faixas do Windows ↗", () => api.call("notifications")),
    );
    const label = document.createElement("p");
    label.id = "noticeStatus";
    label.setAttribute("role", "status");
    host.append(label);
    displayNoticeStatus(data.noticeStatus);
  } else {
    host.innerHTML =
      '<div class="sampleWidgets"><div class="sampleClock"><span></span></div><div><small>HOJE</small><strong></strong><span></span></div><button>Ver na Ilha</button></div>';
    const now = new Date();
    host.querySelector("strong").textContent = now.toLocaleTimeString("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
    });
    host.querySelector("div div+div span").textContent = now.toLocaleDateString(
      "pt-BR",
      { weekday: "long", day: "numeric", month: "long" },
    );
    host.querySelector("button").onclick = () => api.call("today");
  }
}
