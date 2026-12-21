const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const _ = db.command
const BJ_OFFSET = 8 * 60 * 60 * 1000

function pad(n) {
  return n < 10 ? '0' + n : String(n)
}

function bj(ms) {
  return new Date(ms + BJ_OFFSET)
}

function bjDate(ms) {
  const d = bj(ms)
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}

function bjTimeText(ms) {
  const d = bj(ms)
  return `${bjDate(ms)} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`
}

async function isAdmin(openid) {
  const res = await db.collection('admins').where({ openid }).count()
  return res.total > 0
}

// 配置、订阅次数、发送日志统一放在 notify 集合，用 type 区分
async function getConfig() {
  const res = await db.collection('notify').where({ type: 'config' }).limit(1).get()
  return (res.data || [])[0] || null
}

function configured(cfg) {
  return !!(
    cfg &&
    cfg.enabled !== false &&
    cfg.templateId &&
    !/替换|placeholder|your-/i.test(cfg.templateId)
  )
}

// 模板字段值按微信订阅消息的类型规则处理（thing 限 20 字符等）
function formatValue(field, value) {
  const str = value === undefined || value === null ? '' : String(value)
  if (/^thing/i.test(field)) return { value: (str || '无').slice(0, 20) }
  if (/^character_string/i.test(field)) return { value: (str || '无').slice(0, 32) }
  if (/^amount/i.test(field)) return { value: (Number(str) || 0).toFixed(2) }
  if (/^number/i.test(field)) return { value: String(Number(str) || 0) }
  if (/^time/i.test(field)) return { value: str || bjTimeText(Date.now()) }
  if (/^phone_number/i.test(field)) return { value: str }
  return { value: (str || '无').slice(0, 20) }
}

function buildData(fieldMap, slots) {
  const data = {}
  Object.keys(fieldMap || {}).forEach(field => {
    data[field] = formatValue(field, slots[fieldMap[field]])
  })
  return data
}

function buildSlots(order, type) {
  const itemsText = (order.items || [])
    .map(item => {
      const parts = [`${item.name}×${item.count}`]
      if (item.spice) parts.push(item.spice)
      if (item.condiments && item.condiments.length) parts.push(item.condiments.join('/'))
      return parts.join('')
    })
    .join('、')
  const total = (Number(order.totalPrice) || 0).toFixed(2)
  return {
    orderNo: order.orderNo || '',
    timeText: bjTimeText(order.createTime || Date.now()),
    itemsText: itemsText || '无菜品',
    // 一个 thing 字段里同时带菜品与金额，用于模板字段数不够时
    itemsWithAmountText: `${itemsText || '无菜品'} ¥${total}`,
    amount: total,
    contactText: `${order.name || ''} ${order.phone || ''}`.trim() || '未提供',
    phoneText: order.phone || '',
    nameText: order.name || '',
    addressText: order.address || '未提供',
    remarkText: order.remark || '无',
    statusText: type === 'cancel' ? '用户已取消订单' : '新订单待接单'
  }
}

// 订阅消息为「授权一次、下发一条」：按管理员的剩余次数发送，成功后扣减
async function sendToAdmins(cfg, slots) {
  const adminsRes = await db.collection('admins').limit(20).get()
  const admins = (adminsRes.data || []).map(item => item.openid).filter(Boolean)
  const fieldMap = cfg.fieldMap
  const data = buildData(fieldMap, slots)
  let sent = 0
  let failed = 0

  for (const openid of admins) {
    const subRes = await db
      .collection('notify')
      .where({ type: 'subscription', openid })
      .limit(1)
      .get()
    const sub = subRes.data && subRes.data[0]
    if (!sub || !(sub.count > 0)) {
      failed += 1
      continue
    }
    try {
      await cloud.openapi.subscribeMessage.send({
        touser: openid,
        templateId: cfg.templateId,
        page: cfg.page || 'pages/merchant/orders/orders',
        miniprogramState: cfg.miniprogramState || 'trial',
        lang: 'zh_CN',
        data
      })
      await db
        .collection('notify')
        .doc(sub._id)
        .update({ data: { count: _.inc(-1), updatedAt: Date.now() } })
      sent += 1
    } catch (err) {
      failed += 1
      console.warn('subscribeMessage.send failed', err)
      if (err && err.errCode === 43101) {
        await db.collection('notify').doc(sub._id).update({ data: { count: 0, updatedAt: Date.now() } })
      }
    }
  }
  return { sent, failed }
}

// 由 order 云函数在下单/取消后调用；发送失败不影响订单主流程
async function sendOrderNotify(event) {
  const cfg = await getConfig()
  if (!configured(cfg)) return { ok: true, skipped: true, msg: '未配置订阅消息模板' }
  if (!event.orderId) return { ok: false, msg: '缺少订单号' }
  const res = await db.collection('orders').doc(event.orderId).get()
  const order = res.data
  if (!order) return { ok: false, msg: '订单不存在' }
  const kind = event.type === 'cancel' ? 'cancel' : 'new'
  const result = await sendToAdmins(cfg, buildSlots(order, kind))
  await db.collection('notify').add({
    data: {
      type: 'log',
      kind,
      orderId: event.orderId,
      sent: result.sent,
      failed: result.failed,
      createdAt: Date.now()
    }
  })
  return Object.assign({ ok: true }, result)
}

async function status(OPENID) {
  const admin = await isAdmin(OPENID)
  const cfg = await getConfig()
  // 待接单数与订阅余量仅对管理员返回
  const pendingRes = admin
    ? await db.collection('orders').where({ status: 'pending' }).count()
    : { total: 0 }
  let remaining = 0
  if (admin) {
    const subRes = await db
      .collection('notify')
      .where({ type: 'subscription', openid: OPENID })
      .limit(1)
      .get()
    remaining = subRes.data && subRes.data[0] ? subRes.data[0].count : 0
  }
  return {
    ok: true,
    isAdmin: admin,
    configured: configured(cfg),
    templateId: configured(cfg) ? cfg.templateId : '',
    remaining: remaining || 0,
    pending: pendingRes.total || 0
  }
}

async function pendingCount(OPENID) {
  if (!(await isAdmin(OPENID))) return { ok: false, msg: '无权访问' }
  const res = await db.collection('orders').where({ status: 'pending' }).count()
  return { ok: true, pending: res.total || 0 }
}

async function subscribe(OPENID) {
  if (!(await isAdmin(OPENID))) return { ok: false, msg: '无权操作' }
  const res = await db
    .collection('notify')
    .where({ type: 'subscription', openid: OPENID })
    .limit(1)
    .get()
  let count = 1
  if (res.data && res.data[0]) {
    count = (res.data[0].count || 0) + 1
    await db
      .collection('notify')
      .doc(res.data[0]._id)
      .update({ data: { count, updatedAt: Date.now() } })
  } else {
    await db.collection('notify').add({
      data: { type: 'subscription', openid: OPENID, count: 1, updatedAt: Date.now() }
    })
  }
  return { ok: true, count }
}

exports.main = async event => {
  const ctx = cloud.getWXContext()
  const action = (event && event.action) || ''
  try {
    switch (action) {
      case 'status':
        return await status(ctx.OPENID)
      case 'pendingCount':
        return await pendingCount(ctx.OPENID)
      case 'subscribe':
        return await subscribe(ctx.OPENID)
      case 'send': {
        // 仅允许来自云函数的内部调用，防止客户端消耗订阅次数
        const internal =
          event.fromCloud === true &&
          ['wx_client', 'wx_devtool'].indexOf(ctx.SOURCE) === -1
        if (!internal) return { ok: false, msg: '无权操作' }
        return await sendOrderNotify(event)
      }
      default:
        return { ok: false, msg: '未知操作' }
    }
  } catch (err) {
    console.error('notify cloud function error', err)
    return { ok: false, msg: err && err.message ? err.message : '服务异常' }
  }
}
