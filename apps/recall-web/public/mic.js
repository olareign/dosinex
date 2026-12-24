// Runs beside the page: turns the microphone into 16 kHz, 16-bit sound, a tenth of a second at a time.
const OUT = 16000;
const PIECE = OUT / 10;
class Mic extends AudioWorkletProcessor {
  constructor() {
    super();
    this.step = sampleRate / OUT;
    this.sum = 0;
    this.count = 0;
    this.passed = 0;
    this.piece = new Int16Array(PIECE);
    this.at = 0;
    this.port.onmessage = () => this.flush();
  }
  flush() {
    if (this.at) this.port.postMessage(this.piece.slice(0, this.at));
    this.at = 0;
    this.port.postMessage("flushed");
  }
  process([input]) {
    const sound = input[0];
    if (!sound) return true;
    for (const s of sound) {
      // The average of every sample that falls inside one outgoing sample.
      this.sum += s;
      this.count++;
      if (++this.passed < this.step) continue;
      this.passed -= this.step;
      const v = Math.max(-1, Math.min(1, this.sum / this.count));
      this.sum = this.count = 0;
      this.piece[this.at++] = v < 0 ? v * 32768 : v * 32767;
      if (this.at === PIECE) {
        this.port.postMessage(this.piece.slice());
        this.at = 0;
      }
    }
    return true;
  }
}
registerProcessor("mic", Mic);
