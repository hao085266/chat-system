import db from './db.js';

console.log('=== 管理员用户检查 ===');

const adminUser = db.data.users.find(user => user.username === 'admin');

if (adminUser) {
  console.log('找到管理员用户:');
  console.log('用户名:', adminUser.username);
  console.log('用户ID:', adminUser.id);
  console.log('角色:', adminUser.role);
  console.log('密码哈希:', adminUser.password);
  console.log('创建时间:', adminUser.createdAt);
} else {
  console.log('未找到管理员用户！');
}

console.log('\n=== 所有用户 ===');
db.data.users.forEach(user => {
  console.log(`用户名: ${user.username}, 角色: ${user.role}, 密码哈希: ${user.password.substring(0, 20)}...`);
});

// 尝试重置管理员密码
console.log('\n=== 重置管理员密码 ===');
import bcrypt from 'bcryptjs';

async function resetAdminPassword() {
  try {
    if (!adminUser) {
      console.log('创建新的管理员用户...');
      const hashedPassword = await bcrypt.hash('hxq085266..', 10);
      const newAdmin = {
        id: '1',
        username: 'admin',
        password: hashedPassword,
        role: 'admin',
        createdAt: new Date().toISOString()
      };
      db.data.users.push(newAdmin);
      await db.write();
      console.log('管理员用户创建成功，密码已设置为: hxq085266..');
    } else {
      console.log('重置管理员密码...');
      const hashedPassword = await bcrypt.hash('hxq085266..', 10);
      adminUser.password = hashedPassword;
      await db.write();
      console.log('管理员密码重置成功，新密码: hxq085266..');
    }
  } catch (error) {
    console.error('重置密码失败:', error);
  }
}

resetAdminPassword();