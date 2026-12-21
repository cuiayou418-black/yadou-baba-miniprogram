const { formatPrice, toast } = require('../../../utils/util')

Page({
  data: {
    dishes: [],
    loading: true,
    authorized: true,
    keyword: ''
  },

  onShow() {
    this.loadDishes()
  },

  loadDishes() {
    this.setData({ loading: true })
    wx.cloud
      .callFunction({ name: 'dish', data: { action: 'list' } })
      .then(res => {
        const result = (res && res.result) || {}
        if (!result.ok) {
          this.setData({ loading: false, authorized: false })
          return toast(result.msg || '无权访问')
        }
        const dishes = (result.dishes || []).map(item =>
          Object.assign({}, item, { priceText: formatPrice(item.price) })
        )
        this.setData({ dishes, allDishes: dishes, loading: false, authorized: true })
        this.filter()
      })
      .catch(err => {
        console.error('load dishes failed', err)
        this.setData({ loading: false })
        toast('加载失败')
      })
  },

  onSearch(e) {
    this.setData({ keyword: e.detail.value }, () => this.filter())
  },

  filter() {
    const keyword = (this.data.keyword || '').trim()
    const list = this.data.allDishes || []
    this.setData({
      dishes: keyword ? list.filter(item => item.name.indexOf(keyword) > -1) : list
    })
  },

  toggleSale(e) {
    const { id, onSale } = e.currentTarget.dataset
    wx.cloud
      .callFunction({ name: 'dish', data: { action: 'toggle', dishId: id, onSale: !onSale } })
      .then(res => {
        const result = (res && res.result) || {}
        if (!result.ok) return toast(result.msg || '操作失败')
        this.loadDishes()
      })
      .catch(() => toast('操作失败'))
  },

  removeDish(e) {
    const id = e.currentTarget.dataset.id
    wx.showModal({
      title: '删除菜品',
      content: '删除后不可恢复，确认删除？',
      success: res => {
        if (!res.confirm) return
        wx.cloud
          .callFunction({ name: 'dish', data: { action: 'remove', dishId: id } })
          .then(res2 => {
            const result = (res2 && res2.result) || {}
            if (!result.ok) return toast(result.msg || '删除失败')
            wx.showToast({ title: '已删除', icon: 'success' })
            this.loadDishes()
          })
          .catch(() => toast('删除失败'))
      }
    })
  },

  goEdit(e) {
    const id = e.currentTarget.dataset.id || ''
    wx.navigateTo({ url: '/pages/merchant/dish-edit/dish-edit' + (id ? '?id=' + id : '') })
  }
})
