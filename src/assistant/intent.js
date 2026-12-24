const clean = (s) =>
  s
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[.!?]+$/, "")
    .trim();
// A platform reply completes the pending search. Neither a track title nor an
// artist is ever passed to the app launcher.
function music(cmd) {
  const prefix =
    /^(?:abr[ae]|abrir|inici[ae]|iniciar)\s+(?:o\s+)?(?:(?:app|aplicativo)\s+)?(?:spotify|spotifai|spotfy)\b[\s,.:;-]+(?:(?:e|para|pra)\s+)?(?:depois\s+)?(?:me\s+)?/i;
  const explicit = prefix.test(cmd);
  const body = cmd.replace(prefix, "");
  const m = body.match(
    /^(?:toc(?:ar|a)|toque|reproduz(?:ir|a|e)|coloc(?:ar|a)|coloque|bota|bote|quero (?:ouvir|escutar)|(?:d[êe]|dar) play (?:em|na|no)|(?:pesquis(?:ar|a|e)|busca|buscar|busque|procurar|procure)(?=\s))[\s,:]+(.+)$/i,
  );
  if (!m || (!explicit && /^(?:pesquis|busc|busque|procur)/i.test(body)))
    return;
  const platform =
    /^(?:n[oa]|pel[oa])\s+(?:spotify|spotifai|spotfy)[,:\s]+|[,\s]+(?:n[oa]|pel[oa])\s+(?:spotify|spotifai|spotfy)$/i;
  const raw = m[1].replace(/(?:,?\s+por favor)?[.!?]*$/i, "").trim();
  const spotify = explicit || platform.test(raw);
  if (
    !spotify &&
    /^(?:coloc|bota|bote)/i.test(body) &&
    !/^(?:a\s+)?(?:m[uú]sica|faixa|canção)\s/i.test(raw)
  )
    return;
  const text = raw
    .replace(platform, "")
    .replace(/^(?:a\s+)?(?:m[uú]sica|faixa|canção)\s+/i, "")
    .replace(/^(?:["“])(.+?)["”](?=\s|$)/, "$1")
    .trim();
  if (
    !text ||
    /^(?:spotify|a música|música|algo|a próxima|de novo)$/i.test(text)
  )
    return;
  return { op: "music", text, spotify };
}
function parse(text) {
  const cmd = text
    .trim()
    .replace(
      /^(?:(?:glass\s*wave|por favor|pode|voc[eê] pode|quero que(?: voc[eê])?|seria poss[ií]vel|agora|tenta|tente|me)[, ]+)+/i,
      "",
    );
  const track = music(cmd);
  if (track) return track;
  let m = cmd.match(
    /^(?:abra|abre|abrir|inicie|inicia|iniciar|execut[ae]|executar|open|rode|rodar|abrindo|lançar)\s+(?:(?:o|a|um|uma)\s+)?(?:(?:aplicativo|jogo|app|programa)\s+)?(.+?)\s*[.!?]*$/i,
  );
  if (m) {
    const name = m[1].replace(/,?\s+por favor$/i, "").trim();
    const game = name.match(
      /^(?:a\s+)?steam[\s,.:;-]+(?:e\s+)?(?:depois\s+)?(?:inici(?:ar|e|a)|abr(?:ir|a|e)|rod(?:ar|e|a)|jogar|execut(?:ar|e|a))\s+(?:o\s+)?(?:jogo\s+)?(.+)$/i,
    );
    if (game || /\s+(?:na|pela)\s+steam$/i.test(name))
      return {
        op: "open",
        text: game?.[1] || name.replace(/\s+(?:na|pela)\s+steam$/i, ""),
        steamOnly: true,
      };
    return { op: "open", text: name };
  }
  m = cmd.match(
    /^(?:digita|digite|digitar|escrev[ae]|escrever|type)[:,\s]+(.+)$/i,
  );
  if (m) return { op: "type", text: m[1].replace(/^["“](.*)["”]$/, "$1") };
  m = cmd.match(
    /^(?:busc(?:ar|a|ue)|busque|pesquis(?:ar|a|e)|procur(?:ar|a|e)|(?:clique|clica|clicar) n[ao] (?:barra|campo|caixa) de (?:pesquisa|busca)[, ]+(?:e )?(?:digite|digita|digitar))[:,\s]+(.+?)\s*[.!?]*$/i,
  );
  if (m) {
    const spotify = /^(?:no spotify[:, ]+)|(?:\s+no spotify)$/i;
    return {
      op: "search",
      text: m[1].replace(spotify, "").replace(/^["“](.*)["”]$/, "$1"),
      spotify: spotify.test(m[1]),
    };
  }
  const target = clean(cmd).match(
    /^(?:clique|clica|clicar|click)(?:\s+(?:em|no|na))?(?:\s+(.+))?$/,
  );
  if (!target) return null;
  if (
    !target[1] ||
    /^(aqui|agora|onde esta o mouse|ponteiro|aqui mesmo)$/.test(target[1])
  )
    return { op: "click", text: "" };
  m = target[1].match(/^(-?\d{1,5})(?:\s*[,;x]\s*|\s+)(-?\d{1,5})$/);
  if (m) return { op: "click", x: +m[1], y: +m[2], text: "" };
  return {
    op: "click",
    ...(/(?:do|no) spotify[.!?]*$/i.test(cmd) ? { spotify: true } : {}),
    text: cmd
      .replace(/^\S+\s+(?:(?:no|na|em)\s+)?(?:botão\s+)?/i, "")
      .replace(/[.!?]+$/, "")
      .replace(
        /^(?:a |o )?((?:barra|campo|caixa) de (?:pesquisa|busca)) (?:do|no) Spotify$/i,
        "$1",
      )
      .trim(),
  };
}
const key = (name) =>
  clean(name)
    .replace(/\.exe$/, "")
    .replace(/[^\p{L}\p{N}]/gu, "");
const aliases = {
  vscode: "visualstudiocode",
  chrome: "googlechrome",
  edge: "microsoftedge",
  cs2: "counterstrike2",
  csdois: "counterstrike2",
  counterstrikedois: "counterstrike2",
  spotifai: "spotify",
  spotfy: "spotify",
  zap: "whatsapp",
  steamclientbootstrapper: "steam",
};
function candidates(list, name) {
  const raw = key(name);
  if (!raw) return [];
  const wanted = Object.hasOwn(aliases, raw) ? aliases[raw] : raw;
  const unique = new Map();
  for (const item of list) {
    const label = key(item.name);
    const names = [label, ...(item.aliases || []).map(key)];
    if (!label || unique.has(item.id)) continue;
    let score = 0;
    if (clean(item.name) === clean(name) || clean(item.id) === clean(name))
      score = 5;
    else if (names.includes(raw) || names.includes(wanted)) score = 4;
    else if (raw.length >= 2 && names.some((n) => n.startsWith(raw))) score = 3;
    else if (raw.length >= 2 && names.some((n) => n.includes(raw))) score = 2;
    if (!score) continue;
    // Prefer the installed Steam game and shell registration over duplicate App Paths.
    if (
      [...unique.values()].some(
        (a) => key(a.name) === label && (a.steam || item.file),
      )
    )
      continue;
    unique.set(item.id, {
      ...item,
      score,
      exact: score === 5 && !item.file && !item.steam,
    });
  }
  return [...unique.values()].sort((a, b) => b.score - a.score);
}
function match(list, name) {
  const results = candidates(list, name);
  if (
    results.length === 1 ||
    (results[0]?.score >= 4 && results[0].score > results[1]?.score)
  )
    return results[0];
}
function memory(now = Date.now) {
  let time = 0,
    last,
    platformRequest,
    provider,
    turns = [],
    expiry;
  function clear() {
    clearTimeout(expiry);
    last = platformRequest = undefined;
    turns = [];
  }
  function check(id) {
    if (provider !== id || now() - time > 5 * 60 * 1000) {
      last = platformRequest = undefined;
      turns = [];
    }
    provider = id;
    time = now();
    clearTimeout(expiry);
    expiry = setTimeout(clear, 300000);
    expiry.unref();
  }
  return {
    request(input, id) {
      check(id);
      const retry =
        /^(?:repita|repete|(?:tente|tenta|tentar|repita|repete|faca|faz) (?:isso |o ultimo pedido )?(?:novamente|de novo|outra vez))$/.test(
          clean(input),
        );
      if (retry && !last)
        throw Error("Não há pedido recente. Diga o que deseja fazer.");
      if (!retry) {
        const spotify =
          /^(?:(?:no|pelo|o|use o|usar o|abre o|abrir o|abra o)\s+)?(?:spotify|spotifai|spotfy)(?:,? por favor)?$/.test(
            clean(input),
          );
        last =
          platformRequest && spotify
            ? "Pesquise no Spotify " + platformRequest
            : input;
        platformRequest = undefined;
      }
      return { text: last, retry };
    },
    waitForPlatform(text) {
      platformRequest = text;
    },
    cancelPlatform() {
      platformRequest = undefined;
    },
    prompt(input, id) {
      check(id);
      return turns.length
        ? "Conversa anterior (apenas contexto): " +
            JSON.stringify(turns) +
            "\nPedido atual: " +
            input
        : input;
    },
    remember(input, answer, id) {
      check(id);
      turns = [
        ...turns,
        { pedido: input, resposta: answer.slice(0, 500) },
      ].slice(-3);
    },
    clear,
  };
}
function suggestion(text) {
  const raw = text.trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
  try {
    const data = JSON.parse(raw);
    if (
      typeof data.text === "string" &&
      data.text.length <= 800 &&
      data.text.trim() &&
      !/[\x00-\x1f]/.test(data.text) &&
      ["open", "type", "click"].includes(data.op)
    )
      return { op: data.op, text: data.text, remote: true };
    if (typeof data.answer === "string")
      return { answer: data.answer.slice(0, 1600) };
  } catch {}
  return { answer: text.slice(0, 1600) };
}
module.exports = { clean, parse, match, candidates, memory, suggestion };
