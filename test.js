import http from 'http'

const BASE_URL = 'http://localhost:3000'
let adminToken = ''
let userToken = ''
let passed = 0
let failed = 0

const colors = {
  reset: '\x1b[0m', green: '\x1b[32m', red: '\x1b[31m', cyan: '\x1b[36m', yellow: '\x1b[33m'
}

async function request(method, path, data = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL)
    const options = {
      hostname: url.hostname, port: url.port, path: url.pathname, method,
      headers: { 'Content-Type': 'application/json', ...headers }
    }
    const req = http.request(options, (res) => {
      let body = ''
      res.on('data', chunk => body += chunk)
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: body ? JSON.parse(body) : {} })
        } catch {
          resolve({ status: res.statusCode, data: body })
        }
      })
    })
    req.on('error', reject)
    req.setTimeout(5000, () => { req.destroy(); reject(new Error('超时')) })
    if (data) req.write(JSON.stringify(data))
    req.end()
  })
}

async function test(name, fn) {
  process.stdout.write(`测试: ${name}... `)
  try {
    await fn()
    console.log(`${colors.green}✓ 通过${colors.reset}`)
    passed++
    return true
  } catch (error) {
    console.log(`${colors.red}✗ 失败${colors.reset}`)
    console.log(`  原因: ${error.message}`)
    failed++
    return false
  }
}

async function runTests() {
  console.log('\n' + '='.repeat(50))
  console.log('        聊天系统 - 功能测试')
  console.log('='.repeat(50) + '\n')

  try {
    await test('服务器响应', async () => {
      const res = await request('GET', '/')
      if (res.status !== 200) throw new Error('状态码: ' + res.status)
    })

    await test('登录页加载', async () => {
      const res = await request('GET', '/login')
      if (res.status !== 200) throw new Error('登录页无法访问')
    })

    await test('注册页加载', async () => {
      const res = await request('GET', '/register')
      if (res.status !== 200) throw new Error('注册页无法访问')
    })

    await test('管理后台加载', async () => {
      const res = await request('GET', '/admin')
      if (res.status !== 200) throw new Error('管理后台无法访问')
    })

    await test('用户登录', async () => {
      const res = await request('POST', '/api/login', { username: 'admin', password: 'Admin@2024!Secure' })
      if (!res.data.success) throw new Error(res.data.message || '登录失败')
      adminToken = res.data.token
    })

    await test('用户注册', async () => {
      const res = await request('POST', '/api/register', {
        username: `test_${Date.now()}`, password: 'Test123456'
      })
      if (!res.data.success) throw new Error(res.data.message || '注册失败')
      userToken = res.data.token
    })

    await test('获取套餐列表', async () => {
      const res = await request('GET', '/api/packages')
      if (!res.data.success) throw new Error('获取套餐失败')
      if (!Array.isArray(res.data.packages)) throw new Error('套餐格式错误')
      if (res.data.packages.length === 0) throw new Error('套餐列表为空')
    })

    await test('获取订单列表', async () => {
      const res = await request('GET', '/api/orders', null, { Authorization: `Bearer ${userToken}` })
      if (!res.data.success) throw new Error('获取订单失败')
    })

    await test('创建订单', async () => {
      const packages = await request('GET', '/api/packages')
      if (!packages.data.success || !packages.data.packages || packages.data.packages.length === 0) {
        throw new Error('没有可用套餐')
      }
      const packageId = packages.data.packages[0].id
      const res = await request('POST', '/api/orders', { packageId, amount: 0.5 }, { Authorization: `Bearer ${userToken}` })
      if (!res.data.success) throw new Error('创建订单失败')
    })

    await test('获取链接列表', async () => {
      const res = await request('GET', '/api/links', null, { Authorization: `Bearer ${userToken}` })
      if (!res.data.success) throw new Error('获取链接失败')
    })

    await test('管理员获取用户列表', async () => {
      const res = await request('GET', '/api/admin/users', null, { Authorization: `Bearer ${adminToken}` })
      if (!res.data.success) throw new Error('获取用户列表失败')
    })

    await test('管理员获取订单列表', async () => {
      const res = await request('GET', '/api/admin/orders', null, { Authorization: `Bearer ${adminToken}` })
      if (!res.data.success) throw new Error('获取订单列表失败')
    })

    await test('管理员获取套餐列表', async () => {
      const res = await request('GET', '/api/admin/packages', null, { Authorization: `Bearer ${adminToken}` })
      if (!res.data.success) throw new Error('获取套餐列表失败')
    })

    await test('创建套餐', async () => {
      const res = await request('POST', '/api/admin/packages', {
        name: '测试套餐', duration: 30, price: 5, description: '测试'
      }, { Authorization: `Bearer ${adminToken}` })
      if (!res.data.success) throw new Error('创建套餐失败')
    })

    await test('代理人注册', async () => {
      const res = await request('POST', '/api/agent/register', {
        username: `agent_${Date.now()}`, password: 'Agent123456', phone: '13800138000', wechat: 'test_wechat'
      })
      if (!res.data.success) throw new Error('代理人注册失败')
    })

    await test('无效Token访问', async () => {
      const res = await request('GET', '/api/orders', null, { Authorization: 'Bearer invalid_token' })
      if (res.status !== 403) throw new Error('应返回403错误')
    })

    await test('SQL注入防护', async () => {
      const res = await request('POST', '/api/login', { username: "admin' OR '1'='1", password: 'any' })
      if (res.data.success) throw new Error('SQL注入攻击成功')
    })

  } catch (error) {
    console.log(`\n错误: ${error.message}`)
  }

  console.log('\n' + '='.repeat(50))
  console.log('              测试结果')
  console.log('='.repeat(50))
  console.log(`  总数: ${passed + failed}`)
  console.log(`  ${colors.green}通过: ${passed}${colors.reset}`)
  console.log(`  ${colors.red}失败: ${failed}${colors.reset}`)
  console.log(`  通过率: ${((passed / (passed + failed)) * 100).toFixed(1)}%`)
  console.log('='.repeat(50) + '\n')

  if (failed === 0) {
    console.log(`${colors.green}✓ 所有测试通过！项目可以部署上线。${colors.reset}\n`)
  } else {
    console.log(`${colors.yellow}⚠ 建议修复失败的测试后再部署。${colors.reset}\n`)
  }
}

runTests()
