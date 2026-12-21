const addressApi = require('../../utils/address')
const { toast } = require('../../utils/util')

Page({
  data: {
    mode: '',
    addresses: [],
    editing: null,
    form: { name: '', phone: '', address: '', isDefault: false },
    loading: true
  },

  onLoad(options) {
    this.setData({ mode: (options && options.mode) || '' })
  },

  onShow() {
    this.loadAddresses()
  },

  loadAddresses() {
    this.setData({ loading: true })
    addressApi
      .getAddresses()
      .then(list => this.setData({ addresses: list, loading: false }))
      .catch(() => this.setData({ addresses: [], loading: false }))
  },

  selectAddress(e) {
    if (this.data.mode !== 'select') return
    const addr = e.currentTarget.dataset.item
    addressApi.setSelected(addr)
    wx.navigateBack()
  },

  startAdd() {
    this.setData({
      editing: { id: '' },
      form: { name: '', phone: '', address: '', isDefault: false }
    })
  },

  startEdit(e) {
    const addr = e.currentTarget.dataset.item
    this.setData({
      editing: { id: addr.id },
      form: { name: addr.name, phone: addr.phone, address: addr.address, isDefault: !!addr.isDefault }
    })
  },

  cancelEdit() {
    this.setData({ editing: null })
  },

  onInput(e) {
    const { field } = e.currentTarget.dataset
    this.setData({ [`form.${field}`]: e.detail.value })
  },

  onDefaultChange(e) {
    this.setData({ 'form.isDefault': e.detail.value })
  },

  saveAddress() {
    const { name, phone, address, isDefault } = this.data.form
    if (!name) return toast('请填写联系人')
    if (!/^1\d{10}$/.test(phone)) return toast('请填写正确的手机号')
    if (!address) return toast('请填写地址')

    wx.showLoading({ title: '保存中' })
    addressApi
      .upsertAddress({ id: this.data.editing.id, name, phone, address, isDefault })
      .then(() => {
        wx.hideLoading()
        wx.showToast({ title: '已保存', icon: 'success' })
        this.setData({ editing: null })
        this.loadAddresses()
      })
      .catch(err => {
        wx.hideLoading()
        console.error('save address failed', err)
        toast('保存失败')
      })
  },

  removeAddress(e) {
    const id = e.currentTarget.dataset.id
    wx.showModal({
      title: '删除地址',
      content: '确认删除该地址？',
      success: res => {
        if (!res.confirm) return
        addressApi.removeAddress(id).then(() => this.loadAddresses()).catch(() => toast('删除失败'))
      }
    })
  },

  setDefault(e) {
    addressApi
      .setDefaultAddress(e.currentTarget.dataset.id)
      .then(() => this.loadAddresses())
      .catch(() => toast('设置失败'))
  }
})
