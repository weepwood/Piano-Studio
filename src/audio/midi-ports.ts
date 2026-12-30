export class Ports {
  access?: MIDIAccess
  output?: MIDIOutput
  input?: MIDIInput
  active = new Map<number, number>()
  onInput: (data: Uint8Array) => void = () => {}
  onChange = (_lost = false) => {}
  async connect() {
    if (!navigator.requestMIDIAccess)
      throw Error('浏览器未提供 Web MIDI，请在本地或 HTTPS 下使用兼容浏览器')
    try {
      this.access = await navigator.requestMIDIAccess({ sysex: false })
    } catch {
      throw Error('未授权 MIDI 设备，仍可使用网页琴')
    }
    this.access.onstatechange = () => {
      const lostInput = this.input?.state === 'disconnected',
        lostOutput = this.output?.state === 'disconnected'
      if (lostInput) this.setInput('')
      if (lostOutput) this.setOutput('')
      this.onChange(lostInput || lostOutput)
    }
    this.onChange()
  }
  setInput(id: string) {
    if (this.input) this.input.onmidimessage = null
    this.input = this.access?.inputs.get(id)
    if (this.input)
      this.input.onmidimessage = (e) => {
        if (e.data) this.onInput(e.data)
      }
  }
  setOutput(id: string) {
    this.panic()
    this.output = this.access?.outputs.get(id)
  }
  send(data: number[], when?: number) {
    try {
      this.output?.send(data, when)
    } catch {
      this.output = undefined
      this.onChange(true)
    }
  }
  panic() {
    try {
      ;(this.output as (MIDIOutput & { clear?: () => void }) | undefined)?.clear?.()
    } catch {}
    for (const pitch of this.active.keys()) this.send([128, pitch, 0])
    this.active.clear()
    this.send([176, 64, 0])
    this.send([176, 123, 0])
    this.send([176, 120, 0])
  }
}
