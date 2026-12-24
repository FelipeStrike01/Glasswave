const { test } = require("node:test"),
  assert = require("node:assert/strict");
const { parse, match, suggestion } = require("../src/assistant/intent"),
  { validate } = require("../src/settings/preferences");
const { request } = require("../src/assistant/providers");
test("Português direto, pontuação de voz, acentos e telas à esquerda", () => {
  assert.deepEqual(parse("Abra o Spotify."), { op: "open", text: "Spotify" });
  assert.deepEqual(parse("Clique no botão Próximo."), {
    op: "click",
    text: "Próximo",
  });
  assert.deepEqual(parse("clique em -340, 828"), {
    op: "click",
    text: "",
    x: -340,
    y: 828,
  });
  assert.deepEqual(parse("Digite: Olá, Heloísa!"), {
    op: "type",
    text: "Olá, Heloísa!",
  });
  assert.equal(parse("Qual a capital do Brasil?"), null);
});
test("Abertura exata e parcial não confundem aplicativos com o mesmo prefixo", () => {
  const list = [
    { name: "Fotos", id: "1" },
    { name: "Fotos Pro", id: "2" },
  ];
  assert.equal(match(list, "fóTos").id, "1");
  assert.equal(match(list, "Fot"), undefined);
  assert.equal(match(list, "Pro").exact, false);
});
test("Propostas de IA descartam comandos, coordenadas, IDs e campos de autorização", () => {
  assert.equal(suggestion('{"op":"run","text":"test"}').op, undefined);
  assert.equal(suggestion('{"op":"type","text":"uma\\nlinha"}').op, undefined);
  assert.deepEqual(
    suggestion('{"op":"open","text":"Fotos","id":32,"auto":true}'),
    { op: "open", text: "Fotos", remote: true },
  );
  assert.equal(suggestion('{"answer":"Tudo certo."}').answer, "Tudo certo.");
});
test("Nenhuma chave ou endpoint externo entra no perfil", () => {
  const prefs = validate({
    provider: "other",
    protocol: "foo",
    apiKey: "test",
    quietBanners: 1,
  });
  assert.equal(prefs.provider, "local");
  assert.equal(prefs.protocol, "responses");
  assert.equal(prefs.mirror, false);
  assert.equal(prefs.quietBanners, false);
  assert.equal("apiKey" in prefs, false);
});
test("Dois formatos de API e uma única solicitação de texto", () => {
  const p = {
    base: "https://example.invalid/v1",
    model: "demo",
    key: "private-value",
  };
  for (const mode of ["responses", "chat"]) {
    const { url, body } = request(p, mode, "olá");
    assert.equal(
      url,
      p.base + (mode === "chat" ? "/chat/completions" : "/responses"),
    );
    assert.equal(body.input ?? body.messages[1].content, "olá");
    assert.ok(!JSON.stringify(body).includes(p.key));
  }
});
