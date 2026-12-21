const { formatPrice, formatTime, statusText, toast } = require('../../utils/util')

const PAGE_SIZE = 10
const STATUS_TABS = [
  { key: 'all', label: '全部' },
  { key: 'pending', label: '待接单' },
  { key: 'accepted', label: '备餐中' },
  { key: 'delivering', label: '配送中' },
  { key: 'completed', label: '已完成' },
  { key: 'cancelled', label: '已取消' }
]

Page({
  data: {
    tabs: STATUS_TABS,
    activeStatus: 'all',
    keyword: '',
    orders: [],
    loading: true,
    loadingMore: false,
    hasMore: true
  },

  onShow() {
    this.loadOrders(true)
  },

  onReachBottom() {
    this.loadOrders(false)
  },

  switchStatus(e) {
    const key = e.currentTarget.dataset.key
    if (key === this.data.activeStatus) return
    this.setData({ activeStatus: key }, () => this.loadOrders(true))
  },

  onSearch(e) {
    this.setData({ keyword: (e.detail.value || '').trim() }, () => this.loadOrders(true))
  },

  clearSearch() {
    this.setData({ keyword: '' }, () => this.loadOrders(true))
  },

  loadOrders(reset) {
    if (reset) {
      this.page = 0
      this.setData({ loading: true, hasMore: true })
    } else {
      if (this.data.loadingMore || !this.data.hasMore) return
      this.setData({ loadingMore: true })
    }
    getApp()
      .login()
      .then(() =>
        wx.cloud.callFunction({
          name: 'order',
          data: {
            action: 'myList',
            page: this.page,
            pageSize: PAGE_SIZE,
            status: this.data.activeStatus,
            keyword: this.data.keyword
          }
        })
      )
      .then(res => {
        const result = (res && res.result) || {}
        const list = (result.orders || []).map(item =>
          Object.assign({}, item, {
            statusLabel: statusText(item.status),
            timeText: formatTime(item.createTime),
            totalText: formatPrice(item.totalPrice),
            items: (item.items || []).map(dish =>
              Object.assign({}, dish, { priceText: formatPrice(dish.price * dish.count) })
            )
          })
        )
        this.page = this.page + 1
        this.setData({
          orders: reset ? list : this.data.orders.concat(list),
          loading: false,
          loadingMore: false,
          hasMore: !!result.hasMore
        })
      })
      .catch(err => {
        console.error('load orders failed', err)
        this.setData({ loading: false, loadingMore: false })
        toast('订单加载失败')
      })
  },

  goDetail(e) {
    wx.navigateTo({ url: '/pages/order-detail/order-detail?id=' + e.currentTarget.dataset.id })
  },

  goMenu() {
    wx.switchTab({ url: '/pages/menu/menu' })
  }
})
