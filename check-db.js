import db from './db.js';

console.log('=== 数据库状态检查 ===');
console.log('用户数量:', db.data.users.length);
console.log('链接数量:', db.data.links.length);
console.log('订单数量:', db.data.orders.length);
console.log('代理数量:', db.data.agents.length);

if (db.data.links.length > 0) {
  console.log('\n=== 最近的5个链接 ===');
  db.data.links.slice(-5).forEach((link, index) => {
    console.log(`${index + 1}. ID: ${link.id.substring(0, 10)}...`);
    console.log(`   用户ID: ${link.userId.substring(0, 10)}...`);
    console.log(`   时长: ${link.duration}分钟`);
    console.log(`   创建时间: ${link.createdAt}`);
    console.log(`   状态: ${link.status}`);
    console.log(`   类型: ${link.type || '普通'}`);
    console.log('---');
  });
}

if (db.data.users.length > 0) {
  console.log('\n=== 最近的5个用户 ===');
  db.data.users.slice(-5).forEach((user, index) => {
    console.log(`${index + 1}. 用户名: ${user.username}`);
    console.log(`   ID: ${user.id.substring(0, 10)}...`);
    console.log(`   角色: ${user.role}`);
    console.log(`   创建时间: ${user.createdAt}`);
    console.log('---');
  });
}