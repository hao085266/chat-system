import db from './db.js';

console.log('=== 检查用户hxq085266 ===');

const user = db.data.users.find(u => u.username === 'hxq085266');

if (user) {
  console.log('找到用户:');
  console.log('用户名:', user.username);
  console.log('用户ID:', user.id);
  console.log('角色:', user.role);
  console.log('创建时间:', user.createdAt);
} else {
  console.log('未找到用户hxq085266！');
}

console.log('\n=== 所有用户列表 ===');
db.data.users.forEach(u => {
  console.log(`用户名: ${u.username}, 角色: ${u.role}, ID: ${u.id}`);
});

console.log('\n=== 检查admin用户 ===');
const admin = db.data.users.find(u => u.username === 'admin');
if (admin) {
  console.log('用户名:', admin.username);
  console.log('用户ID:', admin.id);
  console.log('角色:', admin.role);
}