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
  if (typeof module !== "undefined") module.exports = Spring;
  else root.Spring = Spring;
})(globalThis);
