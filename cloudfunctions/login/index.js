const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()

exports.main = async () => {
  const { OPENID, APPID, UNIONID } = cloud.getWXContext()
  let isAdmin = false
  console.log('LOGIN OPENID =', OPENID, 'APPID =', APPID)

  try {
    const res = await db.collection('admins').where({ openid: OPENID }).count()
    isAdmin = res.total > 0
  } catch (err) {
    console.warn('admins collection not ready', err)
  }

  return { ok: true, openid: OPENID, appid: APPID, unionid: UNIONID || '', isAdmin }
}
