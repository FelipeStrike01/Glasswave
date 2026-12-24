const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const { EventEmitter, once } = require("node:events");
const { activity, discord, frame } = require("../src/integrations/discord");
const { applyKit, rewrite } = require("../src/integrations/install");
const { localBridge } = require("../src/integrations");
const { defaults, validate } = require("../src/settings/preferences");
const colors = require("../src/brand/colors.json");
const vm = require("node:vm");
const ini = [
  "[Setting]",
  "current_theme = marketplace",
  "color_scheme = ",
  "inject_theme_js = 1",
  "inject_css = 1",
  "replace_colors = 1",
  "overwrite_assets = 0",
  "[Preprocesses]",
  "expose_apis = 1",
  "[AdditionalOptions]",
  "extensions = example.js",
  "custom_apps = marketplace",
  "",
].join("\r\n");
const song = {
  uri: "spotify:track:" + "A".repeat(22),
  title: "Maré baixa",
  artist: "Estúdio",
  playlist: "Particular",
  cover: "https://i.scdn.co/image/" + "a".repeat(40),
  duration: 226000,
  position: 84000,
  playing: true,
};
const config = { ...defaults, richPresence: true, presenceColor: "ice" };
test("Perfil mantém música e playlist privadas por padrão. O relógio acompanha o seek.", () => {
  assert.equal(activity(song, defaults), null);
  assert.equal(activity({ ...song, uri: "spotify:ad:1" }, config), null);
  assert.equal(activity({ ...song, playing: false }, config), null);
  assert.equal(activity({ ...song, position: NaN }, config), null);
  const v = activity(song, config, 1000000);
  assert.deepEqual(v.timestamps, { start: 916, end: 1142 });
  assert.equal(v.state, "Estúdio · Spotify");
  assert.equal(v.assets.small_image, "gw_ice");
  assert.equal(v.assets.large_image, song.cover);
  const opted = activity(
    { ...song, cover: "https://bad.invalid" },
    { ...config, sharePlaylist: true },
  );
  assert.equal(opted.state, "Estúdio · Particular");
  assert.equal(opted.assets.large_image, "glasswave");
  assert.equal(validate({ presenceColor: "unknown" }).presenceColor, "mint");
  for (const id of Object.keys(colors))
    assert(
      fs.existsSync(
        path.join(__dirname, "../build/presence", "gw_" + id + ".png"),
      ),
    );
});
test("RPC processa mensagens fragmentadas, responde ao ping e limpa a atividade", () => {
  const pipe = new EventEmitter(),
    writes = [],
    states = [];
  Object.assign(pipe, {
    writable: true,
    write: (b) => writes.push(b),
    end: (b) => writes.push(b),
    setTimeout() {},
    destroy() {},
  });
  const rpc = discord(
    (x) => states.push(x),
    () => pipe,
  );
  try {
    rpc.set(activity(song, config));
    pipe.emit("connect");
    assert.equal(writes[0].readUInt32LE(), 0);
    const ready = frame(1, { evt: "READY" });
    pipe.emit("data", ready.subarray(0, 6));
    assert.equal(writes.length, 1);
    pipe.emit("data", Buffer.concat([ready.subarray(6), frame(3, { a: 1 })]));
    const cmd = JSON.parse(writes[1].subarray(8));
    assert.equal(cmd.args.activity.type, 2);
    assert.equal(writes[2].readUInt32LE(), 4);
    pipe.emit("data", frame(1, { cmd: cmd.cmd, nonce: cmd.nonce }));
    assert.equal(states.at(-1), "sent");
  } finally {
    rpc.stop();
  }
  assert.equal(JSON.parse(writes.at(-1).subarray(8)).args.activity, null);
});
test("Instalar, atualizar e restaurar preserva o Marketplace e extensões adicionadas depois", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gw-kit-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const cfg = path.join(dir, "config-xpui.ini"),
    backup = path.join(dir, "saved.json");
  fs.writeFileSync(cfg, ini);
  const run = async (args) => assert.deepEqual(args, ["-n", "backup", "apply"]);
  const first = await applyKit(cfg, backup, false, run);
  assert.match(
    fs.readFileSync(path.join(dir, "Extensions", "glasswave.js"), "utf8"),
    new RegExp(first.token),
  );
  assert.equal((await applyKit(cfg, backup, false, run)).token, first.token);
  fs.appendFileSync(cfg, "; harmless\r\n");
  fs.writeFileSync(
    cfg,
    fs
      .readFileSync(cfg, "utf8")
      .replace("example.js|glasswave.js", "example.js|glasswave.js|extra.js"),
  );
  await applyKit(cfg, backup, true, run);
  const restored =
    ini.replace("example.js", "example.js|extra.js") + "; harmless\r\n";
  assert.equal(fs.readFileSync(cfg, "utf8"), restored);
  assert.equal(fs.existsSync(backup), false);
  let count = 0;
  await assert.rejects(
    applyKit(cfg, backup, false, async () => {
      if (!count++) throw Error();
    }),
    /desfeita/,
  );
  assert.equal(count, 2);
  assert.equal(fs.readFileSync(cfg, "utf8"), restored);
  assert.equal(fs.existsSync(backup), false);
  assert.throws(() => rewrite("[Setting]"), /incompatível/);
});
test("Extensão troca a capa, respeita privacidade, busca playlist sob demanda e envia pausa", async () => {
  const events = {},
    sent = [],
    styles = {};
  let socket,
    playing = true,
    calls = 0;
  class WebSocket {
    constructor() {
      socket = this;
      this.readyState = 1;
    }
    send(msg) {
      sent.push(JSON.parse(msg));
    }
  }
  const player = {
    data: {
      item: {
        ...song,
        name: song.title,
        artists: [{ name: song.artist }],
        metadata: { image_url: "spotify:image:" + "a".repeat(40) },
      },
      context: { uri: "spotify:playlist:" + "Z".repeat(22) },
    },
    getProgress: () => song.position,
    getDuration: () => song.duration,
    isPlaying: () => playing,
    addEventListener: (key, fn) => (events[key] = fn),
  };
  const ctx = {
    setInterval() {},
    WebSocket,
    document: {
      documentElement: { style: { setProperty: (k, v) => (styles[k] = v) } },
    },
    window: {
      Spicetify: {
        Player: player,
        Platform: {
          PlaylistAPI: {
            getMetadata: async () => {
              calls++;
              return { name: "Mix" };
            },
          },
        },
      },
    },
  };
  vm.runInNewContext(
    fs.readFileSync(
      path.join(__dirname, "../src/integrations/glasswave.js"),
      "utf8",
    ),
    ctx,
  );
  socket.onopen();
  socket.onmessage({
    data: JSON.stringify({
      accent: colors.mint,
      playlist: false,
      enabled: false,
    }),
  });
  events.songchange();
  assert.equal(sent.length, 1);
  for (const playlist of [false, true]) {
    socket.onmessage({
      data: JSON.stringify({ accent: colors.ice, playlist, enabled: true }),
    });
    await new Promise((r) => setImmediate(r));
    assert.equal(sent.at(-1).playlist, playlist ? "Mix" : "");
    assert.equal(calls, Number(playlist));
  }
  assert.equal(styles["--gw-accent"], colors.ice);
  assert.equal(sent.at(-1).cover, song.cover);
  playing = false;
  events.onplaypause();
  assert.deepEqual(sent.at(-1), { playing: false });
});
test(
  "Canal local aceita só o par instalado e entrega a cor escolhida",
  { timeout: 5000 },
  async (t) => {
    const WS = require("ws");
    const bridge = localBridge("local-pair", () => {}, 0);
    t.after(() => bridge.close());
    bridge.configure(config);
    await once(bridge.server, "listening");
    const url = "ws://127.0.0.1:" + bridge.server.address().port;
    const connect = () =>
      new WS(url, { origin: "https://xpui.app.spotify.com" });
    const bad = connect();
    await once(bad, "open");
    bad.send('{"pair":"wrong"}');
    await once(bad, "close");
    const ok = connect();
    await once(ok, "open");
    ok.send('{"pair":"local-pair"}');
    assert.deepEqual(JSON.parse((await once(ok, "message"))[0]), {
      accent: colors.ice,
      playlist: false,
      enabled: true,
    });
    ok.close();
  },
);
test("O progresso normal dispensa eventos repetidos, mas ações e mudanças passam imediatamente", () => {
  const send = require("../src/player/state-filter")();
  const current = {
    connected: true,
    title: "Faixa",
    playing: true,
    position: 1,
  };
  assert(send(current, 0));
  assert(!send({ ...current, position: 2 }, 1000));
  assert(send({ ...current, position: 40 }, 1010));
  assert(send({ ...current, position: 40 }, 1020, true));
  assert(send({ ...current, position: 40, playing: false }, 1040));
  assert(send({ ...current, position: 40, playing: false, art: "new" }, 1060));
});

test("Fallback usa apenas Spotify desktop autorizado e não repassa contexto externo", () => {
  const { windowsActivity } = require("../src/integrations/discord");
  const s = {
    ...song,
    source: "Spotify.exe#1",
    app: "Spotify",
    connected: true,
    position: 84,
    duration: 226,
  };
  const c = { richPresence: true, sharePlaylist: true };
  assert.equal(windowsActivity(s, defaults), null);
  assert.equal(windowsActivity({ ...s, source: "chrome.exe#1" }, c), null);
  assert.equal(windowsActivity({ ...s, playing: false }, c), null);
  const result = windowsActivity(s, c, 1000000);
  assert.equal(result.state, "Estúdio · Spotify");
  assert.equal(result.assets.large_image, "glasswave");
  assert.deepEqual(result.timestamps, { start: 916, end: 1142 });
});
