const { CLOUD_ENV } = require('./utils/config')

App({
  globalData: {
    openid: '',
    isAdmin: false,
    profile: null
  },

  onLaunch() {
    if (!wx.cloud) {
      wx.showToast({ title: '请使用 2.2.3 及以上基础库', icon: 'none' })
      return
    }
    wx.cloud.init({ env: CLOUD_ENV, traceUser: true })
    const profile = wx.getStorageSync('profile')
    if (profile) this.globalData.profile = profile
  },

  // 微信授权登录：调用云函数 login 获取 openid，并标记是否为商家
  login() {
    if (this.globalData.openid) return Promise.resolve(this.globalData)
    return wx.cloud
      .callFunction({ name: 'login' })
      .then(res => {
        const data = (res && res.result) || {}
        this.globalData.openid = data.openid || ''
        this.globalData.isAdmin = !!data.isAdmin
        return this.globalData
      })
      .catch(err => {
        console.error('login failed', err)
        throw err
      })
  },

  saveProfile(profile) {
    this.globalData.profile = Object.assign({}, this.globalData.profile, profile)
    wx.setStorageSync('profile', this.globalData.profile)
    return this.globalData.profile
  }
})
