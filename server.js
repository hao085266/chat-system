import express from 'express'
import jwt from 'jsonwebtoken'
import bcrypt from 'bcryptjs'
import db from './db.js'
import { Server } from 'socket.io'
import http from 'http'
import { generatePayment, checkPaymentStatus, verifyWeChatPayment, verifyAlipayPayment } from './payment.js'
import cryptoModule from './crypto.js'
import agentSystem from './agent.js'
import helmet from 'helmet'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import compression from 'compression'
import rateLimit from 'express-rate-limit'
import { body, param, query, validationResult } from 'express-validator'
import { v4 as uuidv4 } from 'uuid'
import path from 'path'
import fs from 'fs/promises'

const app = express()
const server = http.createServer(app)
const io = new Server(server, {
  cors: {
    origin: process.env.NODE_ENV === 'production' 
      ? process.env.DOMAIN 
      : ['http://localhost:3000', 'http://127.0.0.1:3000'],
    methods: ['GET', 'POST'],
    credentials: true
  }
})

const PORT = process.env.PORT || 3000

function log(message, type = 'info') {
  const timestamp = new Date().toISOString()
  const prefix = { info: '[INFO]', warn: '[WARN]', error: '[ERROR]', debug: '[DEBUG]' }[type] || '[INFO]'
  console.log(`${timestamp} ${prefix} ${message}`)
}

(async () => {
  try {
    await fs.mkdir('logs', { recursive: true })
  } catch {}
})()

app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false
}))
app.use(cors({
  origin: process.env.NODE_ENV === 'production' 
    ? process.env.DOMAIN 
    : ['http://localhost:3000', 'http://127.0.0.1:3000'],
  credentials: true
}))
app.use(compression())
app.use(express.json({ limit: '10mb' }))
app.use(express.urlencoded({ extended: true, limit: '10mb' }))
app.use(cookieParser())
app.use(express.static('.'))

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: { success: false, message: '请求过于频繁，请稍后再试' },
  standardHeaders: true,
  legacyHeaders: false
})

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { success: false, message: '登录尝试次数过多，请15分钟后再试' }
})

const registerLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { success: false, message: '注册尝试次数过多，请15分钟后再试' }
})

const validate = (req, res, next) => {
  const errors = validationResult(req)
  if (!errors.isEmpty()) {
    return res.status(400).json({ success: false, message: '输入验证失败', errors: errors.array() })
  }
  next()
}

function generateId() {
  return uuidv4()
}

function authenticateToken(req, res, next) {
  const token = req.cookies.token || req.headers['authorization']?.split(' ')[1]
  if (!token) {
    return res.status(401).json({ success: false, message: '未提供认证令牌' })
  }
  const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production'
  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      log(`JWT验证失败: ${err.message}`, 'warn')
      return res.status(403).json({ success: false, message: '无效的认证令牌' })
    }
    req.user = user
    next()
  })
}

function authenticateAdmin(req, res, next) {
  const token = req.cookies.token || req.headers['authorization']?.split(' ')[1]
  if (!token) {
    return res.status(401).json({ success: false, message: '未提供认证令牌' })
  }
  const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production'
  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      log(`JWT验证失败: ${err.message}`, 'warn')
      return res.status(403).json({ success: false, message: '无效的认证令牌' })
    }
    if (user.role !== 'admin' && user.username !== 'admin') {
      return res.status(403).json({ success: false, message: '权限不足' })
    }
    req.user = user
    next()
  })
}

app.post('/api/login', authLimiter, [
  body('username').trim().notEmpty().withMessage('用户名不能为空'),
  body('password').trim().notEmpty().withMessage('密码不能为空')
], validate, async (req, res) => {
  try {
    const { username, password } = req.body
    
    const user = db.data.users.find(u => u.username === username)
    
    if (!user) {
      return res.json({ success: false, message: '用户名或密码错误' })
    }
    
    const passwordMatch = await bcrypt.compare(password, user.password)
    
    if (!passwordMatch) {
      return res.json({ success: false, message: '用户名或密码错误' })
    }
    
    const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production'
    const token = jwt.sign({ id: user.id, username: user.username, role: user.role }, JWT_SECRET, { expiresIn: '24h' })
    
    res.cookie('token', token, { 
      httpOnly: true, 
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 24 * 60 * 60 * 1000
    })
    
    res.json({ 
      success: true, 
      token, 
      user: { id: user.id, username: user.username, role: user.role } 
    })
  } catch (error) {
    log(`登录失败: ${error.message}`, 'error')
    res.status(500).json({ success: false, message: '服务器错误，请稍后重试' })
  }
})

app.post('/api/register', registerLimiter, [
  body('username').trim().isLength({ min: 3, max: 20 }).withMessage('用户名长度为3-20个字符'),
  body('password').trim().isLength({ min: 6 }).withMessage('密码至少6个字符')
], validate, async (req, res) => {
  try {
    const { username, password } = req.body
    
    const existingUser = db.data.users.find(u => u.username === username)
    if (existingUser) {
      return res.json({ success: false, message: '用户名已存在' })
    }
    
    const hashedPassword = await bcrypt.hash(password, 10)
    const userId = generateId()
    
    const newUser = {
      id: userId,
      username,
      password: hashedPassword,
      role: 'user',
      createdAt: new Date().toISOString()
    }
    
    db.data.users.push(newUser)
    await db.write()
    
    const freeLink = {
      id: generateId(),
      userId: userId,
      duration: 15,
      createdAt: new Date().toISOString(),
      status: 'active',
      type: 'free_trial',
      maxUses: 1,
      usageCount: 0
    }
    
    db.data.links.push(freeLink)
    await db.write()
    
    // 生成JWT token
    const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production'
    const token = jwt.sign({ id: userId, username, role: 'user' }, JWT_SECRET, { expiresIn: '24h' })
    
    res.json({ success: true, message: '注册成功，已赠送15分钟免费体验', token })
  } catch (error) {
    log(`注册失败: ${error.message}`, 'error')
    res.status(500).json({ success: false, message: '服务器错误，请稍后重试' })
  }
})

app.get('/api/orders', authenticateToken, async (req, res) => {
  try {
    const orders = db.data.orders.filter(order => order.userId === req.user.id)
    res.json({ success: true, orders })
  } catch (error) {
    log(`获取订单失败: ${error.message}`, 'error')
    res.status(500).json({ success: false, message: '获取订单失败' })
  }
})

app.post('/api/orders', authenticateToken, [
  body('packageId').notEmpty().withMessage('请选择套餐')
], validate, async (req, res) => {
  try {
    const { packageId, renewLink } = req.body
    
    const pkg = db.data.packages.find(p => p.id === packageId)
    if (!pkg) {
      return res.json({ success: false, message: '套餐不存在' })
    }
    
    // 检查用户是否是代理
    let finalPrice = pkg.price
    let isAgent = false
    let agentDiscount = 0
    
    const agent = db.data.agents?.find(a => a.userId === req.user.id && a.status === 'active')
    if (agent) {
      isAgent = true
      const discount = agentSystem.getAgentDiscount(agent.id)
      agentDiscount = discount
      finalPrice = agentSystem.calculateAgentPrice(pkg.price, agent.id)
    }
    
    const order = {
      id: generateId(),
      userId: req.user.id,
      userUsername: req.user.username, // 保存用户名
      packageId,
      duration: pkg.duration,
      amount: finalPrice,
      originalAmount: pkg.price,
      agentDiscount: agentDiscount,
      isAgentOrder: isAgent,
      agentId: agent?.id,
      status: 'pending',
      createdAt: new Date().toISOString(),
      isRenewal: !!renewLink,
      renewLinkId: renewLink
    }
    
    db.data.orders.push(order)
    await db.write()
    
    const paymentInfo = generatePayment(order)
    
    res.json({ 
      success: true, 
      order,
      paymentUrl: paymentInfo.paymentUrl,
      qrCode: paymentInfo.qrCode,
      isAgent,
      agentDiscount
    })
  } catch (error) {
    log(`创建订单失败: ${error.message}`, 'error')
    res.status(500).json({ success: false, message: '创建订单失败' })
  }
})

app.post('/api/orders/:id/confirm', authenticateToken, async (req, res) => {
  try {
    const orderId = req.params.id
    const order = db.data.orders.find(o => o.id === orderId)
    
    if (!order) {
      return res.json({ success: false, message: '订单不存在' })
    }
    
    if (order.userId !== req.user.id) {
      return res.json({ success: false, message: '无权操作此订单' })
    }
    
    const paymentStatus = await checkPaymentStatus(orderId)
    
    if (paymentStatus.paid) {
      order.status = 'paid'
      
      const newLink = {
        id: generateId(),
        userId: order.userId,
        duration: order.duration,
        createdAt: new Date().toISOString(),
        status: 'active'
      }
      
      db.data.links.push(newLink)
      order.linkId = newLink.id
      
      // 检查用户是否达到自动升级代理的阈值
      try {
        const upgradeResult = await agentSystem.checkAutoAgentUpgrade(order.userId)
        if (upgradeResult.upgraded) {
          console.log(`[AGENT] 用户 ${order.userId} 已自动升级为代理`)
        }
      } catch (error) {
        console.error('[AGENT] 自动升级代理检查失败:', error)
      }
      
      await db.write()
      
      res.json({ success: true, message: '订单确认成功，链接已生成', link: newLink })
    } else {
      res.json({ success: false, message: '订单未支付或支付失败' })
    }
  } catch (error) {
    log(`确认订单失败: ${error.message}`, 'error')
    res.status(500).json({ success: false, message: '确认订单失败' })
  }
})

app.get('/api/links', authenticateToken, async (req, res) => {
  try {
    const links = db.data.links.filter(link => link.userId === req.user.id)
    res.json({ success: true, links })
  } catch (error) {
    log(`获取链接失败: ${error.message}`, 'error')
    res.status(500).json({ success: false, message: '获取链接失败' })
  }
})

app.get('/api/links/:id', async (req, res) => {
  try {
    const linkId = req.params.id
    const link = db.data.links.find(l => l.id === linkId)
    
    if (!link) {
      return res.json({ success: false, message: '链接不存在' })
    }
    
    const now = new Date().getTime()
    const linkExpiry = new Date(link.createdAt).getTime() + link.duration * 60 * 1000
    
    const isActive = now < linkExpiry && link.status === 'active'
    
    // 如果链接已过期，自动更新状态为过期
    if (!isActive && link.status === 'active') {
      link.status = 'expired'
      await db.write()
    }
    
    res.json({ 
      success: isActive,
      link: {
        id: link.id,
        duration: link.duration,
        createdAt: link.createdAt,
        status: isActive ? 'active' : 'expired',
        orderId: link.orderId
      },
      message: isActive ? '链接有效' : '链接已过期'
    })
  } catch (error) {
    log(`获取链接信息失败: ${error.message}`, 'error')
    res.status(500).json({ success: false, message: '获取链接信息失败' })
  }
})

app.get('/api/links/:id/status', authenticateToken, async (req, res) => {
  try {
    const linkId = req.params.id
    const link = db.data.links.find(l => l.id === linkId)
    
    if (!link) {
      return res.json({ success: false, message: '链接不存在' })
    }
    
    if (link.userId !== req.user.id) {
      return res.json({ success: false, message: '无权访问此链接' })
    }
    
    const now = new Date().getTime()
    const linkExpiry = new Date(link.createdAt).getTime() + link.duration * 60 * 1000
    
    const isActive = now < linkExpiry && link.status === 'active'
    
    // 如果链接已过期，自动更新状态为过期
    if (!isActive && link.status === 'active') {
      link.status = 'expired'
      await db.write()
    }
    
    res.json({ 
      success: true, 
      status: isActive ? 'active' : 'expired',
      remainingTime: Math.max(0, linkExpiry - now),
      expiryTime: new Date(linkExpiry).toLocaleString('zh-CN'),
      message: isActive ? '链接有效' : '链接已过期，已自动销毁'
    })
  } catch (error) {
    log(`检查链接状态失败: ${error.message}`, 'error')
    res.status(500).json({ success: false, message: '检查链接状态失败' })
  }
})

app.post('/api/cleanup', async (req, res) => {
  try {
    const testUserIds = db.data.users
      .filter(user => user.username.startsWith('testuser'))
      .map(user => user.id)
    
    db.data.users = db.data.users.filter(user => !user.username.startsWith('testuser'))
    db.data.links = db.data.links.filter(link => !testUserIds.includes(link.userId))
    db.data.orders = db.data.orders.filter(order => !testUserIds.includes(order.userId))
    
    await db.write()
    
    res.json({ 
      success: true, 
      message: `已清理 ${testUserIds.length} 个测试用户和相关数据` 
    })
  } catch (error) {
    res.json({ 
      success: false, 
      message: '清理失败: ' + error.message 
    })
  }
})

app.get('/api/admin/users', authenticateAdmin, (req, res) => {
  res.json({ success: true, users: db.data.users })
})

app.get('/api/admin/stats', authenticateAdmin, (req, res) => {
  try {
    const totalUsers = db.data.users.length;
    const totalOrders = db.data.orders.length;
    const totalAgents = db.data.agents.length;
    const totalRevenue = db.data.orders
      .filter(order => order.status === 'paid')
      .reduce((sum, order) => sum + order.amount, 0);
    
    // 生成最近活动
    const activities = [];
    
    // 添加用户注册活动
    db.data.users.forEach(user => {
      if (user.createdAt) {
        activities.push({
          type: '用户注册',
          username: user.username,
          description: '新用户注册',
          status: 'success',
          timestamp: new Date(user.createdAt).toLocaleString('zh-CN')
        });
      }
    });
    
    // 添加订单创建活动
    db.data.orders.forEach(order => {
      if (order.createdAt) {
        const user = db.data.users.find(u => u.id === order.userId);
        activities.push({
          type: '订单创建',
          username: user ? user.username : '未知用户',
          description: `创建订单 ¥${order.amount.toFixed(2)}`,
          status: order.status === 'paid' ? 'success' : 'pending',
          timestamp: new Date(order.createdAt).toLocaleString('zh-CN')
        });
      }
    });
    
    // 按时间排序，取最近的活动
    activities.sort((a, b) => {
      return new Date(b.timestamp) - new Date(a.timestamp);
    });
    
    res.json({
      success: true,
      stats: {
        totalUsers,
        totalOrders,
        totalAgents,
        totalRevenue
      },
      activities: activities.slice(0, 5)
    });
  } catch (error) {
    log(`获取统计数据失败: ${error.message}`, 'error');
    res.status(500).json({ success: false, message: '获取统计数据失败' });
  }
})

app.delete('/api/admin/users/:id', authenticateAdmin, async (req, res) => {
  try {
    const userId = req.params.id
    
    if (userId === 'admin') {
      return res.json({ success: false, message: '不能删除管理员账户' })
    }
    
    const userIndex = db.data.users.findIndex(u => u.id === userId)
    
    if (userIndex === -1) {
      return res.json({ success: false, message: '用户不存在' })
    }
    
    db.data.users.splice(userIndex, 1)
    await db.write()
    
    res.json({ success: true, message: '用户删除成功' })
  } catch (error) {
    log(`删除用户失败: ${error.message}`, 'error')
    res.status(500).json({ success: false, message: '删除用户失败' })
  }
})

app.get('/api/admin/orders', authenticateAdmin, (req, res) => {
  res.json({ success: true, orders: db.data.orders, users: db.data.users })
})

app.post('/api/admin/orders/:id/confirm', authenticateAdmin, async (req, res) => {
  try {
    const orderId = req.params.id
    const order = db.data.orders.find(o => o.id === orderId)
    
    if (!order) {
      return res.json({ success: false, message: '订单不存在' })
    }
    
    if (order.status !== 'pending') {
      return res.json({ success: false, message: '订单状态不正确' })
    }
    
    order.status = 'paid'
    
    let resultLink
    
    if (order.isRenewal && order.renewLinkId) {
      const existingLink = db.data.links.find(l => l.id === order.renewLinkId)
      
      if (existingLink) {
        const now = new Date()
        const linkExpiry = new Date(existingLink.createdAt).getTime() + existingLink.duration * 60 * 1000
        
        if (now.getTime() < linkExpiry) {
          existingLink.duration += order.duration
        } else {
          existingLink.createdAt = new Date().toISOString()
          existingLink.duration = order.duration
          existingLink.status = 'active'
        }
        
        resultLink = existingLink
        order.linkId = existingLink.id
      } else {
        const newLink = {
          id: generateId(),
          userId: order.userId,
          duration: order.duration,
          createdAt: new Date().toISOString(),
          status: 'active'
        }
        
        db.data.links.push(newLink)
        order.linkId = newLink.id
        resultLink = newLink
      }
    } else {
      const newLink = {
        id: generateId(),
        userId: order.userId,
        duration: order.duration,
        createdAt: new Date().toISOString(),
        status: 'active'
      }
      
      db.data.links.push(newLink)
      order.linkId = newLink.id
      resultLink = newLink
    }
    
    await db.write()
    
    res.json({ 
      success: true, 
      message: order.isRenewal ? '收款确认成功，链接已续费' : '收款确认成功，聊天链接已生成', 
      link: resultLink 
    })
  } catch (error) {
    log(`确认收款失败: ${error.message}`, 'error')
    res.status(500).json({ success: false, message: '确认收款失败' })
  }
})

app.delete('/api/admin/orders/:id', authenticateAdmin, async (req, res) => {
  try {
    const orderId = req.params.id
    const orderIndex = db.data.orders.findIndex(o => o.id === orderId)
    
    if (orderIndex === -1) {
      return res.json({ success: false, message: '订单不存在' })
    }
    
    db.data.orders.splice(orderIndex, 1)
    await db.write()
    
    res.json({ success: true, message: '订单删除成功' })
  } catch (error) {
    log(`删除订单失败: ${error.message}`, 'error')
    res.status(500).json({ success: false, message: '删除订单失败' })
  }
})

app.get('/api/admin/agents', authenticateAdmin, (req, res) => {
  res.json({ success: true, agents: db.data.agents })
})

app.post('/api/admin/agents/:id/approve', authenticateAdmin, async (req, res) => {
  const agentId = req.params.id
  const agent = db.data.agents.find(a => a.id === agentId)
  
  if (!agent) {
    return res.json({ success: false, message: '代理人不存在' })
  }
  
  agent.status = 'active'
  await db.write()
  
  res.json({ success: true, message: '代理人已激活' })
})

app.post('/api/admin/withdrawals/:id/approve', authenticateAdmin, async (req, res) => {
  const withdrawalId = req.params.id
  const withdrawal = db.data.withdrawals.find(w => w.id === withdrawalId)
  
  if (!withdrawal) {
    return res.json({ success: false, message: '提现记录不存在' })
  }
  
  withdrawal.status = 'completed'
  await db.write()
  
  res.json({ success: true, message: '提现已批准' })
})

app.get('/api/packages', async (req, res) => {
  const packages = db.data.packages
    .filter(pkg => pkg.isActive)
    .sort((a, b) => a.sortOrder - b.sortOrder)
  
  res.json({ success: true, packages })
})

app.get('/api/admin/packages', authenticateAdmin, (req, res) => {
  const packages = db.data.packages.sort((a, b) => a.sortOrder - b.sortOrder)
  res.json({ success: true, packages })
})

app.post('/api/admin/packages', authenticateAdmin, async (req, res) => {
  const { name, duration, price, description, sortOrder } = req.body
  
  if (!name || !duration || !price) {
    return res.json({ success: false, message: '请填写完整的套餐信息' })
  }
  
  const newPackage = {
    id: 'pkg_' + Date.now(),
    name,
    duration: parseInt(duration),
    price: parseFloat(price),
    description: description || '',
    isActive: true,
    sortOrder: parseInt(sortOrder) || 0
  }
  
  db.data.packages.push(newPackage)
  await db.write()
  
  res.json({ success: true, message: '套餐创建成功', package: newPackage })
})

app.put('/api/admin/packages/:id', authenticateAdmin, async (req, res) => {
  const packageId = req.params.id
  const packageIndex = db.data.packages.findIndex(pkg => pkg.id === packageId)
  
  if (packageIndex === -1) {
    return res.json({ success: false, message: '套餐不存在' })
  }
  
  const { name, duration, price, description, isActive, sortOrder } = req.body
  
  db.data.packages[packageIndex] = {
    ...db.data.packages[packageIndex],
    name: name || db.data.packages[packageIndex].name,
    duration: duration !== undefined ? parseInt(duration) : db.data.packages[packageIndex].duration,
    price: price !== undefined ? parseFloat(price) : db.data.packages[packageIndex].price,
    description: description !== undefined ? description : db.data.packages[packageIndex].description,
    isActive: isActive !== undefined ? isActive : db.data.packages[packageIndex].isActive,
    sortOrder: sortOrder !== undefined ? parseInt(sortOrder) : db.data.packages[packageIndex].sortOrder
  }
  
  await db.write()
  
  res.json({ success: true, message: '套餐更新成功', package: db.data.packages[packageIndex] })
})

app.delete('/api/admin/packages/:id', authenticateAdmin, async (req, res) => {
  const packageId = req.params.id
  const packageIndex = db.data.packages.findIndex(pkg => pkg.id === packageId)
  
  if (packageIndex === -1) {
    return res.json({ success: false, message: '套餐不存在' })
  }
  
  db.data.packages.splice(packageIndex, 1)
  await db.write()
  
  res.json({ success: true, message: '套餐删除成功' })
})

app.get('/api/health', (req, res) => {
  res.json({ 
    success: true, 
    status: 'healthy', 
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  })
})

app.get('/', (req, res) => res.sendFile('index.html', { root: '.' }))
app.get('/admin', (req, res) => res.sendFile('admin.html', { root: '.' }))
app.get('/user', (req, res) => res.sendFile('user.html', { root: '.' }))
app.get('/payment', (req, res) => res.sendFile('payment.html', { root: '.' }))
app.get('/agent', (req, res) => res.sendFile('agent.html', { root: '.' }))
app.get('/agent-dashboard', (req, res) => res.sendFile('agent-dashboard.html', { root: '.' }))
app.get('/clear-cache', (req, res) => res.sendFile('clear-cache.html', { root: '.' }))

app.get('*', (req, res) => {
  res.sendFile('index.html', { root: '.' })
})

app.use((err, req, res, next) => {
  log(`错误: ${err.message}`, 'error')
  console.error(err.stack)
  
  if (err.name === 'ValidationError') {
    return res.status(400).json({ 
      success: false, 
      message: '输入验证失败', 
      errors: err.errors 
    })
  }
  
  if (err.name === 'UnauthorizedError') {
    return res.status(401).json({ 
      success: false, 
      message: '未授权访问' 
    })
  }
  
  res.status(500).json({ 
    success: false, 
    message: process.env.NODE_ENV === 'production' 
      ? '服务器错误，请稍后重试' 
      : err.message 
  })
})

app.post('/api/agent/register', authLimiter, [
  body('username').trim().isLength({ min: 3, max: 20 }).withMessage('用户名长度为3-20个字符'),
  body('password').trim().isLength({ min: 6 }).withMessage('密码至少6个字符'),
  body('phone').trim().isMobilePhone('zh-CN').withMessage('请输入有效的手机号'),
  body('wechat').trim().notEmpty().withMessage('请输入微信号')
], validate, async (req, res) => {
  try {
    const { username, password, phone, wechat } = req.body
    
    const existingAgent = db.data.agents.find(a => a.username === username)
    if (existingAgent) {
      return res.json({ success: false, message: '用户名已存在' })
    }
    
    const hashedPassword = await bcrypt.hash(password, 10)
    const agentId = generateId()
    
    const newAgent = {
      id: agentId,
      username,
      password: hashedPassword,
      phone,
      wechat,
      role: 'agent',
      commissionRate: 0.1,
      balance: 0,
      totalCommission: 0,
      status: 'pending',
      createdAt: new Date().toISOString()
    }
    
    db.data.agents.push(newAgent)
    await db.write()
    
    res.json({ success: true, message: '代理人注册成功，等待管理员审核' })
  } catch (error) {
    log(`代理人注册失败: ${error.message}`, 'error')
    res.status(500).json({ success: false, message: '服务器错误，请稍后重试' })
  }
})

app.post('/api/agent/login', authLimiter, [
  body('username').trim().notEmpty().withMessage('用户名不能为空'),
  body('password').trim().notEmpty().withMessage('密码不能为空')
], validate, async (req, res) => {
  try {
    const { username, password } = req.body
    
    const agent = db.data.agents.find(a => a.username === username)
    
    if (!agent) {
      return res.json({ success: false, message: '用户名或密码错误' })
    }
    
    if (agent.status !== 'active') {
      return res.json({ success: false, message: '账号未激活或已被禁用' })
    }
    
    const passwordMatch = await bcrypt.compare(password, agent.password)
    
    if (!passwordMatch) {
      return res.json({ success: false, message: '用户名或密码错误' })
    }
    
    const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production'
    const token = jwt.sign({ id: agent.id, username: agent.username, role: agent.role }, JWT_SECRET, { expiresIn: '24h' })
    
    res.cookie('token', token, { 
      httpOnly: true, 
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 24 * 60 * 60 * 1000
    })
    
    res.json({ 
      success: true, 
      token, 
      agent: { id: agent.id, username: agent.username, role: agent.role } 
    })
  } catch (error) {
    log(`代理人登录失败: ${error.message}`, 'error')
    res.status(500).json({ success: false, message: '服务器错误，请稍后重试' })
  }
})

app.post('/api/agent/withdraw', authenticateToken, [
  body('amount').isFloat({ gt: 0 }).withMessage('提现金额必须大于0'),
  body('withdrawMethod').notEmpty().withMessage('请选择提现方式')
], validate, async (req, res) => {
  try {
    const { amount, withdrawMethod } = req.body
    
    const agent = db.data.agents.find(a => a.id === req.user.id)
    if (!agent) {
      return res.json({ success: false, message: '代理人不存在' })
    }
    
    if (agent.balance < amount) {
      return res.json({ success: false, message: '余额不足' })
    }
    
    const withdrawalId = generateId()
    const withdrawal = {
      id: withdrawalId,
      agentId: agent.id,
      amount,
      method: withdrawMethod,
      status: 'pending',
      createdAt: new Date().toISOString()
    }
    
    agent.balance -= amount
    
    db.data.withdrawals.push(withdrawal)
    await db.write()
    
    res.json({ success: true, message: '提现申请已提交，等待审核' })
  } catch (error) {
    log(`提现申请失败: ${error.message}`, 'error')
    res.status(500).json({ success: false, message: '服务器错误，请稍后重试' })
  }
})

app.get('/api/agent/stats', authenticateToken, async (req, res) => {
  try {
    const agent = db.data.agents?.find(a => a.userId === req.user.id)
    if (!agent) {
      return res.json({ success: false, message: '代理人不存在' })
    }

    const commissions = db.data.commissions?.filter(c => c.agentId === agent.id) || []
    const withdrawals = db.data.withdrawals?.filter(w => w.agentId === agent.id) || []
    
    res.json({ 
      success: true, 
      stats: {
        totalOrders: commissions.length,
        totalCommission: agent.totalCommission || 0,
        totalWithdrawals: withdrawals.length,
        currentBalance: agent.availableBalance || 0,
        recentCommissions: commissions.slice(-10)
      }
    })
  } catch (error) {
    log(`获取代理人统计失败: ${error.message}`, 'error')
    res.status(500).json({ success: false, message: '获取代理人统计失败' })
  }
})

app.post('/api/admin/agent/review', authenticateAdmin, [
  body('agentId').notEmpty().withMessage('代理人ID不能为空'),
  body('action').isIn(['approve', 'reject']).withMessage('操作必须是approve或reject')
], validate, async (req, res) => {
  try {
    const { agentId, action } = req.body
    
    const agent = db.data.agents.find(a => a.id === agentId)
    if (!agent) {
      return res.json({ success: false, message: '代理人不存在' })
    }
    
    if (action === 'approve') {
      agent.status = 'active'
      await db.write()
      res.json({ success: true, message: '代理人已激活' })
    } else {
      agent.status = 'rejected'
      await db.write()
      res.json({ success: true, message: '代理人已拒绝' })
    }
  } catch (error) {
    log(`审核代理人失败: ${error.message}`, 'error')
    res.status(500).json({ success: false, message: '审核代理人失败' })
  }
})

app.post('/api/admin/withdrawal/review', authenticateAdmin, [
  body('withdrawalId').notEmpty().withMessage('提现ID不能为空'),
  body('action').isIn(['approve', 'reject']).withMessage('操作必须是approve或reject')
], validate, async (req, res) => {
  try {
    const { withdrawalId, action } = req.body
    
    const withdrawal = db.data.withdrawals.find(w => w.id === withdrawalId)
    if (!withdrawal) {
      return res.json({ success: false, message: '提现记录不存在' })
    }
    
    if (action === 'approve') {
      withdrawal.status = 'completed'
      await db.write()
      res.json({ success: true, message: '提现已批准' })
    } else {
      withdrawal.status = 'rejected'
      const agent = db.data.agents.find(a => a.id === withdrawal.agentId)
      if (agent) {
        agent.balance += withdrawal.amount
      }
      await db.write()
      res.json({ success: true, message: '提现已拒绝，金额已退回' })
    }
  } catch (error) {
    log(`审核提现失败: ${error.message}`, 'error')
    res.status(500).json({ success: false, message: '审核提现失败' })
  }
})

// 代理相关API
app.get('/api/agent/info', authenticateToken, async (req, res) => {
  try {
    // 检查用户是否是代理
    const agent = db.data.agents?.find(a => a.userId === req.user.id)
    if (!agent) {
      // 检查用户消费金额
      const userOrders = db.data.orders?.filter(
        o => o.userId === req.user.id && o.status === 'completed'
      ) || []
      const totalSpent = userOrders.reduce((sum, order) => sum + order.amount, 0)
      
      return res.json({
        success: true,
        isAgent: false,
        message: '用户不是代理',
        totalSpent,
        required: agentSystem.autoAgentThreshold,
        progress: Math.min(100, Math.round((totalSpent / agentSystem.autoAgentThreshold) * 100))
      })
    }
    
    // 获取代理统计信息
    const stats = agentSystem.getAgentStats(agent.id)
    
    res.json({
      success: true,
      isAgent: true,
      agent: {
        id: agent.id,
        username: agent.username,
        level: agent.level,
        referralCode: agent.referralCode,
        availableBalance: agent.availableBalance,
        totalCommission: agent.totalCommission,
        status: agent.status
      },
      stats
    })
  } catch (error) {
    log(`获取代理信息失败: ${error.message}`, 'error')
    res.status(500).json({ success: false, message: '获取代理信息失败' })
  }
})

// 获取代理销售排行榜
app.get('/api/agent/leaderboard', authenticateToken, async (req, res) => {
  try {
    const leaderboard = agentSystem.getSalesLeaderboard(10)
    res.json({ success: true, leaderboard })
  } catch (error) {
    log(`获取排行榜失败: ${error.message}`, 'error')
    res.status(500).json({ success: false, message: '获取排行榜失败' })
  }
})

// 更新代理等级
app.post('/api/agent/update-level', authenticateToken, async (req, res) => {
  try {
    // 检查用户是否是代理
    const agent = db.data.agents?.find(a => a.userId === req.user.id)
    if (!agent) {
      return res.json({ success: false, message: '用户不是代理' })
    }
    
    const result = await agentSystem.updateAgentLevel(agent.id)
    res.json(result)
  } catch (error) {
    log(`更新代理等级失败: ${error.message}`, 'error')
    res.status(500).json({ success: false, message: '更新代理等级失败' })
  }
})

// 获取代理折扣信息
app.get('/api/agent/discount', authenticateToken, async (req, res) => {
  try {
    // 检查用户是否是代理
    const agent = db.data.agents?.find(a => a.userId === req.user.id && a.status === 'active')
    if (!agent) {
      return res.json({ success: true, isAgent: false, discount: 0 })
    }
    
    const discount = agentSystem.getAgentDiscount(agent.id)
    res.json({ 
      success: true, 
      isAgent: true, 
      discount, 
      level: agent.level,
      discountPercentage: discount * 100
    })
  } catch (error) {
    log(`获取代理折扣失败: ${error.message}`, 'error')
    res.status(500).json({ success: false, message: '获取代理折扣失败' })
  }
})

io.use((socket, next) => {
  const token = socket.handshake.auth.token || socket.handshake.headers.cookie?.match(/token=([^;]+)/)?.[1]
  
  if (!token) {
    return next(new Error('未提供认证令牌'))
  }
  
  const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production'
  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return next(new Error('无效的认证令牌'))
    }
    socket.user = user
    next()
  })
})

io.on('connection', (socket) => {
  console.log('用户连接:', socket.id, '用户:', socket.user?.username)
  
  socket.on('join-room', (roomId) => {
    console.log('用户加入房间:', roomId, '用户:', socket.user?.username)
    socket.join(roomId)
    socket.to(roomId).emit('user-joined', { socketId: socket.id, username: socket.user?.username })
  })
  
  socket.on('send-message', (data) => {
    console.log('收到消息:', data, '发送者:', socket.user?.username)
    
    if (!data.encrypted && data.content) {
      try {
        const roomKey = cryptoModule.generateRoomKey(data.roomId)
        const encryptedMessage = cryptoModule.encryptMessage(data, roomKey)
        socket.to(data.roomId).emit('receive-message', encryptedMessage)
      } catch (error) {
        console.error('消息加密失败:', error)
        socket.to(data.roomId).emit('receive-message', data)
      }
    } else {
      socket.to(data.roomId).emit('receive-message', data)
    }
  })
  
  socket.on('disconnect', () => {
    console.log('用户断开连接:', socket.id, '用户:', socket.user?.username)
  })
})

server.listen(PORT, () => {
  log(`服务器运行在 http://localhost:${PORT}`)
  log(`管理页面: http://localhost:${PORT}/admin`)
  log(`用户页面: http://localhost:${PORT}/user`)
  log(`支付页面: http://localhost:${PORT}/payment`)
  log(`代理人页面: http://localhost:${PORT}/agent`)
})