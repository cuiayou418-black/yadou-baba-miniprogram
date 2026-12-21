const cart = require('../../utils/cart')
const addressApi = require('../../utils/address')
const { SHOP, DELIVERY, PAYMENT } = require('../../utils/config')
const { formatPrice, toast } = require('../../utils/util')

Page({
  data: {
    items: [],
    totalCount: 0,
    totalPrice: '0',
    remark: '',
    form: { name: '', phone: '', address: '' },
    selectedAddress: null,
    payMethods: PAYMENT.methods,
    payMethod: 'cod',
    shop: SHOP,
    submitting: false
  },

  onShow() {
    const selected = addressApi.getSelected()
    const profile = getApp().globalData.profile || wx.getStorageSync('profile') || {}
    const form = selected
      ? { name: selected.name, phone: selected.phone, address: selected.address }
      : { name: profile.nickName || '', phone: profile.phone || '', address: profile.address || '' }
    this.setData({
      items: this.formatItems(cart.getCart()),
      selectedAddress: selected,
      form
    })
    this.refresh()
  },

  formatItems(list) {
    return list.map(item => Object.assign({}, item, { priceText: formatPrice(item.price * item.count) }))
  },

  refresh() {
    const list = this.data.items
    this.setData({
      totalCount: cart.totalCount(list),
      totalPrice: formatPrice(cart.totalPrice(list))
    })
    cart.refreshBadge(list)
  },

  changeCount(e) {
    const { key, step } = e.currentTarget.dataset
    const current = this.data.items.find(item => item.key === key)
    if (!current) return
    const next = current.count + Number(step)
    const items = this.formatItems(cart.updateCount(key, next))
    this.setData({ items }, () => this.refresh())
  },

  clearAll() {
    wx.showModal({
      title: '清空购物车',
      content: '确认清空全部已选菜品？',
      success: res => {
        if (!res.confirm) return
        this.setData({ items: this.formatItems(cart.clear()) }, () => this.refresh())
      }
    })
  },

  onInput(e) {
    const { field } = e.currentTarget.dataset
    this.setData({ [`form.${field}`]: e.detail.value })
  },

  onRemark(e) {
    this.setData({ remark: e.detail.value })
  },

  goMenu() {
    wx.switchTab({ url: '/pages/menu/menu' })
  },

  goAddressBook() {
    wx.navigateTo({ url: '/pages/address/address?mode=select' })
  },

  selectPay(e) {
    const method = e.currentTarget.dataset.method
    if (!method.enabled) return toast('微信支付暂未开通')
    this.setData({ payMethod: method.key })
  },

  // 配送范围校验：地址需包含本市区关键字，否则提示电话/邮寄
  checkDeliveryRange(address) {
    if (String(address).indexOf(DELIVERY.cityKeyword) > -1) return true
    wx.showModal({
      title: '配送范围提示',
      content: DELIVERY.outCityTip,
      confirmText: '拨打电话',
      cancelText: '重新填写',
      success: res => {
        if (res.confirm) {
          wx.makePhoneCall({ phoneNumber: SHOP.phones[0] }).catch(() => {})
        }
      }
    })
    return false
  },

  submit() {
    if (this.data.submitting) return
    const { name, phone, address } = this.data.form
    const items = this.data.items
    if (!items.length) return toast('购物车还是空的')
    if (!name) return toast('请填写联系人')
    if (!/^1\d{10}$/.test(phone)) return toast('请填写正确的手机号')
    if (!address) return toast('请填写配送地址')
    if (!this.checkDeliveryRange(address)) return

    this.setData({ submitting: true })
    wx.showLoading({ title: '提交中' })

    getApp()
      .login()
      .then(() => {
        const payload = {
          action: 'create',
          payMethod: this.data.payMethod,
          items: items.map(item => ({
            dishId: item.dishId,
            name: item.name,
            price: item.price,
            count: item.count,
            spice: item.spice,
            condiments: item.condiments || [],
            imageUrl: item.imageUrl
          })),
          name,
          phone,
          address,
          remark: this.data.remark
        }
        return wx.cloud.callFunction({ name: 'order', data: payload })
      })
      .then(res => {
        wx.hideLoading()
        const result = res && res.result
        if (!result || !result.ok) {
          this.setData({ submitting: false })
          return toast((result && result.msg) || '下单失败')
        }
        cart.clear()
        // 下单成功后把本次地址并入地址簿
        addressApi.upsertAddress({ name, phone, address, isDefault: !this.data.selectedAddress }).catch(() => {})
        this.setData({ items: [], submitting: false })
        wx.showToast({ title: '下单成功', icon: 'success' })
        wx.switchTab({ url: '/pages/orders/orders' })
      })
      .catch(err => {
        wx.hideLoading()
        this.setData({ submitting: false })
        console.error('submit order failed', err)
        toast('下单失败，请重试')
      })
  }
})
