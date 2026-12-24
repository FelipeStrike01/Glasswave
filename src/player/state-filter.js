// Renderers extrapolate progress from the last timestamp. A seek must pass immediately.
module.exports = function stateFilter() {
  let stamp = 0,
    previous,
    position = 0;
  return function shouldSend(s, now, force = false) {
    const signature = JSON.stringify([
      s.connected,
      s.source,
      s.app,
      s.title,
      s.artist,
      s.playing,
      s.duration,
      s.canSeek,
      s.prev,
      s.next,
      s.issue,
      s.sources,
    ]);
    const elapsed = now - stamp;
    const predicted = position + (s.playing ? elapsed / 1000 : 0);
    if (
      !force &&
      !Object.hasOwn(s, "art") &&
      signature === previous &&
      elapsed < 10000 &&
      Math.abs((s.position || 0) - predicted) < 1.25
    )
      return false;
    previous = signature;
    stamp = now;
    position = s.position || 0;
    return true;
  };
};
