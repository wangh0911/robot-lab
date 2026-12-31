class Int16Capture extends AudioWorkletProcessor {
  constructor() {
    super()
    this.data = new Int16Array(1024)
    this.offset = 0
  }
  process(inputs) {
    const samples = inputs[0]?.[0]
    if (!samples) return true
    for (const x of samples) {
      this.data[this.offset++] = Math.min(1, Math.max(-1, x)) * 32767
      if (this.offset === this.data.length) {
        this.port.postMessage(this.data)
        this.offset = 0
      }
    }
    return true
  }
}
registerProcessor('capture-pcm', Int16Capture)
