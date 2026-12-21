// 微信支付（预留）
// 当前项目暂无企业主体商户号，默认走货到付款（cod）。
// 接入微信支付步骤：
// 1. 注册企业主体小程序并开通微信支付商户号，绑定到当前云开发环境；
// 2. 在云开发控制台「扩展能力 → 微信支付」完成配置；
// 3. 本函数实现 action=unifiedOrder：调用云调用统一下单
//    const res = await cloud.cloudPay.unifiedOrder({
//      body: '鸭头爸爸订单', outTradeNo: orderNo,
//      spbillCreateIp: '127.0.0.1', subMchId: '你的特约商户号',
//      totalFee: Math.round(totalPrice * 100), envId: '你的云环境ID',
//      functionName: 'payCallback' // 支付回调云函数，需另行创建
//    })
//    返回 res.payment 供前端 wx.requestPayment 使用；
// 4. 支付回调函数中把 orders.payStatus 置为 paid；
// 5. 前端 pages/cart 将 wxpay 方法 enabled 置 true 后调起支付。
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

exports.main = async () => {
  return { ok: false, msg: '微信支付暂未开通，请选择货到付款' }
}
