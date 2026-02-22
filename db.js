import { JSONFile } from 'lowdb/node'
import { Low } from 'lowdb'
import fs from 'fs/promises'
import bcrypt from 'bcryptjs'
import { v4 as uuidv4 } from 'uuid'

const dbFile = 'db.json'
const defaultData = {
  users: [],
  messages: [],
  orders: [],
  links: [],
  agents: [],
  commissions: [],
  withdrawals: [],
  packages: []
}

async function ensureDbFile() {
  try {
    await fs.access(dbFile)
  } catch {
    await fs.writeFile(dbFile, JSON.stringify(defaultData, null, 2))
    console.log('[DB] 数据库文件已创建')
  }
}

await ensureDbFile()

const adapter = new JSONFile(dbFile)
const db = new Low(adapter, defaultData)

await db.read()

if (!db.data) {
  db.data = defaultData
  await db.write()
}

const adminExists = db.data.users.some(user => user.username === 'admin')
if (!adminExists) {
  const ADMIN_PASS = process.env.ADMIN_PASS || 'admin123'
  db.data.users.push({
    id: uuidv4(),
    username: process.env.ADMIN_USER || 'admin',
    password: await bcrypt.hash(ADMIN_PASS, 12),
    role: 'admin',
    createdAt: new Date().toISOString()
  })
  await db.write()
  console.log('[DB] 初始管理员用户已创建')
}

if (!db.data.packages || db.data.packages.length === 0) {
  db.data.packages = [
    { id: 'pkg_15min', name: '15分钟体验', duration: 15, price: 3, description: '适合快速沟通', isActive: true, sortOrder: 1 },
    { id: 'pkg_30min', name: '30分钟标准', duration: 30, price: 5, description: '适合一般聊天需求', isActive: true, sortOrder: 2 },
    { id: 'pkg_1hour', name: '1小时畅聊', duration: 60, price: 8, description: '适合长时间交流', isActive: true, sortOrder: 3 },
    { id: 'pkg_2hour', name: '2小时深度', duration: 120, price: 15, description: '适合深度交流', isActive: true, sortOrder: 4 },
    { id: 'pkg_1day', name: '1天无限', duration: 1440, price: 30, description: '全天候聊天', isActive: true, sortOrder: 5 }
  ]
  await db.write()
}

setInterval(async () => {
  try {
    const now = new Date().getTime()
    
    const validLinks = db.data.links.filter(link => {
      const linkExpiry = new Date(link.createdAt).getTime() + link.duration * 60 * 1000
      return now < linkExpiry && link.status === 'active'
    })
    
    const deletedLinkIds = db.data.links
      .filter(link => !validLinks.includes(link))
      .map(link => link.id)
    
    db.data.links = validLinks
    
    db.data.orders = db.data.orders.filter(order => {
      if (order.status === 'pending') return true
      return !deletedLinkIds.includes(order.linkId)
    })
    
    await db.write()
    console.log('[DB] 定期清理完成')
  } catch (error) {
    console.log('[DB] 定期清理失败:', error.message)
  }
}, 60 * 60 * 1000)

export default db
