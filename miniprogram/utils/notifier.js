// 商家端新订单声音/振动提醒（仅小程序前台有效）
const SOUND_KEY = 'notify_sound_enabled'

let audio = null
let timers = []

function isSoundEnabled() {
  const value = wx.getStorageSync(SOUND_KEY)
  return value === '' || value === null || value === undefined ? true : !!value
}

function setSoundEnabled(enabled) {
  wx.setStorageSync(SOUND_KEY, !!enabled)
}

function getAudio() {
  if (!audio) {
    audio = wx.createInnerAudioContext()
    audio.src = '/assets/notify.wav'
    audio.onError(err => console.warn('notify audio error', err))
  }
  return audio
}

function stopAlert() {
  timers.forEach(t => clearTimeout(t))
  timers = []
  if (audio) audio.stop()
}

// 连续播放若干次提示音并振动，忙时更容易听见
function playAlert(times) {
  if (!isSoundEnabled()) return
  stopAlert()
  const total = Math.min(Math.max(times || 3, 1), 8)
  const ctx = getAudio()
  let played = 0
  const tick = () => {
    if (played >= total) return
    played += 1
    ctx.stop()
    ctx.play()
    wx.vibrateLong({ fail: () => {} })
    if (played < total) timers.push(setTimeout(tick, 900))
  }
  tick()
}

module.exports = { isSoundEnabled, setSoundEnabled, playAlert, stopAlert }
