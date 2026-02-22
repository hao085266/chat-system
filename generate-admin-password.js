import bcrypt from 'bcryptjs'

const newPassword = 'Admin@2024!Secure'
const hash = await bcrypt.hash(newPassword, 12)
console.log('新管理员密码哈希:')
console.log(hash)