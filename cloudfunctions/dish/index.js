const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const _ = db.command

async function isAdmin(openid) {
  const res = await db.collection('admins').where({ openid }).count()
  return res.total > 0
}

function pickDish(data) {
  return {
    name: String(data.name || '').trim(),
    price: Number(data.price) || 0,
    category: String(data.category || '招牌菜'),
    desc: String(data.desc || ''),
    tags: Array.isArray(data.tags) ? data.tags : [],
    spice: String(data.spice || ''),
    condiments: Array.isArray(data.condiments) ? data.condiments.map(String) : [],
    imageUrl: String(data.imageUrl || ''),
    sort: Number(data.sort) || 99,
    sales: Number(data.sales) || 0,
    onSale: data.onSale === undefined ? true : !!data.onSale,
    updateTime: Date.now()
  }
}

async function list(OPENID) {
  if (!(await isAdmin(OPENID))) return { ok: false, msg: '无权访问' }
  const res = await db.collection('dishes').orderBy('sort', 'asc').limit(200).get()
  return { ok: true, dishes: res.data || [] }
}

async function detail(event, OPENID) {
  if (!(await isAdmin(OPENID))) return { ok: false, msg: '无权访问' }
  if (!event.dishId) return { ok: false, msg: '缺少菜品 ID' }
  const res = await db.collection('dishes').doc(event.dishId).get()
  if (!res.data) return { ok: false, msg: '菜品不存在' }
  return { ok: true, dish: res.data }
}

async function save(event, OPENID) {
  if (!(await isAdmin(OPENID))) return { ok: false, msg: '无权操作' }
  const data = event.data || {}
  if (!data.name) return { ok: false, msg: '请填写菜品名称' }
  const payload = pickDish(data)

  if (event.dishId) {
    await db.collection('dishes').doc(event.dishId).update({ data: payload })
    return { ok: true, dishId: event.dishId }
  }
  const addRes = await db.collection('dishes').add({
    data: Object.assign({ createTime: Date.now() }, payload)
  })
  return { ok: true, dishId: addRes._id }
}

async function toggle(event, OPENID) {
  if (!(await isAdmin(OPENID))) return { ok: false, msg: '无权操作' }
  if (!event.dishId) return { ok: false, msg: '缺少菜品 ID' }
  await db
    .collection('dishes')
    .doc(event.dishId)
    .update({ data: { onSale: !!event.onSale, updateTime: Date.now() } })
  return { ok: true, onSale: !!event.onSale }
}

async function remove(event, OPENID) {
  if (!(await isAdmin(OPENID))) return { ok: false, msg: '无权操作' }
  if (!event.dishId) return { ok: false, msg: '缺少菜品 ID' }
  await db.collection('dishes').doc(event.dishId).remove()
  return { ok: true }
}

exports.main = async event => {
  const { OPENID } = cloud.getWXContext()
  const action = (event && event.action) || ''
  try {
    switch (action) {
      case 'list':
        return await list(OPENID)
      case 'detail':
        return await detail(event, OPENID)
      case 'save':
        return await save(event, OPENID)
      case 'toggle':
        return await toggle(event, OPENID)
      case 'remove':
        return await remove(event, OPENID)
      default:
        return { ok: false, msg: '未知操作' }
    }
  } catch (err) {
    console.error('dish cloud function error', err)
    return { ok: false, msg: err && err.message ? err.message : '服务异常' }
  }
}
