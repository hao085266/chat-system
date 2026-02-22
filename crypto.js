// 加密模块 - 实现AES-256端到端加密

import crypto from 'crypto'

/**
 * 加密模块
 * 提供AES-256加密/解密功能
 * 支持WebRTC端到端加密
 */
class CryptoModule {
  constructor() {
    this.algorithm = 'aes-256-cbc'
    this.keyLength = 32 // AES-256需要32字节密钥
    this.ivLength = 16  // CBC模式需要16字节IV
  }

  /**
   * 生成加密密钥
   * @returns {string} 32字节密钥的base64编码
   */
  generateKey() {
    const key = crypto.randomBytes(this.keyLength)
    return key.toString('base64')
  }

  /**
   * 生成初始化向量
   * @returns {string} 16字节IV的base64编码
   */
  generateIV() {
    const iv = crypto.randomBytes(this.ivLength)
    return iv.toString('base64')
  }

  /**
   * 加密数据
   * @param {string} data - 要加密的数据
   * @param {string} key - 加密密钥（base64）
   * @param {string} iv - 初始化向量（base64）
   * @returns {string} 加密后的数据（base64）
   */
  encrypt(data, key, iv) {
    try {
      const keyBuffer = Buffer.from(key, 'base64')
      const ivBuffer = Buffer.from(iv, 'base64')
      const cipher = crypto.createCipheriv(this.algorithm, keyBuffer, ivBuffer)
      
      let encrypted = cipher.update(data, 'utf8', 'base64')
      encrypted += cipher.final('base64')
      
      return encrypted
    } catch (error) {
      console.error('加密失败:', error)
      throw error
    }
  }

  /**
   * 解密数据
   * @param {string} encryptedData - 加密的数据（base64）
   * @param {string} key - 加密密钥（base64）
   * @param {string} iv - 初始化向量（base64）
   * @returns {string} 解密后的数据
   */
  decrypt(encryptedData, key, iv) {
    try {
      const keyBuffer = Buffer.from(key, 'base64')
      const ivBuffer = Buffer.from(iv, 'base64')
      const decipher = crypto.createDecipheriv(this.algorithm, keyBuffer, ivBuffer)
      
      let decrypted = decipher.update(encryptedData, 'base64', 'utf8')
      decrypted += decipher.final('utf8')
      
      return decrypted
    } catch (error) {
      console.error('解密失败:', error)
      throw error
    }
  }

  /**
   * 加密聊天消息
   * @param {Object} message - 消息对象
   * @param {string} key - 加密密钥
   * @returns {Object} 加密后的消息对象
   */
  encryptMessage(message, key) {
    const iv = this.generateIV()
    const encryptedContent = this.encrypt(JSON.stringify(message.content), key, iv)
    
    return {
      ...message,
      content: encryptedContent,
      iv,
      encrypted: true,
      timestamp: Date.now()
    }
  }

  /**
   * 解密聊天消息
   * @param {Object} encryptedMessage - 加密的消息对象
   * @param {string} key - 加密密钥
   * @returns {Object} 解密后的消息对象
   */
  decryptMessage(encryptedMessage, key) {
    if (!encryptedMessage.encrypted) {
      return encryptedMessage
    }

    const decryptedContent = this.decrypt(
      encryptedMessage.content, 
      key, 
      encryptedMessage.iv
    )
    
    return {
      ...encryptedMessage,
      content: JSON.parse(decryptedContent),
      encrypted: false
    }
  }

  /**
   * 生成房间加密密钥
   * @param {string} roomId - 房间ID
   * @returns {string} 加密密钥
   */
  generateRoomKey(roomId) {
    // 使用房间ID生成一致的密钥
    const hash = crypto.createHash('sha256')
    hash.update(roomId + process.env.SECRET_SALT || 'default-salt')
    return hash.digest('base64')
  }

  /**
   * 验证加密数据完整性
   * @param {string} data - 数据
   * @param {string} signature - 签名
   * @param {string} key - 密钥
   * @returns {boolean} 验证结果
   */
  verifySignature(data, signature, key) {
    const hash = crypto.createHmac('sha256', key)
    hash.update(data)
    const expectedSignature = hash.digest('base64')
    return signature === expectedSignature
  }

  /**
   * 生成数据签名
   * @param {string} data - 数据
   * @param {string} key - 密钥
   * @returns {string} 签名
   */
  generateSignature(data, key) {
    const hash = crypto.createHmac('sha256', key)
    hash.update(data)
    return hash.digest('base64')
  }
}

// 导出单例实例
export default new CryptoModule()