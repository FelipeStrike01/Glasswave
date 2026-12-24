const path = require("node:path");

const { load, install, locate } = require("./install");
const { discord, activity, windowsActivity } = require("./discord");
const colors = require("../brand/colors.json");
function localBridge(token, changed, port = 47831) {
  const { WebSocketServer } = require("ws");
  const server = new WebSocketServer({
    port,
    host: "127.0.0.1",
    maxPayload: 8192,
    perMessageDeflate: false,
    verifyClient: ({ origin }) =>
      [
        "https://xpui.app.spotify.com",
        "https://open.spotify.com",
        "null",
      ].includes(origin),
  });
  let peer,
    accent,
    enabled = false,
    playlist = false;
  function send() {
    if (peer?.readyState === 1)
      peer.send(JSON.stringify({ accent, playlist, enabled }));
  }
  server.on("error", () => changed("unavailable"));
  server.on("connection", (ws) => {
    const timeout = setTimeout(() => ws.terminate(), 3000);
    ws.on("error", () => ws.terminate());
    ws.on("close", () => {
      clearTimeout(timeout);
      if (ws === peer) {
        peer = null;
        changed("waiting");
      }
    });
    ws.on("message", (data) => {
      let v;
      try {
        v = JSON.parse(data);
      } catch {
        return ws.terminate();
      }
      if (ws !== peer) {
        if (peer || v?.pair !== token) return ws.terminate();
        clearTimeout(timeout);
        peer = ws;
        changed("connected");
        send();
        return;
      }
      if (enabled) changed("connected", v);
    });
  });
  return {
    server,
    configure(c) {
      const color = colors[c.presenceColor] || colors.mint;
      const show = c.richPresence && c.sharePlaylist;
      if (color !== accent || playlist !== show || enabled !== c.richPresence) {
        enabled = !!c.richPresence;
        accent = color;
        playlist = show;
        send();
      }
    },
    close() {
      peer = null;
      for (const client of server.clients) client.terminate();
      server.close();
    },
  };
}
// Old extensions report playing:false for tracks whose URI they don't recognize.
function choosePresence(song, session, received, config, now = Date.now()) {
  const age = now - song?.received;
  const primary = age < 45000 ? activity(song, config, song.received) : null;
  if (primary && age <= 25000) return { value: primary, via: "extension" };
  // Use art from the extension only for the matching Windows track.
  const normalize = (v) =>
    typeof v === "string"
      ? v.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ")
      : "";
  const match =
    song?.cover &&
    age < 45000 &&
    session?.title &&
    session.artist &&
    normalize(song.title) === normalize(session.title) &&
    normalize(song.artist).split(/[,;] */)[0] ===
      normalize(session.artist).split(/[,;] */)[0];
  const secondary =
    now - received < 3500
      ? windowsActivity(session, config, received, match ? song.cover : null)
      : null;
  if (secondary) return { value: secondary, via: "windows" };
  return { value: primary, via: primary ? "extension" : null };
}
function withArtwork(value, art) {
  if (!value || !art || value.assets.large_image) return value;
  return {
    ...value,
    assets: { ...value.assets, large_image: art.url, large_url: art.link },
  };
}

function integration(dir, ping) {
  const backup = path.join(dir, "spicetify-profile.json");
  let state,
    bridge,
    config = {},
    song,
    busy = false,
    closed = false;
  const status = {
    cli: !!locate(),
    installed: false,
    connection: "off",
    rpc: "idle",
    via: null,
    message: "",
    colors,
  };
  const rpc = discord((value) => {
    if (status.rpc !== value) {
      status.rpc = value;
      ping();
    }
  });
  let session,
    received = 0;
  const covers = require("./artwork").catalog(publish);
  function publish() {
    if (closed) return;
    const { value, via } = choosePresence(
      song,
      state ? session : null,
      received,
      config,
    );
    const source = via === "windows" ? session : song;
    const art = covers.get(
      config.appleArtwork && value && !value.assets.large_image
        ? {
            title: source.title,
            artist: source.artist,
            duration: source.duration * (via === "windows" ? 1000 : 1),
          }
        : null,
    );
    const changed = status.via !== via;
    status.via = via;
    rpc.set(withArtwork(value, art));
    if (changed) ping();
  }
  function start() {
    covers.reset();
    bridge?.close();
    bridge = null;
    song = session = null;
    status.via = null;
    rpc.stop();
    status.installed = !!state;
    status.connection = state ? "waiting" : "off";
    if (!state || closed) return;
    bridge = localBridge(state.token, (connection, v) => {
      const change = status.connection !== connection;
      if (connection === "connected" && change) status.message = "";
      status.connection = connection;
      if (
        v?.playing === false &&
        song?.playing === false &&
        !v.cover &&
        !song.cover
      )
        return;
      song = v ? { ...v, received: Date.now() } : null;
      publish();
      if (change) ping();
    });
    bridge.configure(config);
  }
  try {
    state = load(backup);
    start();
  } catch {
    status.message = "Não foi possível ler o perfil salvo do Spicetify.";
  }
  return {
    media(s) {
      if (!config.richPresence || !state) return;
      const {
        app,
        source,
        playing,
        connected,
        title,
        artist,
        duration,
        position,
      } = s;
      session = {
        app,
        source,
        playing,
        connected,
        title,
        artist,
        duration,
        position,
      };
      received = Date.now();
      if (
        !song ||
        Date.now() - song.received > 25000 ||
        !activity(song, config, song.received)
      )
        publish();
    },
    snapshot: () => ({ ...status, busy }),
    configure(c) {
      const old = config;
      config = c;
      if (
        old.appleArtwork !== c.appleArtwork ||
        old.richPresence !== c.richPresence ||
        old.sharePlaylist !== c.sharePlaylist ||
        old.presenceColor !== c.presenceColor
      ) {
        if (!c.richPresence) song = session = null;
        bridge?.configure(c);
        publish();
      }
    },
    async run(action) {
      if (busy || !["install", "restore"].includes(action)) return;
      const remove = action === "restore";
      busy = true;
      status.message = remove
        ? "Restaurando o perfil…"
        : "Preparando o tema e a extensão…";
      ping();
      try {
        state = await install(backup, remove);
        status.message =
          (remove ? "Perfil anterior restaurado." : "Kit aplicado.") +
          " Feche e reabra o Spotify para concluir.";
        start();
      } catch (e) {
        status.message =
          e.message.length < 170
            ? e.message
            : "Falha no Spicetify. Confira se o Spotify para Windows está instalado e tente novamente.";
      } finally {
        status.cli = !!locate();
        busy = false;
        ping();
      }
    },
    close() {
      closed = true;
      covers.reset();
      bridge?.close();
      rpc.stop();
    },
  };
}
module.exports = { integration, localBridge, choosePresence, withArtwork };
