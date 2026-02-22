import bcrypt from 'bcryptjs'

// 测试密码验证
const testPassword = async () => {
  // 数据库中的加密密码
  const hashedPassword = '$2a$10$AbXrID1dAD7Mxw1FRym4IetJZ4nEMLo4MymWWabA3m2ATachFUhhS'
  
  // 尝试不同的密码
  const passwords = ['admin123', 'admin', 'password', '123456']
  
  for (const password of passwords) {
    const match = await bcrypt.compare(password, hashedPassword)
    console.log(`密码 '${password}': ${match}`)
  }
  
  // 生成新的加密密码
  const newPassword = 'admin123'
  const newHashedPassword = await bcrypt.hash(newPassword, 12)
  console.log(`\n新的加密密码 (${newPassword}):`)
  console.log(newHashedPassword)
}

testPassword()