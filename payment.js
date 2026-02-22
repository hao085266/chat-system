// 支付处理模块

import crypto from 'crypto'
import { v4 as uuidv4 } from 'uuid'
import db from './db.js'

const WECHAT_APPID = process.env.WECHAT_APPID
const WECHAT_MCHID = process.env.WECHAT_MCHID
const WECHAT_APIKEY = process.env.WECHAT_APIKEY
const WECHAT_NOTIFY_URL = process.env.WECHAT_NOTIFY_URL

const ALIPAY_APPID = process.env.ALIPAY_APPID
const ALIPAY_PRIVATE_KEY = process.env.ALIPAY_PRIVATE_KEY
const ALIPAY_PUBLIC_KEY = process.env.ALIPAY_PUBLIC_KEY
const ALIPAY_NOTIFY_URL = process.env.ALIPAY_NOTIFY_URL

function isConfigured(provider) {
  if (provider === 'wechat') {
    return WECHAT_APPID && WECHAT_MCHID && WECHAT_APIKEY && 
           !WECHAT_APPID.includes('你的')
  }
  if (provider === 'alipay') {
    return ALIPAY_APPID && ALIPAY_PRIVATE_KEY && ALIPAY_PUBLIC_KEY &&
           !ALIPAY_APPID.includes('你的')
  }
  return false
}

// 微信支付-生成订单
export async function generateWeChatPay(order) {
  if (!isConfigured('wechat')) {
    return generatePayment(order)
  }

  const params = {
    appid: WECHAT_APPID,
    mchid: WECHAT_MCHID,
    description: `聊天时长 ${order.duration}分钟`,
    out_trade_no: order.id,
    notify_url: WECHAT_NOTIFY_URL,
    amount: {
      total: Math.round(order.amount * 100),
      currency: 'CNY'
    },
    scene_info: {
      payer_client_ip: '0.0.0.0'
    }
  }

  try {
    const response = await fetch('https://api.mch.weixin.qq.com/v3/pay/transactions/native', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': await getWeChatAuth('POST', '/v3/pay/transactions/native', params)
      },
      body: JSON.stringify(params)
    })

    const result = await response.json()
    
    if (result.code_url) {
      return {
        qrCodeUrl: result.code_url,
        amount: order.amount,
        orderId: order.id,
        paymentMethod: 'wechat',
        message: '请使用微信扫描二维码支付'
      }
    }
    
    return generatePayment(order)
  } catch (error) {
    console.error('微信支付错误:', error)
    return generatePayment(order)
  }
}

// 支付宝支付-生成订单
export async function generateAlipayPay(order) {
  if (!isConfigured('alipay')) {
    return generatePayment(order)
  }

  const params = {
    app_id: ALIPAY_APPID,
    biz_content: {
      out_trade_no: order.id,
      total_amount: order.amount,
      subject: `聊天时长 ${order.duration}分钟`,
      body: '聊天系统充值'
    },
    notify_url: ALIPAY_NOTIFY_URL,
    sign_type: 'RSA2',
    timestamp: new Date().toISOString().slice(0, 19),
    version: '1.0'
  }

  const signStr = [
    'POST',
    'https://openapi.alipay.com/gateway.do',
    '',
    `app_id=${params.app_id}`,
    `biz_content=${JSON.stringify(params.biz_content)}`,
    `notify_url=${params.notify_url}`,
    `sign_type=${params.sign_type}`,
    `timestamp=${params.timestamp}`,
    `version=${params.version}`
  ].join('\n')

  const sign = crypto.createSign('RSA-SHA256')
  sign.update(signStr)
  params.sign = sign.sign(ALIPAY_PRIVATE_KEY, 'base64')

  try {
    const response = await fetch('https://openapi.alipay.com/gateway.do', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(params).toString()
    })

    const result = await response.json()
    const alipayResponse = result.alipay_trade_precreate_response
    
    if (alipayResponse.qr_code) {
      return {
        qrCodeUrl: alipayResponse.qr_code,
        amount: order.amount,
        orderId: order.id,
        paymentMethod: 'alipay',
        message: '请使用支付宝扫描二维码支付'
      }
    }
    
    return generatePayment(order)
  } catch (error) {
    console.error('支付宝支付错误:', error)
    return generatePayment(order)
  }
}

// 微信签名
async function getWeChatAuth(method, url, params) {
  const timestamp = Math.floor(Date.now() / 1000)
  const nonce = uuidv4().replace(/-/g, '')
  
  const message = `${method}\n${url}\n\n${timestamp}\n${nonce}\n${JSON.stringify(params)}`
  
  const signature = crypto
    .createSign('RSA-SHA256')
    .update(message)
    .sign(WECHAT_APIKEY, 'base64')

  return `WECHATPAY2-SHA256-RSA2048 mchid="${WECHAT_MCHID}",nonce_str="${nonce}",signature="${signature}",timestamp="${timestamp}",appid="${WECHAT_APPID}"`
}

// 生成支付二维码（兼容模式）
export function generatePayment(order) {
  const isProd = process.env.NODE_ENV === 'production'
  
  return {
    qrCodeUrl: isProd ? `https://${process.env.DOMAIN}/payment/qr/${order.id}` : `http://localhost:3000/payment/qr/${order.id}`,
    amount: order.amount,
    orderId: order.id,
    paymentInfo: '请使用微信或支付宝扫描二维码支付',
    testMode: !isConfigured('wechat') && !isConfigured('alipay'),
    message: '当前为测试模式，请管理员在后台手动确认支付'
  }
}

// 根据支付方式生成支付
export async function generatePaymentByMethod(order, method) {
  switch (method) {
    case 'wechat':
      return await generateWeChatPay(order)
    case 'alipay':
      return await generateAlipayPay(order)
    default:
      return generatePayment(order)
  }
}

// 检查支付状态
export async function checkPaymentStatus(orderId) {
  try {
    const order = db.data.orders.find(o => o.id === orderId)
    if (!order) {
      return { status: 'not_found', message: '订单不存在' }
    }
    
    if (order.status === 'paid') {
      return { status: 'completed', message: '支付成功', order }
    }
    
    if (order.paymentMethod === 'wechat' && isConfigured('wechat')) {
      return await checkWeChatStatus(order)
    }
    
    if (order.paymentMethod === 'alipay' && isConfigured('alipay')) {
      return await checkAlipayStatus(order)
    }
    
    return { status: order.status, message: '请等待管理员确认' }
  } catch (error) {
    console.error('检查支付状态错误:', error)
    return { status: 'error', message: error.message }
  }
}

async function checkWeChatStatus(order) {
  try {
    const response = await fetch(`https://api.mch.weixin.qq.com/v3/pay/transactions/out-trade-no/${order.id}`, {
      headers: {
        'Authorization': await getWeChatAuth('GET', `/v3/pay/transactions/out-trade-no/${order.id}`, {})
      }
    })
    
    const result = await response.json()
    
    if (result.trade_state === 'SUCCESS') {
      return { status: 'completed', message: '支付成功' }
    }
    
    return { status: result.trade_state, message: result.trade_state_desc }
  } catch (error) {
    return { status: 'error', message: error.message }
  }
}

async function checkAlipayStatus(order) {
  try {
    const params = {
      app_id: ALIPAY_APPID,
      biz_content: { out_trade_no: order.id },
      sign_type: 'RSA2',
      timestamp: new Date().toISOString().slice(0, 19),
      version: '1.0'
    }

    const signStr = `POST\nhttps://openapi.alipay.com/gateway.do\n\napp_id=${params.app_id}\nbiz_content=${JSON.stringify(params.biz_content)}\nsign_type=${params.sign_type}\ntimestamp=${params.timestamp}\nversion=${params.version}`

    const sign = crypto.createSign('RSA-SHA256')
    sign.update(signStr)
    params.sign = sign.sign(ALIPAY_PRIVATE_KEY, 'base64')

    const response = await fetch('https://openapi.alipay.com/gateway.do', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(params).toString()
    })

    const result = await response.json()
    const alipayResponse = result.alipay_trade_query_response
    
    if (alipayResponse.trade_status === 'TRADE_SUCCESS') {
      return { status: 'completed', message: '支付成功' }
    }
    
    return { status: alipayResponse.trade_status, message: alipayResponse.sub_msg }
  } catch (error) {
    return { status: 'error', message: error.message }
  }
}

// 验证微信支付回调
export async function verifyWeChatPayment(order, tradeNo, notifyData) {
  if (notifyData) {
    const { resource } = notifyData
    const ciphertext = resource.ciphertext
    
    const algorithm = 'AEAD_AES_256_GCM'
    const key = crypto.scryptSync(WECHAT_APIKEY, 'salt', 32)
    const iv = Buffer.from(resource.nonce, 'utf8')
    const authTag = Buffer.from(resource.associated_data, 'utf8')
    
    try {
      const decipher = crypto.createDecipheriv(algorithm, key, iv)
      decipher.setAuthTag(authTag)
      const decrypted = decipher.update(ciphertext, 'base64', 'utf8') + decipher.final('utf8')
      const result = JSON.parse(decrypted)
      
      if (result.trade_state === 'SUCCESS') {
        return true
      }
    } catch (error) {
      console.error('微信验签失败:', error)
    }
    return false
  }
  
  return order && order.status === 'pending'
}

// 验证支付宝回调
export async function verifyAlipayPayment(order, tradeNo, notifyData) {
  if (notifyData) {
    const verify = crypto.createVerify('RSA-SHA256')
    verify.update(JSON.stringify(notifyData))
    
    if (verify.verify(ALIPAY_PUBLIC_KEY, notifyData.sign, 'base64')) {
      if (notifyData.trade_status === 'TRADE_SUCCESS' || notifyData.trade_status === 'TRADE_FINISHED') {
        return true
      }
    }
    return false
  }
  
  return order && order.status === 'pending'
}

export default {
  generatePayment,
  generatePaymentByMethod,
  checkPaymentStatus,
  verifyWeChatPayment,
  verifyAlipayPayment
}