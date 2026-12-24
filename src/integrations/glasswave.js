// Glasswave for Spicetify. Only player metadata and the profile accent cross the local bridge.
(function start() {
  const player = window.Spicetify?.Player;
  if (
    !player?.addEventListener ||
    !player.getProgress ||
    !player.getDuration ||
    !player.isPlaying
  )
    return setTimeout(start, 600);
  if (window.__glasswaveActive) return;
  window.__glasswaveActive = true;
  const root = document.documentElement;
  const pair = "__GLASSWAVE_PAIR__";
  let socket,
    retry = 1200,
    wantsPlaylist = false,
    context = "",
    playlist = "",
    lastTime = 0,
    lastPosition = 0,
    lastCover = "",
    paired = false;
  const str = (v) => (typeof v === "string" ? v.slice(0, 128) : "");
  function sync() {
    const { item, context: ctx } = player.data || {};
    const meta = item?.metadata || {};
    const image = str(
      meta.image_url || item?.images?.[0]?.url || meta.image_xlarge_url,
    ).replace(/^spotify:image:/, "https://i.scdn.co/image/");
    const cover = /^https:\/\/i\.scdn\.co\/image\/[a-f0-9]{40}$/i.test(image)
      ? image
      : "";
    if (cover !== lastCover) {
      lastCover = cover;
      root.style.setProperty(
        "--gw-cover",
        cover ? 'url("' + cover + '")' : "none",
      );
    }
    if (!paired || socket.readyState !== 1) return;
    const uri = item?.uri || "";
    const track = /^spotify:track:[a-zA-Z0-9]{22}$/.test(uri);
    const id = ctx?.uri || meta.context_uri || "";
    const source =
      wantsPlaylist && track && /^spotify:playlist:[a-zA-Z0-9]{22}$/.test(id)
        ? id
        : "";
    if (context !== source) {
      context = source;
      playlist = source
        ? str(
            ctx?.metadata?.name ||
              ctx?.metadata?.context_description ||
              meta.context_description,
          )
        : "";
      const api = window.Spicetify.Platform?.PlaylistAPI;
      if (source && !playlist && api?.getMetadata)
        Promise.resolve()
          .then(() => api.getMetadata(source))
          .then((result) => {
            if (context === source && result?.name) {
              playlist = str(result.name);
              sync();
            }
          })
          .catch(() => {});
    }
    lastTime = Date.now();
    lastPosition = track ? player.getProgress() || 0 : 0;
    const playing = !!(track && player.isPlaying());
    socket.send(
      JSON.stringify(
        playing
          ? {
              playing,
              uri,
              cover,
              title: str(item.name || meta.title),
              artist: str(
                item.artists?.map((a) => a.name).join(", ") || meta.artist_name,
              ),
              album: str(item.album?.name || meta.album_title),
              playlist,
              position: lastPosition,
              duration: player.getDuration(),
            }
          : { playing: false },
      ),
    );
  }
  function reconnect() {
    paired = false;
    wantsPlaylist = false;
    context = playlist = "";
    setTimeout(connect, retry);
    retry = Math.min(30000, retry * 2);
  }
  function connect() {
    try {
      socket = new WebSocket("ws://127.0.0.1:47831");
    } catch {
      return reconnect();
    }
    socket.onopen = () => socket.send(JSON.stringify({ pair }));
    socket.onclose = reconnect;
    socket.onmessage = (e) => {
      let v;
      try {
        v = JSON.parse(e.data);
      } catch {
        return;
      }
      if (!/^#[0-9a-f]{6}$/i.test(v?.accent)) return;
      root.style.setProperty("--gw-accent", v.accent);
      wantsPlaylist = v.playlist === true;
      paired = v.enabled === true;
      retry = 1200;
      sync();
    };
  }
  // Some Spotify builds stop emitting progress while minimized.
  setInterval(() => {
    if (paired && Date.now() - lastTime >= 13500) sync();
  }, 5000);
  player.addEventListener("songchange", sync);
  player.addEventListener("onplaypause", sync);
  player.addEventListener("onprogress", () => {
    if (!paired || !player.isPlaying()) return;
    const elapsed = Date.now() - lastTime;
    if (
      elapsed > 15000 ||
      Math.abs(player.getProgress() - lastPosition - elapsed) > 1800
    )
      sync();
  });
  sync();
  connect();
})();
