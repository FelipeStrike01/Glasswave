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
      assert.equal(rect.y + rect.height, 768 - bar - bottom - (start ? 0 : 9));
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

const { appId } = require("../src/dock/panel-model");
const { validate } = require("../src/settings/preferences");
test("O ID mantém o identificador do Windows e omite diretórios locais", () => {
  const key = "C:\\Users\\Perfil\\Apps\\Musica.exe";
  assert.equal(appId({ key, appId: "Music.App!Player" }), "Music.App!Player");
  const id = appId({ key });
  assert.match(id, /^Musica\.[0-9a-f]{8}$/);
  assert.notEqual(id, appId({ key: "D:\\Apps\\Musica.exe" }));
});
test("Widgets limitam IDs, nomes e ações nos perfis importados", () => {
  const widgets = [
    null,
    { id: "" },
    { id: "a\nb" },
    { id: "app", label: "  Mix  ", action: "audio" },
    { id: "app" },
    ...Array.from({ length: 8 }, (_, i) => ({
      id: String(i),
      action: "outro",
      label: "a".repeat(50),
    })),
  ];
  const prefs = validate({ widgets, spotlight: false, replaceStart: false });
  assert.equal(prefs.widgets.length, 6);
  assert.deepEqual(prefs.widgets[0], {
    id: "app",
    label: "Mix",
    action: "audio",
  });
  assert.equal(prefs.widgets[1].action, "focus");
  assert.equal(prefs.widgets[1].label.length, 32);
  assert.equal(prefs.spotlight, false);
  assert.equal(prefs.replaceStart, false);
  assert.deepEqual(validate({ widgets: "app" }).widgets, []);
});
