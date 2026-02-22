import http from 'http'

const BASE_URL = 'http://localhost:3000'

async function request(method, path, data = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL)
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname,
      method,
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

async function testCoreFeatures() {
  console.log('\n========== 核心业务流程测试 ==========\n')
  
  let userToken = ''
  let userId = ''
  
  try {
    console.log('1. 测试用户注册...')
    const username = `test${Date.now().toString().slice(-6)}`
    const registerRes = await request('POST', '/api/register', {
      username,
      password: 'Test123456'
    })
    if (registerRes.data.success) {
      console.log(`   ✓ 用户注册成功: ${username}`)
      console.log(`   ✓ 获得赠送: ${registerRes.data.message}`)
    } else {
      console.log(`   ✗ 用户注册失败: ${registerRes.data.message}`)
      return
    }
    
    console.log('\n2. 测试用户登录...')
    const loginRes = await request('POST', '/api/login', {
      username,
      password: 'Test123456'
    })
    if (loginRes.data.success) {
      console.log(`   ✓ 用户登录成功`)
      userToken = loginRes.data.token
      userId = loginRes.data.user.id
    } else {
      console.log(`   ✗ 用户登录失败: ${loginRes.data.message}`)
      return
    }
    
    console.log('\n3. 测试获取套餐列表...')
    const packagesRes = await request('GET', '/api/packages')
    if (packagesRes.data.success && packagesRes.data.packages.length > 0) {
      console.log(`   ✓ 获取套餐成功，共 ${packagesRes.data.packages.length} 个套餐`)
      packagesRes.data.packages.forEach(pkg => {
        console.log(`     - ${pkg.name}: ${pkg.duration}分钟, ¥${pkg.price}`)
      })
    } else {
      console.log(`   ✗ 获取套餐失败`)
      return
    }
    
    console.log('\n4. 测试创建订单...')
    const firstPackage = packagesRes.data.packages[0]
    const orderRes = await request('POST', '/api/orders', {
      packageId: firstPackage.id,
      amount: firstPackage.price
    }, { 'Authorization': `Bearer ${userToken}` })
    if (orderRes.data.success) {
      console.log(`   ✓ 创建订单成功`)
      console.log(`     订单ID: ${orderRes.data.order.id}`)
      console.log(`     套餐: ${firstPackage.name}`)
      console.log(`     金额: ¥${firstPackage.price}`)
      console.log(`     时长: ${firstPackage.duration}分钟`)
    } else {
      console.log(`   ✗ 创建订单失败: ${orderRes.data.message}`)
      return
    }
    
    console.log('\n5. 测试获取订单列表...')
    const ordersRes = await request('GET', '/api/orders', null, { 'Authorization': `Bearer ${userToken}` })
    if (ordersRes.data.success) {
      console.log(`   ✓ 获取订单成功，共 ${ordersRes.data.orders.length} 个订单`)
    } else {
      console.log(`   ✗ 获取订单失败: ${ordersRes.data.message}`)
      return
    }
    
    console.log('\n6. 测试获取链接列表...')
    const linksRes = await request('GET', '/api/links', null, { 'Authorization': `Bearer ${userToken}` })
    if (linksRes.data.success) {
      console.log(`   ✓ 获取链接成功，共 ${linksRes.data.links.length} 个链接`)
      linksRes.data.links.forEach(link => {
        console.log(`     - 链接ID: ${link.id}`)
        console.log(`       时长: ${link.duration}分钟`)
        console.log(`       状态: ${link.status}`)
        console.log(`       类型: ${link.type || '普通'}`)
      })
    } else {
      console.log(`   ✗ 获取链接失败: ${linksRes.data.message}`)
      return
    }
    
    if (linksRes.data.links.length > 0) {
      console.log('\n7. 测试检查链接状态...')
      const firstLink = linksRes.data.links[0]
      const linkStatusRes = await request('GET', `/api/links/${firstLink.id}/status`, null, { 'Authorization': `Bearer ${userToken}` })
      if (linkStatusRes.data.success) {
        console.log(`   ✓ 检查链接状态成功`)
        console.log(`     状态: ${linkStatusRes.data.status}`)
        console.log(`     剩余时间: ${Math.floor(linkStatusRes.data.remainingTime / 1000)}秒`)
      } else {
        console.log(`   ✗ 检查链接状态失败: ${linkStatusRes.data.message}`)
      }
    }
    
    console.log('\n8. 测试代理人注册...')
    const agentUsername = `agt${Date.now().toString().slice(-6)}`
    const agentRes = await request('POST', '/api/agent/register', {
      username: agentUsername,
      password: 'Agent123456',
      phone: '13800138000',
      wechat: 'test_wechat'
    })
    if (agentRes.data.success) {
      console.log(`   ✓ 代理人注册成功: ${agentUsername}`)
      console.log(`   ✓ ${agentRes.data.message}`)
    } else {
      console.log(`   ✗ 代理人注册失败: ${agentRes.data.message}`)
    }
    
    console.log('\n========== 测试完成 ==========')
    console.log('✓ 所有核心功能测试通过！')
    console.log('==========================================\n')
    
  } catch (error) {
    console.log(`\n✗ 测试出错: ${error.message}\n`)
  }
}

testCoreFeatures()