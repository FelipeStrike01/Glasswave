// Minimum-jerk progression along a shallow arc, in physical screen pixels.
module.exports = function trajectory(start, end) {
  const dx = end.x - start.x,
    dy = end.y - start.y;
  // Limit curvature to the start/end rectangle, including screen edges.
  const bend = Math.min(
    0.045,
    32 / Math.max(1, Math.hypot(dx, dy)),
    Math.abs(dx) / (4 * Math.max(1, Math.abs(dy))),
    Math.abs(dy) / (4 * Math.max(1, Math.abs(dx))),
  );
  return (t) => {
    const u = t * t * t * (10 + t * (-15 + 6 * t));
    const offset = 4 * u * (1 - u) * bend;
    return {
      x: Math.round(start.x + dx * u - dy * offset),
      y: Math.round(start.y + dy * u + dx * offset),
    };
  };
};
