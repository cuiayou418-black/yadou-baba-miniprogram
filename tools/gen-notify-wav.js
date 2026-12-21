// 生成商家端新订单提示音（8kHz / 16bit / 单声道，三声短嘀）
// 运行：node tools/gen-notify-wav.js → miniprogram/assets/notify.wav
const fs = require('fs')
const path = require('path')

const rate = 8000
const samples = []

function tone(freq, duration, volume) {
  const n = Math.floor(rate * duration)
  for (let i = 0; i < n; i += 1) {
    const fadeIn = Math.min(1, i / (rate * 0.01))
    const fadeOut = Math.min(1, (n - i) / (rate * 0.02))
    const env = fadeIn * fadeOut
    samples.push(Math.round(Math.sin((2 * Math.PI * freq * i) / rate) * volume * env * 32767))
  }
}

function silence(duration) {
  const n = Math.floor(rate * duration)
  for (let i = 0; i < n; i += 1) samples.push(0)
}

tone(880, 0.16, 0.3)
silence(0.05)
tone(1180, 0.16, 0.3)
silence(0.05)
tone(880, 0.16, 0.3)
silence(0.12)

const dataSize = samples.length * 2
const buf = Buffer.alloc(44 + dataSize)
buf.write('RIFF', 0)
buf.writeUInt32LE(36 + dataSize, 4)
buf.write('WAVE', 8)
buf.write('fmt ', 12)
buf.writeUInt32LE(16, 16)
buf.writeUInt16LE(1, 20)
buf.writeUInt16LE(1, 22)
buf.writeUInt32LE(rate, 24)
buf.writeUInt32LE(rate * 2, 28)
buf.writeUInt16LE(2, 32)
buf.writeUInt16LE(16, 34)
buf.write('data', 36)
buf.writeUInt32LE(dataSize, 40)
samples.forEach((s, i) => buf.writeInt16LE(s, 44 + i * 2))

const outDir = path.join(__dirname, '..', 'miniprogram', 'assets')
fs.mkdirSync(outDir, { recursive: true })
const outFile = path.join(outDir, 'notify.wav')
fs.writeFileSync(outFile, buf)
console.log('generated', outFile, buf.length, 'bytes')
