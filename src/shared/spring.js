// Exact critically damped spring solution. Retargeting preserves velocity.
(function (root) {
  class Spring {
    constructor(value, response = 0.36) {
      this.value = this.target = value;
      this.velocity = 0;
      this.omega = (2 * Math.PI) / response;
    }
    step(dt) {
      const displacement = this.value - this.target;
      const b = this.velocity + this.omega * displacement;
      const decay = Math.exp(-this.omega * dt);
      this.value = this.target + (displacement + b * dt) * decay;
      this.velocity = (this.velocity - this.omega * b * dt) * decay;
      if (
        Math.abs(this.value - this.target) < 0.001 &&
        Math.abs(this.velocity) < 0.01
      ) {
        this.value = this.target;
        this.velocity = 0;
      }
      return this.value;
    }
    get moving() {
      return this.value !== this.target || this.velocity !== 0;
    }
  }
  // Response values are in seconds and retain the distinct character of each
  // surface while providing one place to tune the product's motion language.
  Spring.response = Object.freeze({
    dockPalette: 0.62, dockPopup: 0.285, dockJoin: 0.205,
    dockReveal: 0.295, dockPointer: 0.205, dockLight: 0.25,
    dockLabel: 0.17, panel: 0.29, assistant: 0.3,
    islandPanel: 0.43, islandDetails: 0.34, islandFull: 0.33,
    islandLine: 0.3, islandLight: 0.26, artwork: 0.53,
  });
  if (typeof module !== "undefined") module.exports = Spring;
  else root.Spring = Spring;
})(globalThis);
