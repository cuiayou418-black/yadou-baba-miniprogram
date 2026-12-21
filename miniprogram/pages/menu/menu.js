const db = wx.cloud.database()
const cart = require('../../utils/cart')
const { SHOP } = require('../../utils/config')
const { formatPrice, normalizeDish, toast } = require('../../utils/util')

const PAGE_SIZE = 20

Page({
  data: {
    shop: SHOP,
    categories: [],
    activeIndex: 0,
    activeCategory: '',
    keyword: '',
    searchMode: false,
    searchResults: [],
    dishes: [],
    countMap: {},
    totalCount: 0,
    totalPrice: '0',
    loading: true,
    hasMore: true,
    justAddedKey: ''
  },

  onLoad(options) {
    const cached = wx.getStorageSync('pending_category') || ''
    wx.removeStorageSync('pending_category')
    this.pendingCategory = options && options.category ? decodeURIComponent(options.category) : cached
    this.page = 0
    this.allDishes = []
    this.loadCategories()
    this.loadDishes(true)
  },

  onShow() {
    this.refreshCartBar()
    const cached = wx.getStorageSync('pending_category') || ''
    if (!cached) return
    wx.removeStorageSync('pending_category')
    const index = this.data.categories.findIndex(item => item.name === cached)
    if (index > -1) {
      this.setData({ activeIndex: index, activeCategory: cached }, () => this.filterDishes())
    } else {
      this.pendingCategory = cached
    }
  },

  // 搜索走云端正则查询，清空后恢复分页列表
  onSearch(e) {
    const keyword = (e.detail.value || '').trim()
    this.setData({ keyword }, () => {
      if (!keyword) {
        this.setData({ searchMode: false, searchResults: [] }, () => this.filterDishes())
        return
      }
      const reg = db.RegExp({ regexp: keyword, options: 'i' })
      db.collection('dishes')
        .where({ onSale: true, name: reg })
        .limit(30)
        .get()
        .then(res => {
          this.setData(
            { searchMode: true, searchResults: (res.data || []).map(normalizeDish) },
            () => this.filterDishes()
          )
        })
        .catch(err => {
          console.error('search dishes failed', err)
          toast('搜索失败')
        })
    })
  },

  clearSearch() {
    this.setData({ keyword: '', searchMode: false, searchResults: [] }, () => this.filterDishes())
  },

  loadCategories() {
    db.collection('categories')
      .orderBy('sort', 'asc')
      .get()
      .then(res => {
        const list = [{ _id: 'all', name: '全部' }].concat(res.data || [])
        let index = 0
        if (this.pendingCategory) {
          const found = list.findIndex(item => item.name === this.pendingCategory)
          if (found > -1) index = found
        }
        this.setData(
          {
            categories: list,
            activeIndex: index,
            activeCategory: list[index].name
          },
          () => this.filterDishes()
        )
      })
      .catch(err => {
        console.error('menu load categories failed', err)
        this.setData({ categories: [{ _id: 'all', name: '全部' }] })
      })
  },

  // 分页加载菜品（在售），首次 loading 显示骨架屏
  loadDishes(reset) {
    if (reset) {
      this.page = 0
      this.allDishes = []
      this.setData({ loading: true, hasMore: true })
    }
    db.collection('dishes')
      .where({ onSale: true })
      .orderBy('sort', 'asc')
      .skip(this.page * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .get()
      .then(res => {
        const list = (res.data || []).map(normalizeDish)
        this.allDishes = this.allDishes.concat(list)
        this.page += 1
        this.setData({ loading: false, hasMore: list.length === PAGE_SIZE })
        this.filterDishes()
      })
      .catch(err => {
        console.error('menu load dishes failed', err)
        this.setData({ loading: false, hasMore: false })
        this.filterDishes()
      })
  },

  loadMore() {
    if (!this.data.hasMore || this.data.loading) return
    this.loadDishes(false)
  },

  filterDishes() {
    const list = this.data.searchMode ? this.data.searchResults : this.allDishes || []
    const name = this.data.activeCategory
    const dishes = this.data.searchMode || !name || name === '全部'
      ? list
      : list.filter(item => item.category === name)
    this.setData({ dishes })
  },

  refreshCartBar() {
    const list = cart.getCart()
    const countMap = {}
    list.forEach(item => {
      countMap[item.dishId] = (countMap[item.dishId] || 0) + item.count
    })
    this.setData({
      countMap,
      totalCount: cart.totalCount(list),
      totalPrice: formatPrice(cart.totalPrice(list))
    })
    cart.refreshBadge(list)
  },

  selectCategory(e) {
    const index = Number(e.currentTarget.dataset.index)
    this.setData(
      {
        activeIndex: index,
        activeCategory: this.data.categories[index].name
      },
      () => this.filterDishes()
    )
  },

  // 无小料的菜品直接加入购物车；有小料的跳转详情页选择
  addDish(e) {
    const item = e.currentTarget.dataset.item
    if (item.condiments && item.condiments.length) {
      return wx.navigateTo({ url: '/pages/detail/detail?id=' + item._id })
    }
    cart.addItem(item, item.spice || '', [], 1)
    this.setData({ justAddedKey: item._id })
    setTimeout(() => this.setData({ justAddedKey: '' }), 320)
    this.refreshCartBar()
  },

  changeCount(e) {
    const { item, step } = e.currentTarget.dataset
    const key = cart.keyOf(item._id, item.spice || '', [])
    const current = this.data.countMap[item._id] || 0
    const next = current + Number(step)
    cart.updateCount(key, next)
    this.refreshCartBar()
  },

  goDetail(e) {
    wx.navigateTo({ url: '/pages/detail/detail?id=' + e.currentTarget.dataset.id })
  },

  goCart() {
    wx.switchTab({ url: '/pages/cart/cart' })
  },

  callPhone(e) {
    wx.makePhoneCall({ phoneNumber: e.currentTarget.dataset.phone }).catch(() => {})
  }
})
