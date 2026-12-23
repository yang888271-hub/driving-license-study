export function say(text: string) {
  if (!('speechSynthesis' in window)) return
  const voice = new SpeechSynthesisUtterance(text)
  voice.lang = 'ko-KR'
  window.speechSynthesis.cancel()
  window.speechSynthesis.speak(voice)
}
export function sound() {
  let ctx: AudioContext | undefined, osc: OscillatorNode, gain: GainNode
  function enable() {
    if (!window.AudioContext) return
    if (!ctx) {
      ctx = new AudioContext()
      osc = ctx.createOscillator()
      gain = ctx.createGain()
      gain.gain.value = 0
      osc.type = 'triangle'
      osc.connect(gain).connect(ctx.destination)
      osc.start()
    }
    if (ctx.state === 'suspended') void ctx.resume()
  }
  return {
    enable,
    engine(rpm: number) {
      if (ctx) {
        osc.frequency.setTargetAtTime(Math.max(35, rpm / 15), ctx.currentTime, 0.06)
        gain.gain.setTargetAtTime(rpm ? 0.045 : 0, ctx.currentTime, 0.04)
      }
    },
    dispose() {
      void ctx?.close()
      window.speechSynthesis?.cancel()
    },
  }
}
