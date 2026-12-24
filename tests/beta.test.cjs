const { test } = require("node:test");
const assert = require("node:assert/strict");
const { memory, parse, match, candidates } = require("../src/assistant/intent");
const { manifest } = require("../src/assistant/catalog");
const trajectory = require("../src/assistant/trajectory");
const hover = require("../src/player/hover");

test("Abertura local aceita pedidos naturais e pontuação do Whisper", () => {
  for (const cmd of [
    "Abrir o Spotify.",
    "Quero que você abra Spotify",
    "Você pode abrir o aplicativo Spotify, por favor?",
  ]) {
    assert.deepEqual(parse(cmd), { op: "open", text: "Spotify" });
  }
});
test("Steam usa o ID instalado e rejeita manifestos incompletos e divergentes", () => {
  const data = '"appid" "730" "name" "Counter-Strike 2" "StateFlags" "4"';
  const game = manifest("730", data);
  assert.equal(manifest("731", data), undefined);
  assert.equal(manifest("730", data.replace('"4"', '"2"')), undefined);
  assert.equal(manifest("730/foo", data), undefined);
  for (const cmd of [
    "Abrir Steam iniciar Counter-Strike 2",
    "Abra a Steam e inicie o CS2",
    "Abrir Counter Strike dois pela Steam.",
  ]) {
    const job = parse(cmd);
    assert(job.steamOnly);
    assert.equal(match([game], job.text).steam, "730");
  }
});
test("Nomes repetidos não abrem um app diferente sem confirmar", () => {
  const items = [
    { name: "Spotify", id: "store" },
    { name: "Spotify", file: "test.exe", id: "exe:test" },
    { name: "Spotify Lite", id: "lite" },
  ];
  assert.equal(match(items, "spotify").id, "store");
  assert(!match(items, "Spot"));
  assert.equal(candidates(items, "spot").length, 2);
  assert(!match(items, "spotifai").exact);
  assert(
    !match(
      [
        { name: "App", id: "1" },
        { name: "App", id: "2" },
      ],
      "app",
    ),
  );
});
test("Pesquisa requer intenção explícita e digitar preserva o texto literal", () => {
  assert.deepEqual(parse("Pesquise Tempo Perdido no Spotify"), {
    op: "search",
    text: "Tempo Perdido",
    spotify: true,
  });
  assert.deepEqual(
    parse("Clique na barra de pesquisa e digite Tempo Perdido"),
    { op: "search", text: "Tempo Perdido", spotify: false },
  );
  assert.deepEqual(parse("Digite Tempo Perdido"), {
    op: "type",
    text: "Tempo Perdido",
  });
  assert.equal(
    parse("Clique na barra de pesquisa do Spotify").text,
    "barra de pesquisa",
  );
});
test("Tente novamente é local, expira e não mistura provedores", () => {
  let now = 1;
  const m = memory(() => now);
  m.request("digite um texto", "a");
  assert.deepEqual(m.request("Tente novamente.", "a"), {
    text: "digite um texto",
    retry: true,
  });
  assert.equal(m.prompt("pergunta", "a"), "pergunta");
  m.remember("pergunta", "resposta", "a");
  assert.match(m.prompt("e depois?", "a"), /resposta/);
  assert.equal(m.prompt("outra", "b"), "outra");
  assert.throws(() => m.request("tenta de novo", "b"));
  m.request("abra algo", "b");
  now += 300001;
  assert.throws(() => m.request("repita", "b"));
});
test("Cantos transparentes, margem e travessão da pílula deixam o clique passar", () => {
  const small = { x: 87, y: 10, width: 246, height: 42, radius: 21 };
  for (const [x, y] of [
    [88, 11],
    [332, 51],
    [210, 3],
    [210, 54],
    [340, 20],
  ]) {
    assert(!hover({ x, y }, small, false, false, false, true).intercept);
  }
  assert(hover({ x: 210, y: 22 }, small, false, false, false, true).intercept);
  const line = { x: 176, y: 4, width: 68, height: 4, radius: 2 };
  const result = hover({ x: 210, y: 5 }, line, true, false, false, true);
  assert(result.inside && !result.intercept);
  assert(!hover({ x: 210, y: 20 }, line, true, false, false, true).inside);
});
test("Ponteiro acelera e para sem salto ou ultrapassagem em cada eixo", () => {
  const start = { x: 0, y: 0 };
  for (const end of [
    { x: 1300, y: 620 },
    { x: 0, y: 650 },
    { x: -900, y: 1 },
    start,
  ]) {
    const at = trajectory(start, end);
    assert.deepEqual(at(0), start);
    assert.deepEqual(at(1), end);
    for (let i = 1; i <= 100; i++) {
      const a = at((i - 1) / 100),
        b = at(i / 100);
      for (const k of ["x", "y"])
        assert(
          Math.abs(a[k]) <= Math.abs(b[k]) &&
            Math.abs(b[k]) <= Math.abs(end[k]),
        );
    }
  }
});

test("A música não entra no nome do aplicativo e a escolha de plataforma não vaza", () => {
  for (const cmd of [
    "Abrir o Spotify e tocar Tempo Perdido.",
    "Abre o Spotify, depois toca a música Tempo Perdido",
    "Toque Tempo Perdido no Spotify",
    "Reproduza no Spotify Tempo Perdido",
    "Abra o Spotify e pesquise Tempo Perdido",
  ])
    assert.deepEqual(parse(cmd), {
      op: "music",
      text: "Tempo Perdido",
      spotify: true,
    });
  const request = memory();
  request.request("Tocar Tempo Perdido", "local");
  request.waitForPlatform("Tempo Perdido");
  assert.equal(
    parse(request.request("Spotify", "local").text).text,
    "Tempo Perdido",
  );
  assert.equal(
    parse(request.request("Tente novamente", "local").text).text,
    "Tempo Perdido",
  );
  request.waitForPlatform("Título anterior");
  request.request("Abra o Steam", "local");
  assert.equal(request.request("Spotify", "local").text, "Spotify");
  request.clear();
});
