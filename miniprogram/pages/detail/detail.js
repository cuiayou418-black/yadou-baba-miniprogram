const db = wx.cloud.database()
const cart = require('../../utils/cart')
const { SPICE_LEVELS } = require('../../utils/config')
const { formatPrice, normalizeDish, toast } = require('../../utils/util')

Page({
  data: {
    dish: null,
    loading: true,
    spiceLevels: SPICE_LEVELS,
    spice: '',
    selectedCondiments: [],
    condimentList: [],
    count: 1,
    justAdded: false,
    totalCount: 0,
    totalPrice: '0'
  },

  onLoad(options) {
    this.dishId = options.id
    this.loadDish()
  },

  onShow() {
    this.refreshCartBar()
  },

  loadDish() {
    if (!this.dishId) return
    this.setData({ loading: true })
    db.collection('dishes')
      .doc(this.dishId)
      .get()
      .then(res => {
        const dish = normalizeDish(res.data || {})
        // 小料用 [{name, checked}] 结构，避免在 WXML 里做数组查找
        const condimentList = dish.condiments.map(name => ({ name, checked: false }))
        this.setData({
          dish,
          spice: dish.spice || '',
          condimentList,
          selectedCondiments: [],
          loading: false
        })
      })
      .catch(() => {
        this.setData({ loading: false })
        toast('菜品不存在或已下架')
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

  selectSpice(e) {
    this.setData({ spice: e.currentTarget.dataset.spice })
  },

  toggleCondiment(e) {
    const index = Number(e.currentTarget.dataset.index)
    const list = this.data.condimentList.map((item, i) =>
      i === index ? { name: item.name, checked: !item.checked } : item
    )
    this.setData({
      condimentList: list,
      selectedCondiments: list.filter(item => item.checked).map(item => item.name)
    })
  },

  changeCount(e) {
    const step = Number(e.currentTarget.dataset.step)
    const next = this.data.count + step
    this.setData({ count: next < 1 ? 1 : next })
  },

  addToCart() {
    const dish = this.data.dish
    if (!dish) return
    cart.addItem(dish, this.data.spice, this.data.selectedCondiments, this.data.count)
    this.setData({ justAdded: true })
    setTimeout(() => this.setData({ justAdded: false }), 320)
    this.refreshCartBar()
  },

  goCart() {
    wx.switchTab({ url: '/pages/cart/cart' })
  }
})
