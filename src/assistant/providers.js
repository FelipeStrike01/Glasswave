const path = require("node:path"),
  fs = require("node:fs"),
  os = require("node:os");
const { spawn, execFile } = require("node:child_process");

const { app, safeStorage } = require("electron");
const { WhisperServer } = require("./whisper"),
  { wave } = require("./speech");
const { suggestion } = require("./intent");
const profiles = {
  openai: ["https://api.openai.com/v1", "gpt-4.1-mini"],
  xai: ["https://api.x.ai/v1", "grok-4-1-fast-non-reasoning"],
  openrouter: ["https://openrouter.ai/api/v1", "openai/gpt-4.1-mini"],
};
const instructions =
  'Você é o Glasswave. Responda em português com JSON apenas, sem markdown. Não use ferramentas nem execute nada. Para conversa use {"answer":"resposta breve"}. Para um pedido claro de ação única no computador, proponha {"op":"open","text":"nome do aplicativo"}, {"op":"click","text":"nome exato do controle"} ou {"op":"type","text":"texto literal em uma linha"}. Nunca proponha comandos de terminal ou sequências de ações. Se faltar informação, pergunte.';
function codexPath() {
  const root = path.join(
    process.env.LOCALAPPDATA || "",
    "OpenAI",
    "Codex",
    "bin",
  );
  if (fs.existsSync(root)) {
    const files = fs
      .readdirSync(root)
      .map((d) => path.join(root, d, "codex.exe"))
      .filter((f) => fs.existsSync(f));
    if (files.length)
      return files.sort(
        (a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs,
      )[0];
  }
  return process.env.PATH.split(";")
    .filter((d) => path.isAbsolute(d))
    .map((d) => path.join(d, "codex.exe"))
    .find((f) => fs.existsSync(f));
}
function runCodex(args, input, signal) {
  const file = codexPath();
  if (!file) throw Error("Instale o Codex CLI oficial para usar o ChatGPT.");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "glasswave-"));
  return new Promise((resolve, reject) => {
    const proc = execFile(
      file,
      args,
      {
        windowsHide: true,
        signal,
        cwd: dir,
        timeout: 60000,
        maxBuffer: 1024 * 1024,
      },
      (err, out, status) => {
        if (err)
          reject(
            Error(
              err.killed
                ? "O ChatGPT demorou a responder. Tente novamente ou use um comando direto."
                : /quota|rate.limit|usage.limit/i.test(status || "")
                  ? "Limite de uso do ChatGPT atingido. Os comandos diretos continuam disponíveis."
                  : "Não foi possível conectar. Confira o login e a versão do Codex CLI.",
            ),
          );
        else resolve(input ? out : out + status);
      },
    );
    proc.stdin.on("error", () => {});
    proc.stdin.end(input);
  }).finally(() => fs.rmSync(dir, { recursive: true, force: true }));
}
async function store() {
  const file = path.join(app.getPath("userData"), "connections.dat");
  let values = {};
  if (fs.existsSync(file)) {
    if (!(await safeStorage.isAsyncEncryptionAvailable()))
      throw Error("Proteção do Windows indisponível.");
    values = JSON.parse(
      (await safeStorage.decryptStringAsync(fs.readFileSync(file))).result,
    );
  }
  return {
    values,
    async save() {
      if (!(await safeStorage.isAsyncEncryptionAvailable()))
        throw Error("Proteção do Windows indisponível.");
      fs.writeFileSync(
        file + ".tmp",
        await safeStorage.encryptStringAsync(JSON.stringify(values)),
      );
      fs.renameSync(file + ".tmp", file);
    },
  };
}
async function profile(id) {
  if (!Object.hasOwn(profiles, id)) throw Error("Provedor inválido.");
  const v = (await store()).values[id] || {};
  return {
    base: profiles[id][0],
    model: v.model || profiles[id][1],
    key: v.key,
  };
}
let saving = Promise.resolve();
function configure(value) {
  const result = saving.then(() => connection(value));
  saving = result.catch(() => {});
  return result;
}
async function connection({ id, op, key, model }) {
  if (id === "codex") {
    if (op === "login") {
      const file = codexPath();
      if (!file) throw Error("Instale o Codex CLI.");
      const child = spawn(file, ["login"], {
        windowsHide: true,
        cwd: os.tmpdir(),
        stdio: "ignore",
        timeout: 180000,
      });
      child.on("error", () => {});
      return { message: "Conclua o login no navegador e verifique a conexão." };
    }
    const signed = /ChatGPT/i.test(await runCodex(["login", "status"]));
    return {
      signed,
      message: signed
        ? "ChatGPT conectado via Codex"
        : "Entre com o ChatGPT pelo Codex.",
    };
  }
  const old = await profile(id);
  if (op === "save" || op === "clear") {
    const db = await store();
    if (op === "clear") delete db.values[id];
    else {
      if (!/^[\w.:/@-]{1,140}$/.test(model))
        throw Error("Confira o ID do modelo.");
      if (key && !/^\S{8,1024}$/.test(key))
        throw Error("Confira a chave de API.");
      db.values[id] = { model, key: key || old.key };
    }
    await db.save();
  }
  const p = await profile(id);
  return {
    model: p.model,
    signed: !!p.key,
    message: p.key
      ? "Chave salva com proteção do Windows"
      : "Informe a chave de API.",
  };
}
function request(p, protocol, input) {
  const isChat = protocol === "chat";
  return {
    url: p.base + (isChat ? "/chat/completions" : "/responses"),
    body: {
      model: p.model,
      ...(isChat
        ? {
            messages: [
              { role: "system", content: instructions },
              { role: "user", content: input },
            ],
          }
        : { instructions, input, store: false }),
    },
  };
}
async function post(url, body, key, signal) {
  if (!key)
    throw Error("Configure a chave de API em Preferências → Assistente.");
  const json = !(body instanceof FormData);
  const res = await fetch(url, {
    method: "POST",
    body: json ? JSON.stringify(body) : body,
    headers: {
      Authorization: "Bearer " + key,
      ...(json ? { "Content-Type": "application/json" } : {}),
    },
    redirect: "error",
    signal: AbortSignal.any([signal, AbortSignal.timeout(45000)]),
  });
  if (!res.ok)
    throw Error(
      "API retornou " + res.status + ". Confira o modelo, o formato e a chave.",
    );
  return res.json();
}
async function ask(input, config, signal) {
  if (config.provider === "local")
    return {
      answer:
        "Experimente “abra Spotify”, “clique em Salvar” ou “digite bom dia”. Para conversar, conecte um modelo nas preferências.",
    };
  if (config.provider === "codex") {
    const answer = await runCodex(
      [
        "exec",
        "--sandbox",
        "read-only",
        "--skip-git-repo-check",
        "--ephemeral",
        "--ignore-user-config",
        "--no-subagents",
        "-c",
        "features.shell_tool=false",
        "-",
      ],
      instructions + "\nPedido: " + input,
      signal,
    );
    if (!answer.trim())
      throw Error("O ChatGPT não devolveu uma resposta. Tente novamente.");
    return suggestion(answer);
  }
  const p = await profile(config.provider),
    r = request(p, config.protocol, input);
  const data = await post(r.url, r.body, p.key, signal);
  const text =
    data.choices?.[0]?.message?.content ||
    data.output_text ||
    data.output
      ?.flatMap((x) => x.content || [])
      .find((x) => x.type === "output_text")?.text;
  if (!text) throw Error("Modelo sem resposta de texto.");
  return suggestion(text);
}
let engine, idle;
function stop() {
  clearTimeout(idle);
  engine?.close();
  engine = null;
}
function warm() {
  const dir = path.join(
    app?.isPackaged
      ? process.resourcesPath
      : path.resolve(__dirname, "../../native"),
    "whisper",
  );
  engine ??= new WhisperServer(dir);
  if (!engine.available())
    return Promise.reject(Error("Whisper Small ausente nesta compilação."));
  clearTimeout(idle);
  idle = setTimeout(stop, 180000);
  return engine.start();
}
async function transcribe(samples, config, signal) {
  const form = new FormData();
  const bytes = Buffer.from(
    wave(Buffer.from(samples), 16000).split(",")[1],
    "base64",
  );
  form.append("file", new Blob([bytes], { type: "audio/wav" }), "voz.wav");
  form.append("language", "pt");
  form.append("temperature", "0");
  form.append("response_format", "json");
  let data;
  if (config.transcriber === "openai") {
    form.append("model", "gpt-4o-transcribe");
    form.append(
      "prompt",
      "Comandos em português do Brasil. Glasswave, Spotify, Discord, Chrome, ChatGPT, WhatsApp, Steam.",
    );
    data = await post(
      profiles.openai[0] + "/audio/transcriptions",
      form,
      (await profile("openai")).key,
      signal,
    );
  } else {
    const url = await warm();
    const res = await fetch(url + "/inference", {
      method: "POST",
      body: form,
      signal: AbortSignal.any([signal, AbortSignal.timeout(45000)]),
      redirect: "error",
    });
    if (!res.ok) throw Error("O Whisper não conseguiu processar o áudio.");
    data = await res.json();
  }
  const text = data.text?.trim();
  if (!text || /^\[.*\]$/.test(text))
    throw Error("Não ouvi uma frase. Tente novamente.");
  return text;
}
module.exports = { configure, ask, transcribe, warm, stop, request };
