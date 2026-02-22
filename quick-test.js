import http from 'http'

const tests = [
  { name: '首页', path: '/' },
  { name: '登录页', path: '/login' },
  { name: '注册页', path: '/register' },
  { name: '管理后台', path: '/admin' },
  { name: '用户页', path: '/user' },
  { name: '支付页', path: '/payment' },
  { name: '代理人页', path: '/agent' },
  { name: '套餐API', path: '/api/packages' }
]

async function test() {
  console.log('\n========== 项目测试 ==========\n')
  
  for (const t of tests) {
    try {
      await new Promise((resolve, reject) => {
        const req = http.request({
          hostname: 'localhost',
          port: 3000,
          path: t.path,
          method: 'GET',
          timeout: 3000
        }, (res) => {
          let data = ''
          res.on('data', chunk => data += chunk)
          res.on('end', () => {
            const ok = res.statusCode === 200
            console.log(`${ok ? '✓' : '✗'} ${t.name}: ${res.statusCode}`)
            resolve()
          })
        })
        req.on('error', () => { console.log(`✗ ${t.name}: 连接失败`); resolve() })
        req.on('timeout', () => { console.log(`✗ ${t.name}: 超时`); req.destroy(); resolve() })
        req.end()
      })
    } catch (e) {
      console.log(`✗ ${t.name}: 错误`)
    }
  }

  console.log('\n========== API 测试 ==========\n')

  try {
    const login = await new Promise((resolve, reject) => {
      const req = http.request({
        hostname: 'localhost',
        port: 3000,
        path: '/api/login',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        timeout: 3000
      }, (res) => {
        let data = ''
        res.on('data', chunk => data += chunk)
        res.on('end', () => {
          try {
            const json = JSON.parse(data)
            console.log(`${json.success ? '✓' : '✗'} 管理员登录: ${json.message || json.success}`)
            resolve(json.success ? json.token : null)
          } catch {
            console.log(`✗ 登录: 解析失败`)
            resolve(null)
          }
        })
      })
      req.on('error', () => { console.log(`✗ 登录: 连接失败`); resolve(null) })
      req.write(JSON.stringify({ username: 'admin', password: 'admin123' }))
      req.end()
    })

    if (login) {
      await new Promise((resolve) => {
        const req = http.request({
          hostname: 'localhost',
          port: 3000,
          path: '/api/admin/users',
          method: 'GET',
          headers: { 'Authorization': `Bearer ${login}` },
          timeout: 3000
        }, (res) => {
          let data = ''
          res.on('data', chunk => data += chunk)
          res.on('end', () => {
            try {
              const json = JSON.parse(data)
              console.log(`${json.success ? '✓' : '✗'} 管理员API: ${json.message || (json.users?.length + ' 用户')}`)
            } catch { console.log(`✗ 管理员API: 错误`) }
            resolve()
          })
        })
        req.on('error', () => { console.log(`✗ 管理员API: 连接失败`); resolve() })
        req.end()
      })
    }

    const register = await new Promise((resolve) => {
      const req = http.request({
        hostname: 'localhost',
        port: 3000,
        path: '/api/register',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        timeout: 3000
      }, (res) => {
        let data = ''
        res.on('data', chunk => data += chunk)
        res.on('end', () => {
          try {
            const json = JSON.parse(data)
            console.log(`${json.success ? '✓' : '✗'} 用户注册: ${json.message}`)
            resolve(json.success)
          } catch { console.log(`✗ 注册: 解析失败`); resolve(false) }
        })
      })
      req.on('error', () => { console.log(`✗ 注册: 连接失败`); resolve(false) })
      req.write(JSON.stringify({ username: `test_${Date.now()}`, password: 'Test123456' }))
      req.end()
    })

    if (register) {
      await new Promise((resolve) => {
        const req = http.request({
          hostname: 'localhost',
          port: 3000,
          path: '/api/packages',
          method: 'GET',
          timeout: 3000
        }, (res) => {
          let data = ''
          res.on('data', chunk => data += chunk)
          res.on('end', () => {
            try {
              const json = JSON.parse(data)
              const count = json.packages?.length || 0
              console.log(`${count > 0 ? '✓' : '✗'} 套餐列表: ${count} 个套餐`)
            } catch { console.log(`✗ 套餐: 错误`) }
            resolve()
          })
        })
        req.on('error', () => { console.log(`✗ 套餐: 连接失败`); resolve() })
        req.end()
      })
    }

  } catch (e) {
    console.log(`\nAPI测试出错: ${e.message}`)
  }

  console.log('\n==========================================')
  console.log('测试完成!')
  console.log('==========================================\n')
}

test()
