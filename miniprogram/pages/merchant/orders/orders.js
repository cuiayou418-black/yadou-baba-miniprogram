const notifier = require('../../../utils/notifier')
const { formatPrice, formatTime, statusText, toast } = require('../../../utils/util')

const POLL_INTERVAL = 10000

const TABS = [
  { key: 'all', label: '全部' },
  { key: 'pending', label: '待接单' },
  { key: 'accepted', label: '备餐中' },
  { key: 'delivering', label: '配送中' },
  { key: 'completed', label: '已完成' }
]

function pad(n) {
  return n < 10 ? '0' + n : String(n)
}

function dateStr(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function todayStr() {
  return dateStr(new Date())
}

function monthStartStr() {
  const d = new Date()
  return dateStr(new Date(d.getFullYear(), d.getMonth(), 1))
}

function daysAgoStr(n) {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return dateStr(d)
}

Page({
  data: {
    tabs: TABS,
    activeTab: 'all',
    startDate: todayStr(),
    endDate: todayStr(),
    rangeLabel: `${todayStr()} ~ ${todayStr()}`,
    rangeHint: '',
    soundOn: true,
    orders: [],
    loading: true,
    authorized: true,
    summary: { pending: 0, orderCount: 0, revenue: '0' }
  },

  onShow() {
    this.setData({ soundOn: notifier.isSoundEnabled() })
    this.loadAll()
    this.startPolling()
  },

  onHide() {
    this.stopPolling()
    notifier.stopAlert()
  },

  onUnload() {
    this.stopPolling()
    notifier.stopAlert()
  },

  // 页面前台时每 10 秒检查待接单数，新增订单即响铃 + 振动
  startPolling() {
    this.stopPolling()
    this.pollTimer = setInterval(() => this.pollPending(), POLL_INTERVAL)
  },

  stopPolling() {
    if (this.pollTimer) clearInterval(this.pollTimer)
    this.pollTimer = null
  },

  pollPending() {
    wx.cloud
      .callFunction({ name: 'notify', data: { action: 'pendingCount' } })
      .then(res => {
        const result = (res && res.result) || {}
        if (!result.ok) return
        const pending = result.pending || 0
        const previous = this.lastPending
        this.lastPending = pending
        if (previous === undefined) return
        if (pending > previous) {
          notifier.playAlert(3)
          wx.showToast({ title: '有新订单', icon: 'none' })
        }
        this.loadAll()
      })
      .catch(err => console.warn('poll pending failed', err))
  },

  toggleSound() {
    const next = !this.data.soundOn
    notifier.setSoundEnabled(next)
    this.setData({ soundOn: next })
    if (next) notifier.playAlert(1)
    toast(next ? '声音提醒已开启' : '声音提醒已关闭')
  },

  handlePending() {
    this.setData({ activeTab: 'pending' }, () => this.loadOrders())
  },

  // 前端校验：空范围、起止倒置、跨度过大都给出提示
  validateRange() {
    const { startDate, endDate } = this.data
    if (!startDate || !endDate) {
      this.setData({ rangeHint: '请选择开始日期和结束日期' })
      toast('请选择开始日期和结束日期')
      return false
    }
    if (startDate > endDate) {
      toast('开始日期不能晚于结束日期')
      return false
    }
    const days = (Date.parse(endDate) - Date.parse(startDate)) / 86400000
    if (days > 366) {
      toast('查询范围不能超过 12 个月')
      return false
    }
    return true
  },

  loadAll() {
    if (!this.validateRange()) return
    this.setData({
      rangeLabel: `${this.data.startDate} ~ ${this.data.endDate}`,
      rangeHint: ''
    })
    this.loadOrders()
    this.loadStats()
  },

  loadOrders() {
    const { activeTab, startDate, endDate } = this.data
    this.setData({ loading: true })
    wx.cloud
      .callFunction({
        name: 'order',
        data: { action: 'list', status: activeTab, startDate, endDate }
      })
      .then(res => {
        const result = (res && res.result) || {}
        if (!result.ok) {
          this.setData({ loading: false })
          if ((result.msg || '').indexOf('无权') > -1) this.setData({ authorized: false })
          return toast(result.msg || '订单加载失败')
        }
        const orders = (result.orders || []).map(item =>
          Object.assign({}, item, {
            statusLabel: statusText(item.status),
            timeText: formatTime(item.createTime),
            totalText: formatPrice(item.totalPrice)
          })
        )
        this.setData({ orders, loading: false, authorized: true })
      })
      .catch(err => {
        console.error('load admin orders failed', err)
        this.setData({ loading: false })
        toast('加载失败')
      })
  },

  // 区间营收由云函数聚合统计，不受列表 200 条上限影响
  loadStats() {
    const { startDate, endDate } = this.data
    return wx.cloud
      .callFunction({ name: 'order', data: { action: 'stats', startDate, endDate } })
      .then(res => {
        const result = (res && res.result) || {}
        if (!result.ok) return toast(result.msg || '统计失败')
        this.lastPending = result.pending || 0
        this.setData({
          summary: {
            pending: result.pending || 0,
            orderCount: result.orderCount || 0,
            revenue: formatPrice(result.revenue)
          }
        })
      })
      .catch(err => {
        console.error('load stats failed', err)
        toast('营收统计失败')
      })
  },

  onStartDate(e) {
    this.setData({ startDate: e.detail.value })
  },

  onEndDate(e) {
    this.setData({ endDate: e.detail.value })
  },

  quickRange(e) {
    const key = e.currentTarget.dataset.key
    let start = todayStr()
    let end = todayStr()
    if (key === 'month') start = monthStartStr()
    if (key === 'last30') start = daysAgoStr(29)
    this.setData({ startDate: start, endDate: end }, () => this.loadAll())
  },

  clearRange() {
    this.setData({
      startDate: '',
      endDate: '',
      rangeLabel: '',
      rangeHint: '请选择开始日期和结束日期',
      orders: [],
      loading: false,
      summary: { pending: 0, orderCount: 0, revenue: '0' }
    })
    toast('请选择开始日期和结束日期')
  },

  switchTab(e) {
    this.setData({ activeTab: e.currentTarget.dataset.key }, () => this.loadOrders())
  },

  updateStatus(e) {
    const { id, status } = e.currentTarget.dataset
    wx.showLoading({ title: '处理中' })
    wx.cloud
      .callFunction({ name: 'order', data: { action: 'updateStatus', orderId: id, status } })
      .then(res => {
        wx.hideLoading()
        const result = (res && res.result) || {}
        if (!result.ok) return toast(result.msg || '操作失败')
        wx.showToast({ title: '已更新', icon: 'success' })
        this.loadAll()
      })
      .catch(() => {
        wx.hideLoading()
        toast('操作失败')
      })
  },

  callPhone(e) {
    wx.makePhoneCall({ phoneNumber: e.currentTarget.dataset.phone }).catch(() => {})
  },

  goDetail(e) {
    wx.navigateTo({ url: '/pages/merchant/order-detail/order-detail?id=' + e.currentTarget.dataset.id })
  }
})
