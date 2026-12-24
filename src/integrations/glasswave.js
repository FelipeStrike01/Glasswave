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
  function artwork(raw) {
    if (typeof raw !== "string") return "";
    const match = raw.match(
      /^(?:spotify:image:|https:\/\/(?:i\.scdn\.co|image-cdn-[a-z]+\.spotifycdn\.com)\/image\/)([0-9a-f]{40})(?:\?[^#]*)?$/i,
    );
    return match ? "https://i.scdn.co/image/" + match[1] : "";
  }
  function sync() {
    const state = player.data?.item ? player.data : player.origin?._state;
    const { item, context: ctx } = state || {};
    const meta = item?.metadata || {};
    const widget = document.querySelector?.(
      '[data-testid="now-playing-widget"],.main-nowPlayingWidget-nowPlaying',
    );
    const text = (selector) =>
      widget?.querySelector(selector)?.textContent?.trim();
    const uiTitle = text(
      '[data-testid="context-item-info-title"],[data-testid="nowplaying-track-link"]',
    );
    const title = str(item?.name || meta.title || uiTitle);
    const artist = str(
      item?.artists?.map((a) => a.name).join(", ") ||
        meta.artist_name ||
        text(
          '[data-testid="context-item-info-artist"],[data-testid="context-item-info-subtitles"]',
        ),
    );
    const images = [
      meta.image_xlarge_url,
      meta.image_large_url,
      meta.image_url,
      ...(item?.images || []).map((i) => i.url),
      meta.image_small_url,
    ];
    if (uiTitle === title || !uiTitle)
      images.push(
        widget?.querySelector(
          '[data-testid="cover-art-image"],img[src*="/image/"]',
        )?.src,
      );
    const cover = images.map(artwork).find(Boolean) || "";
    if (cover !== lastCover) {
      lastCover = cover;
      root.style.setProperty(
        "--gw-cover",
        cover ? 'url("' + cover + '")' : "none",
      );
    }
    if (!paired || socket.readyState !== 1) return;
    const uri =
      [item?.uri, meta.entity_uri, meta.track_uri, meta.original_uri].find(
        (value) =>
          typeof value === "string" &&
          /^spotify:track:[a-zA-Z0-9]{22}$/.test(value),
      ) || "";
    const track = !!uri && !item?.isLocal && item?.type !== "ad";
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
    lastPosition = player.getProgress() || 0;
    const playing = !!(
      player.isPlaying() &&
      !item?.isLocal &&
      item?.type !== "ad"
    );
    const hint =
      playing && cover && title && artist
        ? { playing: false, cover, title, artist }
        : { playing: false };
    if (!track || !playing) {
      socket.send(JSON.stringify(hint));
      return;
    }
    socket.send(
      JSON.stringify({
        playing,
        uri,
        cover,
        title,
        artist,
        album: str(item?.album?.name || meta.album_title),
        playlist,
        position: lastPosition,
        duration: player.getDuration(),
      }),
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
  let retryArt;
  player.addEventListener("songchange", () => {
    sync();
    if (retryArt) clearTimeout(retryArt);
    if (!lastCover && typeof setTimeout === "function")
      retryArt = setTimeout(sync, 850);
  });
  player.addEventListener("onplaypause", sync);
  player.addEventListener("onprogress", () => {
    if (!paired || !player.isPlaying()) return;
    if (Date.now() - lastTime < 500) return;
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
