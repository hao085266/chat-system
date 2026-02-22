import http from 'http'

const BASE_URL = 'http://localhost:3000'
const CONCURRENT_REQUESTS = 50
const TOTAL_REQUESTS = 500

let completed = 0
let failed = 0
let success = 0
const startTime = Date.now()

function makeRequest(index) {
  return new Promise((resolve) => {
    const req = http.request({
      hostname: 'localhost',
      port: 3000,
      path: '/api/packages',
      method: 'GET',
      timeout: 5000
    }, (res) => {
      let data = ''
      res.on('data', chunk => data += chunk)
      res.on('end', () => {
        completed++
        if (res.statusCode === 200) {
          success++
        } else {
          failed++
        }
        resolve({ index, statusCode: res.statusCode })
      })
    })
    
    req.on('error', () => {
      completed++
      failed++
      resolve({ index, error: true })
    })
    
    req.on('timeout', () => {
      req.destroy()
      completed++
      failed++
      resolve({ index, timeout: true })
    })
    
    req.end()
  })
}

async function runStressTest() {
  console.log('\n========== 压力测试 ==========')
  console.log(`并发请求数: ${CONCURRENT_REQUESTS}`)
  console.log(`总请求数: ${TOTAL_REQUESTS}`)
  console.log('开始测试...\n')

  const batches = Math.ceil(TOTAL_REQUESTS / CONCURRENT_REQUESTS)
  
  for (let i = 0; i < batches; i++) {
    const batchStart = i * CONCURRENT_REQUESTS
    const batchEnd = Math.min(batchStart + CONCURRENT_REQUESTS, TOTAL_REQUESTS)
    const batchSize = batchEnd - batchStart
    
    const promises = []
    for (let j = 0; j < batchSize; j++) {
      promises.push(makeRequest(batchStart + j))
    }
    
    await Promise.all(promises)
    
    const progress = Math.round((completed / TOTAL_REQUESTS) * 100)
    process.stdout.write(`\r进度: ${progress}% (${completed}/${TOTAL_REQUESTS})`)
  }

  const endTime = Date.now()
  const duration = (endTime - startTime) / 1000
  const rps = Math.round(TOTAL_REQUESTS / duration)

  console.log('\n\n========== 测试结果 ==========')
  console.log(`总请求数: ${TOTAL_REQUESTS}`)
  console.log(`成功: ${success} (${((success / TOTAL_REQUESTS) * 100).toFixed(1)}%)`)
  console.log(`失败: ${failed} (${((failed / TOTAL_REQUESTS) * 100).toFixed(1)}%)`)
  console.log(`总耗时: ${duration.toFixed(2)}秒`)
  console.log(`平均响应时间: ${(duration / TOTAL_REQUESTS * 1000).toFixed(2)}ms`)
  console.log(`吞吐量: ${rps} 请求/秒`)
  console.log('================================\n')

  if (failed === 0) {
    console.log('✓ 压力测试通过！服务器性能良好。')
  } else if (failed < TOTAL_REQUESTS * 0.05) {
    console.log('⚠ 压力测试基本通过，失败率在可接受范围内。')
  } else {
    console.log('✗ 压力测试未通过，失败率过高。建议优化服务器配置。')
  }
}

runStressTest()