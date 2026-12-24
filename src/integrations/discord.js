const net = require("node:net");
const { randomUUID } = require("node:crypto");
const colors = require("../brand/colors.json");
const client_id = "1585482827984670873";
function clean(value) {
  return typeof value === "string"
    ? Array.from(value.replace(/[\x00-\x1f]/g, " ").trim())
        .slice(0, 96)
        .join("")
    : "";
}
function activity(song, c, now = Date.now()) {
  if (
    !c.richPresence ||
    song?.playing !== true ||
    typeof song.uri !== "string" ||
    !/^spotify:track:[A-Za-z0-9]{22}$/.test(song.uri)
  )
    return null;
  return formatActivity(song, c, now);
}
function windowsActivity(s, c, now = Date.now(), art = null) {
  if (
    !c.richPresence ||
    !s?.connected ||
    !s.playing ||
    s.app !== "Spotify" ||
    !/^Spotify(?:\.exe|AB\.SpotifyMusic_[^#]+)?#\d+$/i.test(s.source)
  )
    return null;
  return formatActivity(
    {
      ...s,
      position: s.position * 1000,
      duration: s.duration * 1000,
      playlist: "",
      album: "",
      cover: art,
    },
    c,
    now,
  );
}
function formatActivity(song, c, now) {
  const title = clean(song.title),
    artist = clean(song.artist);
  if (
    !title ||
    !artist ||
    !Number.isFinite(song.duration) ||
    song.duration < 1000 ||
    song.duration > 86400000 ||
    !Number.isFinite(song.position)
  )
    return null;
  const start = Math.floor(
    (now - Math.max(0, Math.min(song.duration, song.position))) / 1000,
  );
  const playlist = c.sharePlaylist ? clean(song.playlist) : "";
  const cover =
    typeof song.cover === "string" &&
    /^https:\/\/i\.scdn\.co\/image\/[\da-f]{40}$/i.test(song.cover)
      ? song.cover
      : null;
  const color = Object.hasOwn(colors, c.presenceColor)
    ? c.presenceColor
    : "mint";
  return {
    type: 2,
    details: title.length === 1 ? title + " · Spotify" : title,
    state: Array.from(playlist ? artist + " · " + playlist : artist)
      .slice(0, 128)
      .join(""),
    timestamps: { start, end: start + Math.ceil(song.duration / 1000) },
    assets: {
      ...(cover ? { large_image: cover } : {}),
      small_image: "gw_" + color,
      small_text: "Glasswave",
    },
  };
}
function frame(op, value) {
  const data = Buffer.from(JSON.stringify(value)),
    header = Buffer.alloc(8);
  header.writeUInt32LE(op);
  header.writeUInt32LE(data.length, 4);
  return Buffer.concat([header, data]);
}
function discord(status, connect = net.createConnection) {
  let socket,
    ready = false,
    target,
    last,
    nonce,
    retry,
    timer,
    expiry,
    ack,
    fallback = false,
    next = 0;
  function stop() {
    clearTimeout(ack);
    fallback = false;
    clearTimeout(expiry);
    clearTimeout(retry);
    retry = null;
    clearTimeout(timer);
    if (ready && socket?.writable) {
      const old = socket;
      old.end(
        frame(1, {
          cmd: "SET_ACTIVITY",
          args: { pid: process.pid, activity: null },
          nonce: randomUUID(),
        }),
        () => old.destroy(),
      );
    } else socket?.destroy();
    socket = null;
    target = last = null;
    ready = false;
    next = 0;
    nonce = null;
    status("idle");
  }
  function flush() {
    clearTimeout(timer);
    if (!target || !ready || !socket?.writable) return;
    if (
      last &&
      Math.abs(last.timestamps.start - target.timestamps.start) < 2 &&
      Math.abs(last.timestamps.end - target.timestamps.end) < 2 &&
      last.details === target.details &&
      last.state === target.state &&
      JSON.stringify(last.assets) === JSON.stringify(target.assets)
    )
      return;
    if (next > Date.now()) {
      timer = setTimeout(flush, next - Date.now());
      return;
    }
    nonce = randomUUID();
    last = target;
    next = Date.now() + 4200;
    const sending = socket;
    clearTimeout(ack);
    ack = setTimeout(() => {
      if (socket === sending) sending.destroy();
    }, 8000);
    if (fallback !== target.assets.large_image) fallback = false;
    const payload = fallback
      ? {
          ...target,
          assets: {
            small_image: target.assets.small_image,
            small_text: target.assets.small_text,
          },
        }
      : target;
    socket.write(
      frame(1, {
        cmd: "SET_ACTIVITY",
        args: { pid: process.pid, activity: payload },
        nonce,
      }),
    );
  }
  function open(index = 0) {
    if (!target || socket) return;
    status("connecting");
    const pipe = (socket = connect("\\\\.\\pipe\\discord-ipc-" + index));
    let buffer = Buffer.alloc(0);
    pipe.setTimeout(4500, () => pipe.destroy());
    pipe.on("connect", () => pipe.write(frame(0, { v: 1, client_id })));
    pipe.on("error", () => pipe.destroy());
    pipe.on("close", () => {
      if (socket !== pipe) return;
      clearTimeout(ack);
      fallback = false;
      socket = null;
      const active = ready;
      ready = false;
      last = null;
      if (!target) return;
      if (!active && index < 9) return open(index + 1);
      status("offline");
      retry = setTimeout(() => {
        retry = null;
        open();
      }, 12000);
    });
    pipe.on("data", (chunk) => {
      if (socket !== pipe) return;
      buffer = Buffer.concat([buffer, chunk]);
      while (buffer.length >= 8) {
        const op = buffer.readUInt32LE(),
          size = buffer.readUInt32LE(4);
        if (size > 1048576 || op === 2) return pipe.destroy();
        if (buffer.length < size + 8) return;
        let msg;
        try {
          msg = JSON.parse(buffer.toString("utf8", 8, size + 8));
        } catch {
          return pipe.destroy();
        }
        buffer = buffer.subarray(size + 8);
        if (op === 3) {
          pipe.write(frame(4, msg));
          continue;
        }
        if (msg?.evt === "READY") {
          pipe.setTimeout(0);
          ready = true;
          flush();
        } else if (msg?.nonce === nonce && nonce) {
          clearTimeout(ack);
          if (msg.evt === "ERROR") {
            if (!fallback && last?.assets.large_image) {
              fallback = last.assets.large_image;
              last = null;
              flush();
              continue;
            }
            status("rejected");
            last = null;
          } else if (msg.cmd === "SET_ACTIVITY")
            status(fallback || !last?.assets.large_image ? "text" : "sent");
        }
      }
    });
  }
  return {
    stop,
    set(value) {
      if (!value) return stop();
      target = value;
      clearTimeout(expiry);
      expiry = setTimeout(
        stop,
        Math.max(0, value.timestamps.end * 1000 - Date.now() + 3000),
      );
      if (!socket && !retry) open();
      else flush();
    },
  };
}
module.exports = { activity, discord, frame, windowsActivity };
