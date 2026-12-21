const { STATUS_TEXT, SPICE_LEVELS } = require('./config')

function formatPrice(value) {
  const num = Number(value) || 0
  return Number.isInteger(num) ? String(num) : num.toFixed(2)
}

function formatTime(time) {
  const date = time instanceof Date ? time : new Date(time)
  if (isNaN(date.getTime())) return ''
  const p = n => (n < 10 ? '0' + n : n)
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())} ${p(date.getHours())}:${p(date.getMinutes())}`
}

function statusText(status) {
  return STATUS_TEXT[status] || status || ''
}

function toast(title, icon) {
  wx.showToast({ title: String(title), icon: icon || 'none', duration: 1600 })
}

function getApp() {
  return typeof globalThis !== 'undefined' && globalThis.getApp
    ? globalThis.getApp()
    : null
}

// 统一处理菜品字段：价格文案、辣度样式、标签数组、小料数组
function normalizeDish(dish) {
  const item = Object.assign({}, dish)
  item.priceText = formatPrice(item.price)
  item.spiceIndex = SPICE_LEVELS.indexOf(item.spice || '')
  item.tags = Array.isArray(item.tags) ? item.tags : []
  item.condiments = Array.isArray(item.condiments) ? item.condiments : []
  item.imageUrl = item.imageUrl || ''
  return item
}

module.exports = { formatPrice, formatTime, statusText, toast, getApp, normalizeDish }
