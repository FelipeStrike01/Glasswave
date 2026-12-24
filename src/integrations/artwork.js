// Only query the catalog when explicitly enabled and Spotify supplied no usable art.
function normalize(s) {
  return String(s ?? "")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
function matchArt(results, s) {
  const title = normalize(s.title),
    artist = normalize(s.artist);
  if (!title || !artist) return null;
  const candidates = results.filter(
    (x) =>
      normalize(x.trackName) === title &&
      normalize(x.artistName) === artist &&
      Math.abs(x.trackTimeMillis - s.duration) < 4500 &&
      /^https:\/\/is\d+(-ssl)?\.mzstatic\.com\/image\/thumb\/[^?#\s]+\/100x100bb\.jpg$/i.test(
        x.artworkUrl100,
      ) &&
      /^https:\/\/music\.apple\.com\/[a-z]{2}\/album\//.test(x.trackViewUrl),
  );
  const pick = candidates.sort(
    (a, b) =>
      Math.abs(a.trackTimeMillis - s.duration) -
      Math.abs(b.trackTimeMillis - s.duration),
  )[0];
  return pick
    ? {
        url: pick.artworkUrl100.replace("100x100bb.jpg", "600x600bb.jpg"),
        link: pick.trackViewUrl,
      }
    : null;
}
function catalog(refresh, request = fetch) {
  let key,
    controller,
    result,
    expires = 0,
    after = 0;
  function reset() {
    controller?.abort();
    controller = null;
    key = null;
    result = null;
  }
  function get(song) {
    if (!song) {
      reset();
      return null;
    }
    const now = Date.now(),
      id = JSON.stringify([song.title, song.artist, song.duration]);
    if (key === id && now < expires) return result;
    reset();
    if (now < after) return null;
    after = now + 3500;
    key = id;
    expires = now + 60000;
    const current = (controller = new AbortController());
    const timer = setTimeout(() => current.abort(), 7000);
    const query = new URLSearchParams({
      term: song.title + " " + song.artist,
      entity: "song",
      country: "BR",
      limit: "20",
    });
    request("https://itunes.apple.com/search?" + query, {
      signal: current.signal,
      redirect: "error",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (controller !== current || !Array.isArray(data?.results)) return;
        result = matchArt(data.results, song);
        if (result) {
          expires = Date.now() + 3600000;
          refresh();
        }
      })
      .catch(() => {})
      .finally(() => clearTimeout(timer));
    return null;
  }
  return { get, reset };
}
module.exports = { catalog, matchArt };
