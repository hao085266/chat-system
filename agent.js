// 代理人系统核心模块

import db from './db.js'
import cryptoModule from './crypto.js'
import bcrypt from 'bcryptjs'

/**
 * 代理人系统
 * 实现代理人注册、审核、推广、佣金计算等功能
 */
class AgentSystem {
  constructor() {
    this.commissionRates = {
      level1: 0.15, // 一级代理 15%
      level2: 0.10, // 二级代理 10%
      level3: 0.05  // 三级代理 5%
    }
    this.minWithdrawalAmount = 100 // 最低提现金额
    this.autoAgentThreshold = 200 // 自动升级代理的消费阈值
    this.agentDiscounts = {
      level1: 0.10, // 一级代理 10% 折扣
      level2: 0.15, // 二级代理 15% 折扣
      level3: 0.20  // 三级代理 20% 折扣
    }
    this.salesTargets = {
      level1: { minSales: 0, maxSales: 999 },
      level2: { minSales: 1000, maxSales: 4999 },
      level3: { minSales: 5000, maxSales: Infinity }
    }
  }

  /**
   * 注册代理人
   * @param {Object} agentData - 代理人数据
   * @returns {Object} 注册结果
   */
  async registerAgent(agentData) {
    const {
      username,
      password,
      contact,
      referredBy = null
    } = agentData

    // 检查用户名是否已存在
    const existingAgent = db.data.agents?.find(a => a.username === username)
    if (existingAgent) {
      return { success: false, message: '用户名已存在' }
    }

    // 检查推荐人是否存在
    let referrer = null
    if (referredBy) {
      referrer = db.data.agents?.find(a => a.id === referredBy || a.referralCode === referredBy)
      if (!referrer) {
        return { success: false, message: '推荐人不存在' }
      }
    }

    // 创建新代理人
    const newAgent = {
      id: this.generateAgentId(),
      username,
      password: bcrypt.hashSync(password, 10),
      contact,
      referredBy: referrer?.id || null,
      referralCode: this.generateReferralCode(username),
      level: 'level1', // 默认一级代理
      commissionRate: this.commissionRates.level1,
      availableBalance: 0,
      totalCommission: 0,
      status: 'pending', // 待审核
      createdAt: new Date().toISOString(),
      lastLogin: null
    }

    // 初始化agents数组（如果不存在）
    if (!db.data.agents) {
      db.data.agents = []
    }

    db.data.agents.push(newAgent)
    await db.write()

    return {
      success: true,
      message: '代理人注册成功，等待审核',
      agent: {
        id: newAgent.id,
        username: newAgent.username,
        referralCode: newAgent.referralCode,
        status: newAgent.status
      }
    }
  }

  /**
   * 代理人登录
   * @param {string} username - 用户名
   * @param {string} password - 密码
   * @returns {Object} 登录结果
   */
  async loginAgent(username, password) {
    const agent = db.data.agents?.find(a => a.username === username)
    if (!agent) {
      return { success: false, message: '用户名或密码错误' }
    }

    if (agent.status !== 'active') {
      return { success: false, message: '账号未激活或已禁用' }
    }

    // 使用bcrypt验证密码
    const passwordMatch = await bcrypt.compare(password, agent.password)
    if (!passwordMatch) {
      return { success: false, message: '用户名或密码错误' }
    }

    // 更新最后登录时间
    agent.lastLogin = new Date().toISOString()
    await db.write()

    return {
      success: true,
      agent: {
        id: agent.id,
        username: agent.username,
        level: agent.level,
        availableBalance: agent.availableBalance,
        referralCode: agent.referralCode
      }
    }
  }

  /**
   * 审核代理人
   * @param {string} agentId - 代理人ID
   * @param {string} status - 状态 (active/rejected)
   * @returns {Object} 审核结果
   */
  async reviewAgent(agentId, status) {
    const agent = db.data.agents?.find(a => a.id === agentId)
    if (!agent) {
      return { success: false, message: '代理人不存在' }
    }

    agent.status = status
    agent.reviewedAt = new Date().toISOString()
    
    await db.write()

    return {
      success: true,
      message: status === 'active' ? '代理人审核通过' : '代理人审核拒绝'
    }
  }

  /**
   * 计算佣金
   * @param {Object} order - 订单对象
   * @param {string} agentId - 代理人ID
   * @returns {number} 佣金金额
   */
  calculateCommission(order, agentId) {
    const agent = db.data.agents?.find(a => a.id === agentId)
    if (!agent) {
      return 0
    }

    const commissionRate = this.commissionRates[agent.level] || 0
    const commission = order.amount * commissionRate

    return Math.round(commission * 100) / 100
  }

  /**
   * 发放佣金
   * @param {Object} order - 订单对象
   * @param {string} agentId - 代理人ID
   * @returns {Object} 发放结果
   */
  async issueCommission(order, agentId) {
    const commission = this.calculateCommission(order, agentId)
    if (commission === 0) {
      return { success: false, message: '佣金计算失败' }
    }

    const agent = db.data.agents?.find(a => a.id === agentId)
    if (!agent) {
      return { success: false, message: '代理人不存在' }
    }

    // 更新代理人余额
    agent.availableBalance += commission
    agent.totalCommission += commission

    // 记录佣金发放
    if (!db.data.commissions) {
      db.data.commissions = []
    }

    db.data.commissions.push({
      id: this.generateCommissionId(),
      agentId,
      orderId: order.id,
      amount: commission,
      rate: this.commissionRates[agent.level],
      status: 'completed',
      createdAt: new Date().toISOString()
    })

    await db.write()

    return {
      success: true,
      commission
    }
  }

  /**
   * 申请提现
   * @param {string} agentId - 代理人ID
   * @param {number} amount - 提现金额
   * @param {string} method - 提现方式
   * @param {Object} accountInfo - 账户信息
   * @returns {Object} 提现申请结果
   */
  async applyWithdrawal(agentId, amount, method, accountInfo) {
    const agent = db.data.agents?.find(a => a.id === agentId)
    if (!agent) {
      return { success: false, message: '代理人不存在' }
    }

    if (amount < this.minWithdrawalAmount) {
      return { success: false, message: `最低提现金额为 ${this.minWithdrawalAmount} 元` }
    }

    if (agent.availableBalance < amount) {
      return { success: false, message: '余额不足' }
    }

    // 创建提现申请
    if (!db.data.withdrawals) {
      db.data.withdrawals = []
    }

    const withdrawal = {
      id: this.generateWithdrawalId(),
      agentId,
      amount,
      method,
      accountInfo,
      status: 'pending',
      createdAt: new Date().toISOString(),
      processedAt: null
    }

    db.data.withdrawals.push(withdrawal)
    
    // 冻结余额
    agent.availableBalance -= amount

    await db.write()

    return {
      success: true,
      message: '提现申请已提交，等待审核',
      withdrawalId: withdrawal.id
    }
  }

  /**
   * 审核提现申请
   * @param {string} withdrawalId - 提现申请ID
   * @param {string} status - 状态 (approved/rejected)
   * @returns {Object} 审核结果
   */
  async reviewWithdrawal(withdrawalId, status) {
    const withdrawal = db.data.withdrawals?.find(w => w.id === withdrawalId)
    if (!withdrawal) {
      return { success: false, message: '提现申请不存在' }
    }

    if (withdrawal.status !== 'pending') {
      return { success: false, message: '提现申请已处理' }
    }

    withdrawal.status = status
    withdrawal.processedAt = new Date().toISOString()

    const agent = db.data.agents?.find(a => a.id === withdrawal.agentId)
    if (!agent) {
      return { success: false, message: '代理人不存在' }
    }

    // 如果拒绝提现，恢复余额
    if (status === 'rejected') {
      agent.availableBalance += withdrawal.amount
    }

    await db.write()

    return {
      success: true,
      message: status === 'approved' ? '提现申请已批准' : '提现申请已拒绝'
    }
  }

  /**
   * 获取代理人信息
   * @param {string} agentId - 代理人ID
   * @returns {Object} 代理人信息
   */
  getAgentInfo(agentId) {
    return db.data.agents?.find(a => a.id === agentId)
  }

  /**
   * 获取代理人统计信息
   * @param {string} agentId - 代理人ID
   * @returns {Object} 统计信息
   */
  getAgentStats(agentId) {
    const agent = this.getAgentInfo(agentId)
    if (!agent) {
      return null
    }

    // 计算销售统计
    const sales = db.data.orders?.filter(o => o.agentId === agentId && o.status === 'completed') || []
    const totalSales = sales.reduce((sum, order) => sum + order.amount, 0)

    // 计算佣金统计
    const commissions = db.data.commissions?.filter(c => c.agentId === agentId) || []
    const totalCommissions = commissions.reduce((sum, commission) => sum + commission.amount, 0)

    // 计算提现统计
    const withdrawals = db.data.withdrawals?.filter(w => w.agentId === agentId) || []
    const totalWithdrawals = withdrawals
      .filter(w => w.status === 'approved')
      .reduce((sum, withdrawal) => sum + withdrawal.amount, 0)

    return {
      totalSales,
      totalOrders: sales.length,
      totalCommissions,
      totalWithdrawals,
      pendingWithdrawals: withdrawals.filter(w => w.status === 'pending').length
    }
  }

  /**
   * 生成代理人ID
   * @returns {string} 代理人ID
   */
  generateAgentId() {
    return 'AGT' + Date.now() + Math.floor(Math.random() * 1000)
  }

  /**
   * 生成推荐码
   * @param {string} username - 用户名
   * @returns {string} 推荐码
   */
  generateReferralCode(username) {
    const prefix = username.substring(0, 3).toUpperCase()
    const random = Math.floor(Math.random() * 10000)
    return prefix + random.toString().padStart(4, '0')
  }

  /**
   * 生成佣金ID
   * @returns {string} 佣金ID
   */
  generateCommissionId() {
    return 'COM' + Date.now() + Math.floor(Math.random() * 1000)
  }

  /**
   * 生成提现ID
   * @returns {string} 提现ID
   */
  generateWithdrawalId() {
    return 'WDR' + Date.now() + Math.floor(Math.random() * 1000)
  }

  /**
   * 验证推荐码
   * @param {string} referralCode - 推荐码
   * @returns {Object} 验证结果
   */
  validateReferralCode(referralCode) {
    const agent = db.data.agents?.find(a => a.referralCode === referralCode && a.status === 'active')
    if (!agent) {
      return { valid: false, message: '推荐码无效' }
    }

    return { valid: true, agentId: agent.id, agentName: agent.username }
  }

  /**
   * 检查用户是否达到自动升级代理的阈值
   * @param {string} userId - 用户ID
   * @returns {Object} 检查结果
   */
  async checkAutoAgentUpgrade(userId) {
    // 检查用户是否已经是代理
    const existingAgent = db.data.agents?.find(a => a.userId === userId)
    if (existingAgent) {
      return { upgraded: false, message: '用户已经是代理' }
    }

    // 计算用户的总消费金额
    const userOrders = db.data.orders?.filter(
      o => o.userId === userId && o.status === 'completed'
    ) || []

    const totalSpent = userOrders.reduce((sum, order) => sum + order.amount, 0)

    // 检查是否达到阈值
    if (totalSpent >= this.autoAgentThreshold) {
      // 获取用户信息
      const user = db.data.users?.find(u => u.id === userId)
      if (!user) {
        return { upgraded: false, message: '用户不存在' }
      }

      // 自动创建代理账号
      const newAgent = {
        id: this.generateAgentId(),
        userId: user.id,
        username: user.username,
        password: user.password, // 使用用户的现有密码
        contact: user.email || user.phone || 'auto_upgraded',
        referredBy: null,
        referralCode: this.generateReferralCode(user.username),
        level: 'level1', // 默认一级代理
        commissionRate: this.commissionRates.level1,
        availableBalance: 0,
        totalCommission: 0,
        status: 'active', // 自动审核通过
        createdAt: new Date().toISOString(),
        lastLogin: null,
        autoUpgraded: true,
        upgradeAmount: totalSpent
      }

      // 初始化agents数组（如果不存在）
      if (!db.data.agents) {
        db.data.agents = []
      }

      db.data.agents.push(newAgent)
      await db.write()

      return {
        upgraded: true,
        message: '用户消费达到阈值，已自动升级为代理',
        agent: newAgent
      }
    }

    return {
      upgraded: false,
      message: '消费金额未达到代理升级阈值',
      totalSpent,
      required: this.autoAgentThreshold
    }
  }

  /**
   * 获取代理折扣
   * @param {string} agentId - 代理人ID
   * @returns {number} 折扣率
   */
  getAgentDiscount(agentId) {
    const agent = db.data.agents?.find(a => a.id === agentId)
    if (!agent || agent.status !== 'active') {
      return 0
    }

    return this.agentDiscounts[agent.level] || 0
  }

  /**
   * 计算代理价格
   * @param {number} originalPrice - 原始价格
   * @param {string} agentId - 代理人ID
   * @returns {number} 代理价格
   */
  calculateAgentPrice(originalPrice, agentId) {
    const discount = this.getAgentDiscount(agentId)
    return Math.round((originalPrice * (1 - discount)) * 100) / 100
  }

  /**
   * 更新代理等级
   * @param {string} agentId - 代理人ID
   * @returns {Object} 更新结果
   */
  async updateAgentLevel(agentId) {
    const agent = db.data.agents?.find(a => a.id === agentId)
    if (!agent) {
      return { success: false, message: '代理人不存在' }
    }

    // 计算代理的总销售额
    const sales = db.data.orders?.filter(
      o => o.agentId === agentId && o.status === 'completed'
    ) || []
    const totalSales = sales.reduce((sum, order) => sum + order.amount, 0)

    // 根据销售额更新等级
    let newLevel = 'level1'
    if (totalSales >= this.salesTargets.level3.minSales) {
      newLevel = 'level3'
    } else if (totalSales >= this.salesTargets.level2.minSales) {
      newLevel = 'level2'
    }

    if (newLevel !== agent.level) {
      agent.level = newLevel
      agent.commissionRate = this.commissionRates[newLevel]
      agent.updatedAt = new Date().toISOString()
      await db.write()

      return {
        success: true,
        message: `代理人等级已更新为 ${newLevel}`,
        newLevel,
        totalSales
      }
    }

    return {
      success: true,
      message: '代理人等级无需更新',
      currentLevel: agent.level,
      totalSales
    }
  }

  /**
   * 获取代理销售排行榜
   * @param {number} limit - 限制数量
   * @returns {Array} 排行榜
   */
  getSalesLeaderboard(limit = 10) {
    const agents = db.data.agents?.filter(a => a.status === 'active') || []

    const leaderboard = agents.map(agent => {
      const sales = db.data.orders?.filter(
        o => o.agentId === agent.id && o.status === 'completed'
      ) || []
      const totalSales = sales.reduce((sum, order) => sum + order.amount, 0)
      const totalOrders = sales.length

      return {
        agentId: agent.id,
        username: agent.username,
        level: agent.level,
        totalSales,
        totalOrders,
        availableBalance: agent.availableBalance
      }
    })

    // 按销售额排序
    leaderboard.sort((a, b) => b.totalSales - a.totalSales)

    return leaderboard.slice(0, limit)
  }

  /**
   * 获取所有代理人
   * @param {Object} filters - 过滤条件
   * @returns {Array} 代理人列表
   */
  getAgents(filters = {}) {
    let agents = db.data.agents || []

    if (filters.status) {
      agents = agents.filter(a => a.status === filters.status)
    }

    if (filters.level) {
      agents = agents.filter(a => a.level === filters.level)
    }

    return agents
  }

  /**
   * 获取提现申请
   * @param {Object} filters - 过滤条件
   * @returns {Array} 提现申请列表
   */
  getWithdrawals(filters = {}) {
    let withdrawals = db.data.withdrawals || []

    if (filters.agentId) {
      withdrawals = withdrawals.filter(w => w.agentId === filters.agentId)
    }

    if (filters.status) {
      withdrawals = withdrawals.filter(w => w.status === filters.status)
    }

    return withdrawals
  }
}

// 导出单例实例
export default new AgentSystem()