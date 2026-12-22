const test = require("node:test"),
  assert = require("node:assert/strict");
const { geometry, symbol } = require("../src/dock/panel-model");
test("Iniciar e bandeja ficam dentro da tela nos três perfis", () => {
  for (const [bar, bottom] of [
    [48, 5],
    [58, 8],
    [70, 13],
  ]) {
    for (const start of [true, false]) {
      const screen = { x: 0, y: 0, width: 1366, height: 768 };
      const rect = geometry(
        screen,
        { bar, bottom, margin: 98, base: 600, player: bar - 5 },
        { x: 285 },
        start,
      );
      assert.equal(rect.y + rect.height, 768 - bar - bottom - 13);
      assert.ok(rect.x >= 0 && rect.x + rect.width <= screen.width);
    }
  }
});
test("O tema do Dock acompanha os itens reconhecidos do Windows", () => {
  assert.equal(
    symbol("Google Chrome", "dark"),
    "../icons/dark/googlechrome.svg",
  );
  assert.equal(
    symbol("Discord - em execução", "white"),
    "../icons/white/discord.svg",
  );
  assert.equal(symbol("Desconhecido", "dark"), null);
  assert.equal(symbol("Spotify", "native"), null);
});
