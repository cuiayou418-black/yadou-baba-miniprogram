const db = wx.cloud.database()
const cart = require('../../utils/cart')
const { SHOP, SPICE_LEVELS } = require('../../utils/config')
const { formatPrice, toast, normalizeDish } = require('../../utils/util')

Page({
  data: {
    shop: SHOP,
    spiceLevels: SPICE_LEVELS,
    categories: [],
    recommend: [],
    banner: null,
    isAdmin: false,
    loading: true,
    justAddedKey: '',
    totalCount: 0,
    totalPrice: '0'
  },

  onLoad() {
    this.loadData()
  },

  onShow() {
    this.refreshCartBar()
    this.checkAdmin()
  },

  loadData() {
    db.collection('categories')
      .orderBy('sort', 'asc')
      .get()
      .then(res => this.setData({ categories: res.data || [] }))
      .catch(err => {
        console.error('index load categories failed', err)
        this.setData({ categories: [] })
      })

    db.collection('dishes')
      .where({ onSale: true })
      .orderBy('sales', 'desc')
      .limit(10)
      .get()
      .then(res => {
        const recommend = (res.data || []).map(normalizeDish)
        this.setData({ recommend, banner: recommend[0] || null, loading: false })
      })
      .catch(err => {
        console.error('index load dishes failed', err)
        this.setData({ recommend: [], loading: false })
      })
  },

  refreshCartBar() {
    const list = cart.getCart()
    this.setData({
      totalCount: cart.totalCount(list),
      totalPrice: formatPrice(cart.totalPrice(list))
    })
    cart.refreshBadge(list)
  },

  checkAdmin() {
    const app = getApp()
    if (app.globalData.isAdmin) {
      this.setData({ isAdmin: true })
      return
    }
    app.login()
      .then(() => this.setData({ isAdmin: getApp().globalData.isAdmin }))
      .catch(() => {})
  },

  callPhone(e) {
    const phone = e.currentTarget.dataset.phone
    wx.makePhoneCall({ phoneNumber: phone }).catch(() => {})
  },

  goCategory(e) {
    const name = e.currentTarget.dataset.name || ''
    // menu 是 tabBar 页面，只能用 switchTab，分类通过本地缓存传递
    wx.setStorageSync('pending_category', name)
    wx.switchTab({ url: '/pages/menu/menu' })
  },

  addToCart(e) {
    const item = e.currentTarget.dataset.item
    // 有小料的菜品需先进入详情页选择小料
    if (item.condiments && item.condiments.length) {
      return wx.navigateTo({ url: '/pages/detail/detail?id=' + item._id })
    }
    cart.addItem(item, item.spice || '', [], 1)
    this.setData({ justAddedKey: item._id })
    setTimeout(() => this.setData({ justAddedKey: '' }), 320)
    this.refreshCartBar()
  },

  goMenu() {
    wx.switchTab({ url: '/pages/menu/menu' })
  },

  goOrders() {
    wx.switchTab({ url: '/pages/orders/orders' })
  },

  goAddress() {
    wx.navigateTo({ url: '/pages/address/address' })
  },

  goBanner() {
    const banner = this.data.banner
    if (banner && banner._id) {
      return wx.navigateTo({ url: '/pages/detail/detail?id=' + banner._id })
    }
    this.goMenu()
  },

  goMerchantOrders() {
    wx.navigateTo({ url: '/pages/merchant/orders/orders' })
  },

  goMerchantDishes() {
    wx.navigateTo({ url: '/pages/merchant/dishes/dishes' })
  },

  goDish(e) {
    const id = e.currentTarget.dataset.id
    wx.navigateTo({ url: '/pages/detail/detail?id=' + id })
  }
})
