const { SPICE_LEVELS } = require('../../../utils/config')
const { toast } = require('../../../utils/util')

const SPICE_OPTIONS = ['不辣'].concat(SPICE_LEVELS)

Page({
  data: {
    dishId: '',
    spiceOptions: SPICE_OPTIONS,
    spiceIndex: 1,
    categories: [],
    categoryIndex: 0,
    condimentOptions: [],
    form: {
      name: '',
      price: '',
      desc: '',
      tags: '',
      spice: '微辣',
      category: '',
      condiments: [],
      imageUrl: '',
      sort: 99,
      onSale: true,
      sales: 0
    }
  },

  onLoad(options) {
    this.dishId = options.id || ''
    this.loadCategories()
    this.loadCondiments()
    if (this.dishId) {
      wx.setNavigationBarTitle({ title: '编辑菜品' })
      this.loadDish()
    } else {
      wx.setNavigationBarTitle({ title: '新增菜品' })
    }
  },

  loadCondiments() {
    wx.cloud
      .database()
      .collection('condiments')
      .orderBy('sort', 'asc')
      .get()
      .then(res => {
        this.condimentNames = (res.data || []).map(item => item.name)
        this.buildCondimentOptions()
      })
      .catch(() => {})
  },

  // 小料以 [{name, checked}] 渲染，避免 WXML 内做数组查找
  buildCondimentOptions() {
    const selected = this.data.form.condiments || []
    this.setData({
      condimentOptions: (this.condimentNames || []).map(name => ({
        name,
        checked: selected.indexOf(name) > -1
      }))
    })
  },

  toggleCondiment(e) {
    const index = Number(e.currentTarget.dataset.index)
    const options = this.data.condimentOptions.map((item, i) =>
      i === index ? { name: item.name, checked: !item.checked } : item
    )
    this.setData({
      condimentOptions: options,
      'form.condiments': options.filter(item => item.checked).map(item => item.name)
    })
  },

  loadCategories() {
    wx.cloud
      .database()
      .collection('categories')
      .orderBy('sort', 'asc')
      .get()
      .then(res => {
        const list = (res.data || []).map(item => item.name)
        this.setData({ categories: list })
        if (!this.data.form.category && list.length) {
          this.setData({ 'form.category': list[0] })
        }
      })
      .catch(() => {})
  },

  loadDish() {
    wx.cloud
      .callFunction({ name: 'dish', data: { action: 'detail', dishId: this.dishId } })
      .then(res => {
        const result = (res && res.result) || {}
        if (!result.ok) return toast(result.msg || '菜品不存在')
        const dish = result.dish
        this.setData({
          form: Object.assign({}, this.data.form, dish, {
            tags: (dish.tags || []).join('、'),
            condiments: Array.isArray(dish.condiments) ? dish.condiments : []
          })
        })
        this.buildCondimentOptions()
        const index = this.data.categories.indexOf(dish.category)
        if (index > -1) this.setData({ categoryIndex: index })
        const spiceIndex = this.data.spiceOptions.indexOf(dish.spice || '微辣')
        this.setData({ spiceIndex: spiceIndex > -1 ? spiceIndex : 0 })
      })
      .catch(() => toast('加载失败'))
  },

  onInput(e) {
    const { field } = e.currentTarget.dataset
    this.setData({ [`form.${field}`]: e.detail.value })
  },

  onCategory(e) {
    const index = Number(e.currentTarget.detail.value)
    this.setData({
      categoryIndex: index,
      'form.category': this.data.categories[index]
    })
  },

  onSpice(e) {
    const index = Number(e.detail.value)
    this.setData({ spiceIndex: index, 'form.spice': this.data.spiceOptions[index] })
  },

  onSaleChange(e) {
    this.setData({ 'form.onSale': e.detail.value })
  },

  chooseImage() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sizeType: ['compressed'],
      success: res => {
        const file = res.tempFiles && res.tempFiles[0]
        if (!file) return
        wx.showLoading({ title: '上传中' })
        const suffix = (file.tempFilePath.match(/\.[a-zA-Z0-9]+$/) || ['.jpg'])[0]
        const cloudPath = `dishes/${this.dishId || 'new'}_${Date.now()}${suffix}`
        wx.cloud
          .uploadFile({ cloudPath, filePath: file.tempFilePath })
          .then(uploadRes => {
            wx.hideLoading()
            this.setData({ 'form.imageUrl': uploadRes.fileID })
            toast('图片已上传云端', 'success')
          })
          .catch(err => {
            wx.hideLoading()
            console.error('upload failed', err)
            toast('图片上传失败')
          })
      }
    })
  },

  save() {
    const form = this.data.form
    if (!form.name) return toast('请填写菜品名称')
    if (!(Number(form.price) >= 0)) return toast('请填写正确的价格')

    const data = Object.assign({}, form, {
      price: Number(form.price),
      sort: Number(form.sort) || 99,
      sales: Number(form.sales) || 0,
      tags: String(form.tags || '')
        .split(/[、,，\s]+/)
        .filter(Boolean)
    })

    wx.showLoading({ title: '保存中' })
    wx.cloud
      .callFunction({
        name: 'dish',
        data: { action: 'save', dishId: this.dishId, data }
      })
      .then(res => {
        wx.hideLoading()
        const result = (res && res.result) || {}
        if (!result.ok) return toast(result.msg || '保存失败')
        wx.showToast({ title: '已保存', icon: 'success' })
        wx.navigateBack()
      })
      .catch(err => {
        wx.hideLoading()
        console.error('save dish failed', err)
        toast('保存失败')
      })
  },

  removeDish() {
    if (!this.dishId) return
    wx.showModal({
      title: '删除菜品',
      content: '删除后不可恢复，确认删除？',
      success: res => {
        if (!res.confirm) return
        wx.cloud
          .callFunction({ name: 'dish', data: { action: 'remove', dishId: this.dishId } })
          .then(res2 => {
            const result = (res2 && res2.result) || {}
            if (!result.ok) return toast(result.msg || '删除失败')
            wx.showToast({ title: '已删除', icon: 'success' })
            wx.navigateBack()
          })
          .catch(() => toast('删除失败'))
      }
    })
  }
})
