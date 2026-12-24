const { BrowserWindow, screen, ipcMain, globalShortcut } = require("electron");
const path = require("node:path");
const { parse, memory } = require("./intent");
const providers = require("./providers");
const control = require("./control");
module.exports = function createAssistant({
  config,
  library,
  launch,
  getTarget,
  collapse,
  settings,
}) {
  const apps = require("./catalog").catalog(library, launch);
  const history = memory();
  let choices = [],
    queued,
    listeningForEsc = false;
  const escape = (on) => {
    if (on && !listeningForEsc)
      listeningForEsc = globalShortcut.register("Escape", close);
    if (!on && listeningForEsc) {
      globalShortcut.unregister("Escape");
      listeningForEsc = false;
    }
  };
  let win,
    controller,
    pending,
    target,
    origin,
    ready,
    active = false,
    completed = false,
    closing,
    ttl;
  const send = (phase, body = {}) => {
    if (win && !win.isDestroyed())
      win.webContents.send("view", { phase, ...body });
  };
  const resize = (h) => {
    const b = screen.getPrimaryDisplay().workArea;
    win.setBounds({
      x: b.x + Math.floor((b.width - 482) / 2),
      y: b.y,
      width: 482,
      height: Math.ceil(Math.min(h + 47, 430)),
    });
  };
  async function ensure() {
    if (ready) return ready;
    win = new BrowserWindow({
      width: 482,
      height: 140,
      show: false,
      frame: false,
      transparent: true,
      skipTaskbar: true,
      alwaysOnTop: true,
      hasShadow: false,
      resizable: false,
      webPreferences: {
        preload: path.join(__dirname, "preload.js"),
        sandbox: true,
        contextIsolation: true,
      },
    });
    win.setAlwaysOnTop(true, "pop-up-menu");
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (e) => e.preventDefault());
    win.on("closed", () => {
      win = null;
      ready = null;
      reset();
    });
    ready = win.loadFile(path.join(__dirname, "assistant.html"));
    return ready;
  }
  function reset() {
    clearTimeout(ttl);
    clearTimeout(closing);
    controller?.abort();
    controller = null;
    pending = null;
    escape(false);
    choices = [];
    history.cancelPlatform();
    completed = false;
    active = false;
  }
  function close() {
    reset();
    send("close");
    closing = setTimeout(
      () => {
        win?.hide();
        const next = queued;
        queued = null;
        if (next && Date.now() - next.time < 15000)
          notice(next.title, next.body);
      },
      config().motion ? 0 : 170,
    );
  }
  function timeout(ms) {
    clearTimeout(ttl);
    ttl = setTimeout(close, ms);
  }
  async function open(kind = "text") {
    if (active && !completed && win?.isVisible()) {
      if (!pending && !win.isFocused()) {
        target = getTarget();
        origin = screen.dipToScreenPoint(screen.getCursorScreenPoint());
      }
      win.focus();
      if (kind === "voice") send("toggleVoice");
      else send("focus");
      return;
    }
    reset();
    active = true;
    target = getTarget();
    origin = screen.dipToScreenPoint(screen.getCursorScreenPoint());
    collapse();
    controller = new AbortController();
    const session = controller;
    apps.refresh();
    await ensure();
    if (controller !== session) return;
    resize(154);
    win.setIgnoreMouseEvents(false);
    win.show();
    win.focus();
    send("open", {
      kind,
      target: control.title(target),
      motion: config().motion,
      provider: config().provider,
      transcriber: config().transcriber,
    });
  }
  async function notice(title, body) {
    await ensure();
    if (active) {
      queued = { title, body, time: Date.now() };
      return;
    }
    clearTimeout(closing);
    resize(98);
    win.setIgnoreMouseEvents(true);
    win.showInactive();
    send("notice", { title, body, motion: config().motion });
    timeout(config().bannerTime * 1000);
  }
  function answer(message, error = false, done = false) {
    clearTimeout(ttl);
    escape(false);
    completed = done;
    win.setIgnoreMouseEvents(done);
    if (!win.isVisible()) {
      if (done) win.showInactive();
      else {
        win.show();
        win.focus();
      }
    }
    send(done ? "done" : "answer", {
      message,
      error,
      read: config().readAloud && !error,
    });
    // Only passive feedback can expire. Editable views always stay open.
    if (done) timeout(1800);
  }
  function propose(item, job) {
    pending = { ...job, item };
    const source = item.steam
      ? " pela Steam"
      : item.file
        ? " · " + path.basename(item.file)
        : "";
    send("confirm", { message: "Abrir " + item.name + source + "?" });
  }
  async function execute(signal) {
    const job = pending;
    pending = null;
    if (!job) return;
    signal.throwIfAborted();
    if (job.op === "search" && job.spotify) {
      escape(true);
      send("work", { message: "Procurando a janela do Spotify…" });
      const current = control.spotifyWindow();
      if (!current && !job.item)
        throw Error(
          "O Spotify foi fechado. Diga “tente novamente” para reabrir.",
        );
      const destination = await control.activateSpotify(
        current,
        () => apps.open(job.item),
        signal,
      );
      signal.throwIfAborted();
      await control.perform(
        destination,
        { op: "search", spotify: true, text: job.text },
        config(),
        signal,
        () => win.hide(),
      );
      signal.throwIfAborted();
      return answer("Busca preenchida no Spotify", false, true);
    }
    if (job.op === "open") {
      win.hide();
      if (!(await apps.open(job.item)))
        throw Error("O Windows não conseguiu abrir o aplicativo.");
      signal.throwIfAborted();
      answer("Abrindo " + job.item.name, false, true);
      return;
    }
    escape(true);
    send("work", {
      message: job.op !== "type" ? "Movendo o ponteiro…" : "Digitando…",
    });
    await control.perform(target, job, config(), signal, () => win.hide());
    signal.throwIfAborted();
    answer(
      job.op === "click" ? "Clique concluído" : "Texto inserido",
      false,
      true,
    );
  }
  async function submit(input, signal) {
    const prefs = config();
    const request = history.request(input, prefs.provider);
    const local = parse(request.text);
    send("work", { message: local ? "Verificando…" : "Consultando o modelo…" });
    const job =
      local ||
      (await providers.ask(
        history.prompt(request.text, prefs.provider),
        prefs,
        signal,
      ));
    signal.throwIfAborted();
    if (job.answer) {
      if (!local) history.remember(request.text, job.answer, prefs.provider);
      return answer(job.answer);
    }
    if (job.op === "music" || (job.op === "search" && job.spotify)) {
      if (
        !job.text.trim() ||
        job.text.length > 240 ||
        /[\x00-\x1f]/.test(job.text)
      )
        throw Error(
          "Use uma música e um artista em uma linha de até 240 caracteres.",
        );
      if (!job.spotify) {
        history.waitForPlatform(job.text);
        return answer(
          "Onde buscar “" +
            job.text +
            "”? Responda “Spotify” para pesquisar no aplicativo.",
        );
      }
      const current = control.spotifyWindow();
      const { item } = current
        ? {}
        : await apps.lookup("Spotify", request.retry);
      signal.throwIfAborted();
      if (!current && (!item || !/^spotify(?: music)?$/i.test(item.name)))
        throw Error(
          "Não encontrei o Spotify. Abra o aplicativo e diga “tente novamente”.",
        );
      pending = { op: "search", spotify: true, text: job.text, item };
      send("confirm", {
        message:
          "Pesquisar “" +
          job.text +
          "” no Spotify? Vou abrir o app e substituir a busca atual. Você escolhe quando dar play.",
        draft: request.text,
      });
      return;
    }
    let description = "";
    if (job.op === "open") {
      const { item, choices: matches } = await apps.lookup(
        job.text,
        request.retry,
        job.steamOnly,
      );
      signal.throwIfAborted();
      if (!item) {
        if (!matches.length)
          throw Error(
            job.steamOnly
              ? "Jogo não encontrado nas bibliotecas locais da Steam."
              : "Não encontrei “" +
                  job.text +
                  "”. Tente um nome mais curto ou outro apelido.",
          );
        choices = matches;
        send("choose", {
          message: "Qual aplicativo você quer abrir?",
          names: matches.map(
            (a) =>
              a.name +
              (a.steam
                ? " · Steam"
                : a.file
                  ? " · " + path.basename(a.file)
                  : ""),
          ),
        });
        return;
      }
      if (!request.retry && !job.remote && item.exact && prefs.autoLaunch) {
        pending = { ...job, item };
        return execute(signal);
      }
      return propose(item, job);
    } else {
      if (!target || !control.title(target))
        throw Error("Ative o aplicativo e abra o assistente pelo atalho.");
      if (job.spotify && !control.spotify(target))
        throw Error("Deixe o Spotify em primeiro plano e use Ctrl + Alt + G.");
      if (job.op === "type" || job.op === "search") {
        if (!job.text || job.text.length > 800 || /[\x00-\x1f]/.test(job.text))
          throw Error("Use uma linha de até 800 caracteres.");
        description =
          (job.op === "search" ? "Clicar na busca e inserir “" : "Digitar “") +
          job.text +
          "”";
      } else if (job.op === "click") {
        if (!job.text && job.x == null) Object.assign(job, origin);
        description = job.text
          ? "Clicar em “" + job.text + "”"
          : "Clicar no ponto " + job.x + ", " + job.y;
      } else throw Error("Peça uma ação por vez.");
      pending = job;
      description += " em " + control.title(target) + "?";
    }
    send("confirm", { message: description });
  }
  async function action(event, op, value) {
    if (event.sender !== win?.webContents) return;
    if (op === "close") return close();
    if (op === "size" && Number.isFinite(value)) {
      resize(Math.max(64, value));
      return;
    }
    if (!active || completed) return;
    if (op === "settings") {
      close();
      settings();
      return;
    }
    if (op === "typing") {
      clearTimeout(ttl);
      return;
    }
    if (op === "choose" && Number.isInteger(value) && choices[value]) {
      propose(choices[value], { op: "open" });
      choices = [];
      return;
    }
    if (op === "edit") {
      pending = null;
      choices = [];
      send("edit");
      return;
    }
    if (op === "warm") {
      clearTimeout(ttl);
      if (config().transcriber === "local") providers.warm().catch(() => {});
      return;
    }
    if (!["yes", "text", "audio"].includes(op) || (op === "yes" && !pending))
      return;
    clearTimeout(ttl);
    controller?.abort();
    controller = new AbortController();
    const { signal } = controller;
    try {
      if (op === "yes") {
        await execute(signal);
        return;
      }
      pending = null;
      choices = [];
      if (op === "audio") {
        if (
          !(value instanceof ArrayBuffer) ||
          value.byteLength > 16000 * 2 * 31 ||
          value.byteLength < 4800
        )
          throw Error("Áudio inválido.");
        send("work", { message: "Transcrevendo em português…" });
        value = await providers.transcribe(value, config(), signal);
        signal.throwIfAborted();
        send("transcript", { text: value });
      }
      if (typeof value === "string" && value.trim() && value.length <= 1000)
        await submit(value.trim(), signal);
      else throw Error("Use um comando de até 1000 caracteres.");
    } catch (e) {
      if (!signal.aborted) answer(e.message || "A solicitação falhou.", true);
    }
  }
  ipcMain.on("assistant", action);
  if (config().aiKeys) apps.refresh();
  return {
    open,
    notice,
    clear() {
      queued = null;
      history.clear();
      close();
    },
    dispose() {
      history.clear();
      reset();
      providers.stop();
      win?.destroy();
      ipcMain.removeListener("assistant", action);
    },
  };
};
