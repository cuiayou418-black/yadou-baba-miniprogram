// 云开发环境 ID：在微信开发者工具「云开发」控制台复制后替换
const CLOUD_ENV = '请替换为你的云开发环境 ID'

const SHOP = {
  name: '鸭头爸爸',
  slogan: '免辣不可能 · 微辣是底线',
  phones: ['13800000000', '13900000000'],
  notice: '本市区一份起送，上门配送；外地可抽真空邮寄',
  riceTip: '米饭 1 元/份，请在备注中注明份数',
  deliveryFee: 0
}

const SPICE_LEVELS = ['微辣', '中辣', '重辣', '特辣']

// 配送规则：无起送门槛、免费配送，仅支持本市区（外地提示电话/邮寄）
const DELIVERY = {
  minAmount: 0,
  fee: 0,
  cityKeyword: '本市区',
  outCityTip: '目前仅支持本市区配送；外地可抽真空邮寄，请电话联系商家'
}

// 收款方式：先上线货到付款；微信支付预留（暂无商户号，下单时不可选）
const PAYMENT = {
  methods: [
    { key: 'cod', label: '货到付款', desc: '送达后付款/私域转账', enabled: true },
    { key: 'wxpay', label: '微信支付', desc: '敬请期待', enabled: false }
  ]
}

const PAY_METHOD_TEXT = { cod: '货到付款', wxpay: '微信支付' }
const PAY_STATUS_TEXT = { unpaid: '未支付', paid: '已收款' }

const STATUS_TEXT = {
  pending: '待接单',
  accepted: '备餐中',
  delivering: '配送中',
  completed: '已完成',
  cancelled: '已取消'
}

module.exports = { CLOUD_ENV, SHOP, SPICE_LEVELS, STATUS_TEXT, DELIVERY, PAYMENT, PAY_METHOD_TEXT, PAY_STATUS_TEXT }
