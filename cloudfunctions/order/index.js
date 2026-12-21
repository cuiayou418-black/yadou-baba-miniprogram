const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const _ = db.command
const VALID_STATUS = ['pending', 'accepted', 'delivering', 'completed', 'cancelled']

// 配送规则：无起送门槛、免费配送，仅支持本市区
const DELIVERY = { minAmount: 0, fee: 0, cityKeyword: '本市区' }
const PAY_METHODS = ['cod', 'wxpay'] // wxpay 预留，暂无商户号下单时拒绝

async function isAdmin(openid) {
  const res = await db.collection('admins').where({ openid }).count()
  return res.total > 0
}

function pad(n) {
  return n < 10 ? '0' + n : String(n)
}

function makeOrderNo() {
  const d = new Date()
  const base = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`
  return `DD${base}${Math.floor(Math.random() * 900 + 100)}`
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

// 解析日期区间（按北京时间）；两个都为空表示不限范围
function parseRange(event) {
  const start = event.startDate || ''
  const end = event.endDate || ''
  if (!start && !end) return { ok: true, range: null }
  if (!start || !end) return { ok: false, msg: '请选择完整的开始和结束日期' }
  if (!DATE_RE.test(start) || !DATE_RE.test(end)) return { ok: false, msg: '日期格式不正确' }
  const startMs = Date.parse(start + 'T00:00:00+08:00')
  const endMs = Date.parse(end + 'T23:59:59+08:00')
  if (isNaN(startMs) || isNaN(endMs)) return { ok: false, msg: '日期格式不正确' }
  if (startMs > endMs) return { ok: false, msg: '开始日期不能晚于结束日期' }
  if (endMs - startMs > 366 * 24 * 60 * 60 * 1000) {
    return { ok: false, msg: '查询范围不能超过 12 个月' }
  }
  return { ok: true, range: { startMs, endMs } }
}

function rangeCondition(range) {
  return _.gte(range.startMs).and(_.lte(range.endMs))
}

// 下单：以云端菜品价格为准重新计价，防止客户端篡改
async function createOrder(event, OPENID) {
  const items = Array.isArray(event.items) ? event.items : []
  if (!items.length) return { ok: false, msg: '请先选择菜品' }
  if (!event.name || !event.phone || !event.address) {
    return { ok: false, msg: '请完善配送信息' }
  }
  if (String(event.address).indexOf(DELIVERY.cityKeyword) === -1) {
    return { ok: false, msg: '目前仅支持本市区配送；外地可抽真空邮寄，请电话联系' }
  }
  if (event.payMethod === 'wxpay') {
    return { ok: false, msg: '微信支付暂未开通，请选择货到付款' }
  }

  const validItems = items
    .filter(item => item && item.dishId && Number(item.count) > 0)
    .map(item => ({
      dishId: item.dishId,
      name: String(item.name || ''),
      price: Number(item.price) || 0,
      count: Math.min(Number(item.count) || 1, 99),
      spice: item.spice || '',
      condiments: Array.isArray(item.condiments) ? item.condiments.map(String) : [],
      imageUrl: item.imageUrl || ''
    }))

  if (!validItems.length) return { ok: false, msg: '菜品信息有误' }

  const dishRes = await db
    .collection('dishes')
    .where({ _id: _.in(validItems.map(item => item.dishId)) })
    .get()

  const dishMap = {}
  ;(dishRes.data || []).forEach(dish => {
    dishMap[dish._id] = dish
  })

  let totalPrice = 0
  for (const item of validItems) {
    const dish = dishMap[item.dishId]
    if (!dish) return { ok: false, msg: `菜品 ${item.name} 不存在` }
    if (dish.onSale === false) return { ok: false, msg: `${dish.name} 已下架` }
    item.price = Number(dish.price) || 0
    item.name = dish.name
    // 小料免费（0 元），仅保留该菜品可选的小料，防止越权提交
    const allowed = Array.isArray(dish.condiments) ? dish.condiments : []
    item.condiments = item.condiments.filter(c => allowed.indexOf(c) > -1)
    totalPrice += item.price * item.count
  }
  totalPrice += Number(DELIVERY.fee) || 0
  if (totalPrice < DELIVERY.minAmount) {
    return { ok: false, msg: `满 ${DELIVERY.minAmount} 元起送` }
  }

  const orderNo = makeOrderNo()
  const doc = {
    orderNo,
    openid: OPENID,
    items: validItems,
    totalPrice: Number(totalPrice.toFixed(2)),
    name: String(event.name),
    phone: String(event.phone),
    address: String(event.address),
    remark: String(event.remark || ''),
    payMethod: PAY_METHODS.indexOf(event.payMethod) > -1 ? event.payMethod : 'cod',
    payStatus: 'unpaid',
    deliveryFee: Number(DELIVERY.fee) || 0,
    status: 'pending',
    createTime: Date.now(),
    updateTime: Date.now()
  }

  const addRes = await db.collection('orders').add({ data: doc })

  for (const item of validItems) {
    await db
      .collection('dishes')
      .doc(item.dishId)
      .update({ data: { sales: _.inc(item.count) } })
      .catch(() => {})
  }

  // 新订单提醒：通知失败不影响下单结果
  await cloud
    .callFunction({
      name: 'notify',
      data: { action: 'send', fromCloud: true, orderId: addRes._id, type: 'new' }
    })
    .catch(err => console.warn('notify new order failed', err))

  return { ok: true, orderId: addRes._id, orderNo, totalPrice: doc.totalPrice }
}

async function myList(event, OPENID) {
  const page = Math.max(Number(event.page) || 0, 0)
  const pageSize = Math.min(Number(event.pageSize) || 10, 20)
  const where = { openid: OPENID }
  if (event.status && event.status !== 'all' && VALID_STATUS.indexOf(event.status) > -1) {
    where.status = event.status
  }
  if (event.keyword) {
    where.orderNo = db.RegExp({ regexp: String(event.keyword).slice(0, 30), options: 'i' })
  }
  const res = await db
    .collection('orders')
    .where(where)
    .orderBy('createTime', 'desc')
    .skip(page * pageSize)
    .limit(pageSize)
    .get()
  return { ok: true, orders: res.data || [], hasMore: (res.data || []).length === pageSize }
}

async function list(event, OPENID) {
  if (!(await isAdmin(OPENID))) return { ok: false, msg: '无权访问' }
  const parsed = parseRange(event)
  if (!parsed.ok) return { ok: false, msg: parsed.msg }
  const status = event.status && event.status !== 'all' ? event.status : ''
  const where = status ? { status } : {}
  if (parsed.range) where.createTime = rangeCondition(parsed.range)
  const res = await db
    .collection('orders')
    .where(where)
    .orderBy('createTime', 'desc')
    .limit(200)
    .get()
  return { ok: true, orders: res.data || [] }
}

// 区间营收统计：营收排除已取消订单，订单数与待接单数按区间统计
async function stats(event, OPENID) {
  if (!(await isAdmin(OPENID))) return { ok: false, msg: '无权访问' }
  const parsed = parseRange(event)
  if (!parsed.ok) return { ok: false, msg: parsed.msg }
  if (!parsed.range) return { ok: false, msg: '请选择开始日期和结束日期' }

  const timeWhere = rangeCondition(parsed.range)
  const validWhere = {
    status: _.nin(['cancelled']),
    createTime: timeWhere
  }

  const countRes = await db.collection('orders').where(validWhere).count()
  const pendingRes = await db
    .collection('orders')
    .where({ status: 'pending', createTime: timeWhere })
    .count()

  let revenue = 0
  const $ = db.command.aggregate
  try {
    const agg = await db
      .collection('orders')
      .aggregate()
      .match(validWhere)
      .group({ _id: null, revenue: $.sum('$totalPrice') })
      .end()
    revenue = (agg.list && agg.list[0] && agg.list[0].revenue) || 0
  } catch (err) {
    console.warn('aggregate revenue failed, fallback to paging', err)
    let page = 0
    while (page < 50) {
      const res = await db
        .collection('orders')
        .where(validWhere)
        .field({ totalPrice: true })
        .skip(page * 100)
        .limit(100)
        .get()
      ;(res.data || []).forEach(item => {
        revenue += Number(item.totalPrice) || 0
      })
      if ((res.data || []).length < 100) break
      page += 1
    }
  }

  return {
    ok: true,
    startDate: event.startDate,
    endDate: event.endDate,
    orderCount: countRes.total || 0,
    pending: pendingRes.total || 0,
    revenue: Number(revenue.toFixed(2))
  }
}

async function detail(event, OPENID) {
  if (!event.orderId) return { ok: false, msg: '缺少订单号' }
  const res = await db.collection('orders').doc(event.orderId).get()
  const order = res.data
  if (!order) return { ok: false, msg: '订单不存在' }
  const admin = await isAdmin(OPENID)
  if (order.openid !== OPENID && !admin) return { ok: false, msg: '无权查看' }
  return { ok: true, order, isAdmin: admin }
}

async function updateStatus(event, OPENID) {
  if (!(await isAdmin(OPENID))) return { ok: false, msg: '无权操作' }
  const status = event.status
  if (VALID_STATUS.indexOf(status) === -1) return { ok: false, msg: '状态不合法' }
  if (!event.orderId) return { ok: false, msg: '缺少订单号' }
  await db
    .collection('orders')
    .doc(event.orderId)
    .update({ data: { status, updateTime: Date.now() } })
  return { ok: true, status }
}

// 商家标记已收款（货到付款场景），微信支付回调亦可复用该动作
async function updatePayStatus(event, OPENID) {
  if (!(await isAdmin(OPENID))) return { ok: false, msg: '无权操作' }
  if (!event.orderId) return { ok: false, msg: '缺少订单号' }
  const payStatus = event.payStatus === 'paid' ? 'paid' : 'unpaid'
  await db
    .collection('orders')
    .doc(event.orderId)
    .update({ data: { payStatus, paidTime: payStatus === 'paid' ? Date.now() : null, updateTime: Date.now() } })
  return { ok: true, payStatus }
}

async function cancel(event, OPENID) {
  if (!event.orderId) return { ok: false, msg: '缺少订单号' }
  const res = await db.collection('orders').doc(event.orderId).get()
  const order = res.data
  if (!order) return { ok: false, msg: '订单不存在' }
  if (order.openid !== OPENID) return { ok: false, msg: '无权取消' }
  if (order.status !== 'pending') return { ok: false, msg: '商家已接单，请电话联系取消' }
  await db
    .collection('orders')
    .doc(event.orderId)
    .update({ data: { status: 'cancelled', updateTime: Date.now() } })

  await cloud
    .callFunction({
      name: 'notify',
      data: { action: 'send', fromCloud: true, orderId: event.orderId, type: 'cancel' }
    })
    .catch(err => console.warn('notify cancel order failed', err))

  return { ok: true }
}

exports.main = async event => {
  const { OPENID } = cloud.getWXContext()
  const action = (event && event.action) || ''
  try {
    switch (action) {
      case 'create':
        return await createOrder(event, OPENID)
      case 'myList':
        return await myList(event, OPENID)
      case 'list':
        return await list(event, OPENID)
      case 'stats':
        return await stats(event, OPENID)
      case 'detail':
        return await detail(event, OPENID)
      case 'updateStatus':
        return await updateStatus(event, OPENID)
      case 'updatePayStatus':
        return await updatePayStatus(event, OPENID)
      case 'cancel':
        return await cancel(event, OPENID)
      default:
        return { ok: false, msg: '未知操作' }
    }
  } catch (err) {
    console.error('order cloud function error', err)
    return { ok: false, msg: err && err.message ? err.message : '服务异常' }
  }
}
