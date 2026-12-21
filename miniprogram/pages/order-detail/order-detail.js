const { SHOP, PAY_METHOD_TEXT, PAY_STATUS_TEXT } = require('../../utils/config')
const { formatPrice, formatTime, statusText, toast } = require('../../utils/util')

Page({
  data: {
    order: null,
    shop: SHOP,
    loading: true
  },

  onLoad(options) {
    this.orderId = options.id
  },

  onShow() {
    this.loadOrder()
  },

  loadOrder() {
    this.setData({ loading: true })
    wx.cloud
      .callFunction({ name: 'order', data: { action: 'detail', orderId: this.orderId } })
      .then(res => {
        const result = (res && res.result) || {}
        if (!result.ok) {
          this.setData({ loading: false })
          return toast(result.msg || '订单不存在')
        }
        const order = result.order
        order.statusLabel = statusText(order.status)
        order.timeText = formatTime(order.createTime)
        order.totalText = formatPrice(order.totalPrice)
        order.payMethodLabel = PAY_METHOD_TEXT[order.payMethod] || '货到付款'
        order.payStatusLabel = PAY_STATUS_TEXT[order.payStatus] || '未支付'
        order.items = (order.items || []).map(item =>
          Object.assign({}, item, {
            priceText: formatPrice(item.price),
            subText: formatPrice(item.price * item.count)
          })
        )
        this.setData({ order, loading: false })
      })
      .catch(err => {
        console.error('load order failed', err)
        this.setData({ loading: false })
        toast('加载失败')
      })
  },

  callPhone(e) {
    wx.makePhoneCall({ phoneNumber: e.currentTarget.dataset.phone }).catch(() => {})
  },

  cancelOrder() {
    wx.showModal({
      title: '取消订单',
      content: '确认取消该订单？',
      success: res => {
        if (!res.confirm) return
        wx.showLoading({ title: '处理中' })
        wx.cloud
          .callFunction({ name: 'order', data: { action: 'cancel', orderId: this.orderId } })
          .then(res2 => {
            wx.hideLoading()
            const result = (res2 && res2.result) || {}
            if (!result.ok) return toast(result.msg || '取消失败')
            wx.showToast({ title: '已取消', icon: 'success' })
            this.loadOrder()
          })
          .catch(() => {
            wx.hideLoading()
            toast('取消失败')
          })
      }
    })
  }
})
