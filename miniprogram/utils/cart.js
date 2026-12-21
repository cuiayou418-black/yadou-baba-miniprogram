const { formatPrice } = require('./util')
const STORAGE_KEY = 'duckdad_cart'

// 购物车条目唯一键：菜品 + 辣度 + 小料（小料排序后拼接，保证选择顺序不影响去重）
function keyOf(dishId, spice, condiments) {
  const extras = (condiments || []).slice().sort().join('+')
  return `${dishId || 'dish'}#${spice || ''}#${extras}`
}

function getCart() {
  return wx.getStorageSync(STORAGE_KEY) || []
}

function saveCart(list) {
  wx.setStorageSync(STORAGE_KEY, list)
  refreshBadge(list)
  return list
}

function addItem(dish, spice, condiments, count) {
  const list = getCart()
  const extras = condiments || []
  const key = keyOf(dish._id, spice, extras)
  const found = list.find(item => item.key === key)
  if (found) {
    found.count += count || 1
  } else {
    list.push({
      key,
      dishId: dish._id,
      name: dish.name,
      price: Number(dish.price) || 0,
      imageUrl: dish.imageUrl || '',
      spice: spice || '',
      condiments: extras.slice(),
      count: count || 1
    })
  }
  return saveCart(list)
}

function updateCount(key, count) {
  const list = getCart().map(item => (item.key === key ? Object.assign({}, item, { count }) : item))
  return saveCart(list.filter(item => item.count > 0))
}

function clear() {
  return saveCart([])
}

function totalCount(list) {
  return (list || getCart()).reduce((sum, item) => sum + item.count, 0)
}

function totalPrice(list) {
  return (list || getCart()).reduce((sum, item) => sum + item.count * item.price, 0)
}

function refreshBadge(list) {
  const count = totalCount(list)
  if (count > 0) {
    wx.setTabBarBadge({ index: 2, text: String(count > 99 ? '99+' : count) })
  } else {
    wx.removeTabBarBadge({ index: 2 })
  }
}

function countOfDish(dishId) {
  return getCart().reduce((sum, item) => (item.dishId === dishId ? sum + item.count : sum), 0)
}

module.exports = {
  STORAGE_KEY,
  keyOf,
  getCart,
  saveCart,
  addItem,
  updateCount,
  clear,
  totalCount,
  totalPrice,
  refreshBadge,
  countOfDish,
  formatPrice
}
