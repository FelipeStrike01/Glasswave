const test = require("node:test"),
  assert = require("node:assert/strict");
const {
  groups,
  defaults,
  validate,
  inPeriod,
} = require("../src/settings/preferences");
const {
  obstructed,
  createVisibility,
  reservedHeight,
} = require("../src/dock/dock-visibility");
const Spring = require("../src/shared/spring"),
  hover = require("../src/player/hover");
const monitor = { x: 0, y: 0, right: 1920, bottom: 1080 },
  bar = { x: 620, y: 1014, right: 1300, bottom: 1072 };
test("Todos os campos têm valor inicial válido e chave única", () => {
  assert.deepEqual(validate(defaults), defaults);
  assert.equal(
    groups.flatMap((g) => g[1]).length,
    Object.keys(defaults).length,
  );
});
test("Perfis não podem inserir comandos ou ultrapassar limites", () => {
  const p = validate({
    zoom: -20,
    height: 500,
    density: Infinity,
    source: "one\nnext",
    extra: true,
    accent: "tomato",
    palette: "error",
  });
  assert.equal(p.zoom, 0);
  assert.equal(p.height, 72);
  assert.equal(p.source, "auto");
  assert.equal(p.density, defaults.density);
  assert.equal(p.extra, undefined);
  assert.equal(p.accent, defaults.accent);
  assert.equal(p.palette, "wall");
});
test("Agendamento normal, noturno e desativado", () => {
  assert(inPeriod(22, 20, 7));
  assert(inPeriod(3, 20, 7));
  assert(!inPeriod(7, 20, 7));
  assert(!inPeriod(8, 7, 7));
  assert(inPeriod(7, 7, 12));
});
for (const [name, frame, max, min, result] of [
  ["maximizada", [0, 0, 1920, 1040], true, false, true],
  ["tela cheia", [0, 0, 1920, 1080], false, false, true],
  ["minimizada", [0, 0, 1920, 1040], true, true, false],
  ["outro monitor", [1920, 0, 3840, 1080], true, false, false],
  ["área livre", [0, 0, 1200, 1000], false, false, false],
  ["sobreposição", [610, 440, 1310, 1020], false, false, true],
])
  test("Dock e janela " + name, () =>
    assert.equal(obstructed([{ frame, min, max }], monitor, bar), result),
  );
test("Trajeto a partir do canto, menu e retorno ao desktop", () => {
  const decide = createVisibility(),
    point = (x, y, now, overlap = true, menu = false) =>
      decide({
        pointer: { x, y },
        now,
        overlap,
        menu,
        monitor: { x: 0, y: 0, width: 1920, height: 1080 },
        bounds: { x: 520 },
        layout: {
          margin: 100,
          base: 680,
          player: 50,
          pad: 10,
          bar: 58,
          bottom: 8,
        },
      });
  assert(!point(200, 500, 0));
  assert(point(0, 1079, 1));
  assert(point(400, 1050, 200));
  assert(point(750, 1050, 310));
  assert(point(755, 600, 760, true, true));
  assert(point(755, 500, 800));
  assert(!point(755, 500, 1000));
  assert(point(755, 500, 1010, false));
});
test("Mola mantém a velocidade na reversão e estabiliza", () => {
  const s = new Spring(0, 0.3);
  s.target = 1;
  s.step(0.025);
  const v = s.velocity;
  s.target = 0;
  assert.equal(s.velocity, v);
  for (let n = 0; n < 150; n++) s.step(1 / 60);
  assert.equal(s.value, 0);
  assert(!s.moving);
});
test("Parâmetros compartilhados de movimento são finitos e estáveis", () => {
  assert(Object.isFrozen(Spring.response));
  for (const response of Object.values(Spring.response)) {
    assert(Number.isFinite(response) && response > 0 && response < 2);
    for (const hz of [60, 120, 144]) {
      const spring = new Spring(0, response);
      spring.target = 1;
      for (let i = 0; i < hz * 3; i++) spring.step(1 / hz);
      assert.equal(spring.value, 1);
      assert(!spring.moving);
    }
  }
});
test("O trajeto entre os painéis mantém a expansão", () => {
  const card = { x: 22, y: 10, width: 376, height: 548 };
  assert(hover({ x: 405, y: 250 }, card, false, true, true).inside);
  assert(!hover({ x: 405, y: 250 }, card, false, true, false).inside);
  assert(hover({ x: 210, y: 3 }, card, true, false).intercept);
});

test("Dock fixo reserva altura, margem e folga na escala física", () => {
  const prefs = { ...defaults, hide: "always" };
  assert.equal(reservedHeight(prefs, 1), 70);
  assert.equal(reservedHeight(prefs, 1.25), 88);
  assert.equal(reservedHeight({ ...prefs, height: 72, gap: 14 }, 1.5), 135);
  assert.equal(reservedHeight({ ...prefs, nativeBar: true }, 1), 0);
  for (const hide of ["smart", "edge"])
    assert.equal(reservedHeight({ ...prefs, hide }, 1), 0);
});
test("Perfis antigos mantêm a escolha de barra e respeitam a nova opção", () => {
  assert.equal(validate({ dock: false }).nativeBar, true);
  assert.equal(validate({ dock: true }).nativeBar, false);
  assert.equal(validate({ dock: false, nativeBar: false }).nativeBar, false);
});
