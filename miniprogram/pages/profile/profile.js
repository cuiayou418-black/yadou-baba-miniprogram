const db = wx.cloud.database()
const addressApi = require('../../utils/address')
const { SHOP } = require('../../utils/config')
const { toast } = require('../../utils/util')

Page({
  data: {
    profile: { avatarUrl: '', nickName: '', phone: '' },
    isAdmin: false,
    addressCount: 0,
    notifyTemplateId: '',
    notifyRemaining: 0,
    notifyConfigured: false,
    pendingCount: 0,
    shop: SHOP
  },

  onLoad() {
    const app = getApp()
    const profile = app.globalData.profile || wx.getStorageSync('profile') || {}
    this.setData({ profile: Object.assign({ avatarUrl: '', nickName: '', phone: '' }, profile) })
  },

  onShow() {
    const app = getApp()
    if (app.globalData.isAdmin) {
      this.setData({ isAdmin: true }, () => this.loadNotifyStatus())
    } else {
      app.login()
        .then(() => {
          this.setData({ isAdmin: getApp().globalData.isAdmin }, () => this.loadNotifyStatus())
        })
        .catch(() => {})
    }
    this.loadAddressCount()
  },

  // 商家 Tab 角标：有待接单订单时显示数字
  loadNotifyStatus() {
    if (!this.data.isAdmin) {
      wx.removeTabBarBadge({ index: 4, fail: () => {} })
      return
    }
    wx.cloud
      .callFunction({ name: 'notify', data: { action: 'status' } })
      .then(res => {
        const result = (res && res.result) || {}
        if (!result.ok) return
        const pending = result.pending || 0
        this.setData({
          notifyTemplateId: result.templateId || '',
          notifyRemaining: result.remaining || 0,
          notifyConfigured: !!result.configured,
          pendingCount: pending
        })
        if (pending > 0) {
          wx.setTabBarBadge({ index: 4, text: String(pending > 99 ? '99+' : pending), fail: () => {} })
        } else {
          wx.removeTabBarBadge({ index: 4, fail: () => {} })
        }
      })
      .catch(err => console.warn('load notify status failed', err))
  },

  // 订阅消息为「授权一次、下发一条」：每次点击累计一次可发送次数
  enableNotify() {
    const tpl = this.data.notifyTemplateId
    if (!tpl) return toast('请先在 notify 集合配置订阅消息模板 ID')
    wx.requestSubscribeMessage({
      tmplIds: [tpl],
      success: res => {
        if (res[tpl] !== 'accept') return toast('未授权，仍可使用小程序内提醒')
        wx.cloud
          .callFunction({ name: 'notify', data: { action: 'subscribe' } })
          .then(res2 => {
            const result = (res2 && res2.result) || {}
            if (!result.ok) return toast(result.msg || '开启失败')
            wx.showToast({ title: '提醒已开启', icon: 'success' })
            this.loadNotifyStatus()
          })
          .catch(() => toast('开启失败'))
      },
      fail: err => {
        console.warn('requestSubscribeMessage failed', err)
        toast('订阅失败，请检查模板 ID')
      }
    })
  },

  loadAddressCount() {
    addressApi
      .getAddresses()
      .then(list => this.setData({ addressCount: list.length }))
      .catch(() => {})
  },

  onChooseAvatar(e) {
    const avatarUrl = (e.detail && e.detail.avatarUrl) || ''
    this.setData({ 'profile.avatarUrl': avatarUrl })
    this.save()
  },

  onNickName(e) {
    this.setData({ 'profile.nickName': e.detail.value })
  },

  onPhone(e) {
    this.setData({ 'profile.phone': e.detail.value })
  },

  save() {
    const profile = this.data.profile
    getApp().saveProfile(profile)
    getApp()
      .login()
      .then(() =>
        db.collection('users')
          .where({ openid: getApp().globalData.openid })
          .get()
      )
      .then(res => {
        const doc = { openid: getApp().globalData.openid, updatedAt: Date.now() }
        Object.assign(doc, this.data.profile)
        if (res.data && res.data.length) {
          return db.collection('users').doc(res.data[0]._id).update({ data: doc })
        }
        return db.collection('users').add({ data: doc })
      })
      .then(() => toast('已保存', 'success'))
      .catch(err => {
        console.error('save profile failed', err)
        toast('保存失败')
      })
  },

  goOrders() {
    wx.switchTab({ url: '/pages/orders/orders' })
  },

  goMerchantOrders() {
    wx.navigateTo({ url: '/pages/merchant/orders/orders' })
  },

  goAddressBook() {
    wx.navigateTo({ url: '/pages/address/address' })
  },

  goMerchantDishes() {
    wx.navigateTo({ url: '/pages/merchant/dishes/dishes' })
  },

  callPhone(e) {
    wx.makePhoneCall({ phoneNumber: e.currentTarget.dataset.phone }).catch(() => {})
  }
})
