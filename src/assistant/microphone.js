// Accumulate 64 ms blocks on the audio thread, independent of compositor load.
class Microphone extends AudioWorkletProcessor {
  constructor() {
    super();
    this.frame = new Int16Array(1024);
    this.index = 0;
    this.energy = 0;
  }
  process(inputs) {
    const channel = inputs[0]?.[0];
    if (!channel) return true;
    for (const sample of channel) {
      const v = Math.max(-1, Math.min(1, sample));
      this.energy += v * v;
      this.frame[this.index++] = Math.round(v * 32767);
      if (this.index === 1024) {
        this.port.postMessage(
          { pcm: this.frame, volume: Math.sqrt(this.energy / this.index) },
          [this.frame.buffer],
        );
        this.frame = new Int16Array(1024);
        this.index = 0;
        this.energy = 0;
      }
    }
    return true;
  }
}
registerProcessor("glasswave-mic", Microphone);
