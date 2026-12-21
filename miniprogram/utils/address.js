// 用户地址簿：存储在 users 集合的 addresses 数组字段
const SELECTED_KEY = 'selected_address'

function makeId() {
  return 'addr_' + Date.now().toString(36) + Math.floor(Math.random() * 1000)
}

function login() {
  return getApp().login()
}

function loadUserDoc() {
  const db = wx.cloud.database()
  return login().then(() =>
    db.collection('users').where({ openid: getApp().globalData.openid }).get()
  )
}

function getAddresses() {
  return loadUserDoc().then(res => {
    const doc = res.data && res.data[0]
    return (doc && doc.addresses) || []
  })
}

function saveAddresses(list) {
  return loadUserDoc().then(res => {
    const db = wx.cloud.database()
    const doc = res.data && res.data[0]
    if (doc) {
      return db.collection('users').doc(doc._id).update({ data: { addresses: list, updatedAt: Date.now() } })
    }
    return db.collection('users').add({
      data: { openid: getApp().globalData.openid, addresses: list, updatedAt: Date.now() }
    })
  })
}

// 新增或更新地址；最多保留 10 条；默认地址唯一
function upsertAddress(addr) {
  return getAddresses().then(list => {
    let item = list.find(a => a.id === addr.id)
    if (!item) {
      item = { id: makeId() }
      list.push(item)
    }
    item.name = addr.name
    item.phone = addr.phone
    item.address = addr.address
    if (addr.isDefault) {
      list.forEach(a => (a.isDefault = false))
      item.isDefault = true
    }
    if (list.length > 10) list = list.slice(-10)
    return saveAddresses(list).then(() => item)
  })
}

function removeAddress(id) {
  return getAddresses().then(list => saveAddresses(list.filter(a => a.id !== id)))
}

function setDefaultAddress(id) {
  return getAddresses().then(list => {
    list.forEach(a => (a.isDefault = a.id === id))
    return saveAddresses(list)
  })
}

function setSelected(addr) {
  wx.setStorageSync(SELECTED_KEY, addr)
}

function getSelected() {
  return wx.getStorageSync(SELECTED_KEY) || null
}

function getDefault() {
  return getAddresses().then(list => list.find(a => a.isDefault) || list[0] || null)
}

module.exports = {
  getAddresses,
  saveAddresses,
  upsertAddress,
  removeAddress,
  setDefaultAddress,
  setSelected,
  getSelected,
  getDefault,
  makeId
}
