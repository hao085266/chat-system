# 聊天系统上线检查清单

## 📋 部署前检查（必须完成）

### 🔐 安全配置检查

- [ ] **修改 .env 文件中的所有默认密钥和密码**
  - [ ] JWT_SECRET：使用 `openssl rand -hex 32` 生成64位随机密钥
  - [ ] SESSION_SECRET：使用 `openssl rand -hex 32` 生成64位随机密钥
  - [ ] ADMIN_PASS：设置复杂密码（至少12位，包含大小写字母、数字和特殊字符）
  - [ ] 确认 .env 文件不会被提交到版本控制系统

- [ ] **配置生产环境参数**
  - [ ] NODE_ENV 设置为 `production`
  - [ ] PORT 设置为 `3000`
  - [ ] SERVER_IP 设置为阿里云公网IP
  - [ ] DOMAIN 设置为域名（如果有）

### 📦 文件检查

- [ ] **核心文件完整性**
  - [ ] server.js - 主服务器文件
  - [ ] db.js - 数据库文件
  - [ ] payment.js - 支付模块
  - [ ] crypto.js - 加密模块
  - [ ] agent.js - 代理人模块
  - [ ] package.json - 依赖配置

- [ ] **前端页面完整性**
  - [ ] index.html - 首页
  - [ ] login.html - 登录页
  - [ ] register.html - 注册页
  - [ ] admin.html - 管理后台
  - [ ] user.html - 用户页面
  - [ ] payment.html - 支付页面
  - [ ] agent.html - 代理人页面
  - [ ] chat.html - 聊天页面

- [ ] **部署配置文件**
  - [ ] nginx.conf - Nginx配置
  - [ ] chat-system.service - Systemd服务配置
  - [ ] .gitignore - Git忽略文件配置

### 🔧 服务器环境检查

- [ ] **Node.js 环境**
  - [ ] Node.js 版本 >= 18.0.0
  - [ ] npm 已安装
  - [ ] 可以运行 `node --version` 和 `npm --version`

- [ ] **系统依赖**
  - [ ] Nginx 已安装并运行
  - [ ] 可以运行 `nginx -v`
  - [ ] 防火墙已配置（开放端口：80, 443, 22）

- [ ] **SSL/TLS 证书**
  - [ ] 已获取 SSL 证书（推荐使用 Let's Encrypt）
  - [ ] 证书路径正确配置在 nginx.conf 中
  - [ ] 证书有效期检查

### 📊 数据库检查

- [ ] **数据库文件**
  - [ ] db.json 文件存在
  - [ ] 数据库文件权限正确（www-data:www-data）
  - [ ] 数据库备份策略已设置

### 🧪 功能测试检查

- [ ] **基础功能测试**
  - [ ] 服务器可以正常启动（`node server.js`）
  - [ ] 所有页面可以正常访问
  - [ ] 用户注册功能正常
  - [ ] 用户登录功能正常
  - [ ] 套餐列表获取正常

- [ ] **业务流程测试**
  - [ ] 创建订单功能正常
  - [ ] 获取订单列表正常
  - [ ] 链接生成功能正常
  - [ ] 链接状态检查正常
  - [ ] 代理人注册功能正常

### 🚀 部署检查

- [ ] **部署目录结构**
  ```
  /var/www/chat-system/
  ├── server.js
  ├── db.js
  ├── payment.js
  ├── crypto.js
  ├── agent.js
  ├── package.json
  ├── .env
  ├── node_modules/
  ├── logs/
  ├── index.html
  ├── login.html
  ├── register.html
  ├── admin.html
  ├── user.html
  ├── payment.html
  ├── agent.html
  ├── chat.html
  ├── agent-register.html
  ├── agent-dashboard.html
  └── admin-login.html
  ```

- [ ] **目录权限**
  - [ ] /var/www/chat-system 目录权限为 www-data:www-data
  - [ ] logs 目录权限为 www-data:www-data
  - [ ] .env 文件权限为 600（只有所有者可读写）

---

## 📋 部署步骤（按顺序执行）

### 1. 准备服务器环境

```bash
# 更新系统
sudo apt update && sudo apt upgrade -y

# 安装 Node.js
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt install -y nodejs

# 安装 Nginx
sudo apt install -y nginx

# 安装 Git
sudo apt install -y git

# 安装 PM2（进程管理器）
sudo npm install -g pm2
```

### 2. 配置防火墙

```bash
# 开放必要端口
sudo ufw allow 22/tcp    # SSH
sudo ufw allow 80/tcp    # HTTP
sudo ufw allow 443/tcp   # HTTPS
sudo ufw enable
```

### 3. 配置 SSL 证书

```bash
# 安装 Certbot
sudo apt install -y certbot python3-certbot-nginx

# 获取 SSL 证书（替换 your-domain.com）
sudo certbot --nginx -d your-domain.com

# 设置自动续期
sudo certbot renew --dry-run
```

### 4. 部署应用

```bash
# 创建部署目录
sudo mkdir -p /var/www/chat-system
sudo chown -R www-data:www-data /var/www/chat-system

# 上传项目文件到服务器（使用 scp 或 git）
# 方法1: 使用 scp
scp -r ./* user@your-server-ip:/var/www/chat-system/

# 方法2: 使用 git
cd /var/www/chat-system
sudo git clone https://your-repo-url.git .
```

### 5. 安装依赖

```bash
cd /var/www/chat-system
sudo -u www-data npm install --production
```

### 6. 配置环境变量

```bash
# 复制 .env 文件
sudo cp .env.production.example .env

# 编辑 .env 文件，修改所有默认值
sudo nano .env

# 设置正确的文件权限
sudo chmod 600 .env
sudo chown www-data:www-data .env
```

### 7. 配置 Nginx

```bash
# 复制 Nginx 配置文件
sudo cp nginx.conf /etc/nginx/sites-available/chat-system

# 创建软链接
sudo ln -s /etc/nginx/sites-available/chat-system /etc/nginx/sites-enabled/

# 测试配置
sudo nginx -t

# 重启 Nginx
sudo systemctl restart nginx
```

### 8. 配置 Systemd 服务

```bash
# 复制服务文件
sudo cp chat-system.service /etc/systemd/system/

# 重新加载 systemd
sudo systemctl daemon-reload

# 启动服务
sudo systemctl start chat-system

# 设置开机自启
sudo systemctl enable chat-system

# 查看服务状态
sudo systemctl status chat-system
```

### 9. 配置日志轮转

```bash
# 创建日志轮转配置
sudo nano /etc/logrotate.d/chat-system

# 添加以下内容
/var/log/chat-system/*.log {
    daily
    rotate 7
    compress
    delaycompress
    missingok
    notifempty
    create 0640 www-data www-data
    sharedscripts
    postrotate
        systemctl reload chat-system
    endscript
}
```

### 10. 验证部署

```bash
# 检查服务状态
sudo systemctl status chat-system
sudo systemctl status nginx

# 检查端口监听
sudo netstat -tlnp | grep -E ':(3000|80|443)'

# 检查日志
sudo tail -f /var/log/chat-system/stdout.log
sudo tail -f /var/log/chat-system/stderr.log

# 测试访问
curl -I http://your-domain.com
curl -I https://your-domain.com
```

---

## 📋 部署后检查（上线后）

### 🔍 监控检查

- [ ] **服务监控**
  - [ ] Systemd 服务运行正常
  - [ ] Nginx 运行正常
  - [ ] 应用进程运行正常

- [ ] **日志监控**
  - [ ] 应用日志正常输出
  - [ ] 错误日志无异常
  - [ ] 访问日志正常记录

### 🔒 安全检查

- [ ] **安全加固**
  - [ ] 防火墙规则正确
  - [ ] SSL/TLS 证书有效
  - [ ] HTTP 重定向到 HTTPS
  - [ ] 安全响应头已配置

- [ ] **备份检查**
  - [ ] 数据库备份已设置
  - [ ] 配置文件备份已设置
  - [ ] 备份测试成功

### 📊 性能检查

- [ ] **性能优化**
  - [ ] Nginx gzip 压缩已启用
  - [ ] 静态资源缓存已配置
  - [ ] 响应时间正常

### 🧪 功能验证

- [ ] **端到端测试**
  - [ ] 用户可以注册
  - [ ] 用户可以登录
  - [ ] 用户可以购买套餐
  - [ ] 用户可以生成链接
  - [ ] 聊天功能正常
  - [ ] 管理员可以登录
  - [ ] 管理员可以管理用户
  - [ ] 代理人可以注册

---

## ⚠️ 常见问题

### 问题1: 服务启动失败
**解决方案**:
```bash
# 查看服务状态
sudo systemctl status chat-system

# 查看详细日志
sudo journalctl -u chat-system -n 50

# 检查端口占用
sudo netstat -tlnp | grep 3000
```

### 问题2: Nginx 配置错误
**解决方案**:
```bash
# 测试配置
sudo nginx -t

# 查看错误日志
sudo tail -f /var/log/nginx/error.log
```

### 问题3: 权限问题
**解决方案**:
```bash
# 修复文件权限
sudo chown -R www-data:www-data /var/www/chat-system
sudo chmod -R 755 /var/www/chat-system
sudo chmod 600 /var/www/chat-system/.env
```

### 问题4: 数据库文件丢失
**解决方案**:
```bash
# 检查数据库文件
ls -la /var/www/chat-system/db.json

# 如果丢失，从备份恢复
sudo cp /path/to/backup/db.json /var/www/chat-system/
sudo chown www-data:www-data /var/www/chat-system/db.json
```

---

## 📞 技术支持

如遇到问题，请检查：
1. 服务器日志：`/var/log/chat-system/stdout.log`
2. 错误日志：`/var/log/chat-system/stderr.log`
3. Nginx 日志：`/var/log/nginx/error.log`
4. 系统日志：`sudo journalctl -u chat-system`

---

## ✅ 上线确认

完成以上所有检查项后，您的聊天系统就可以安全上线了！

**上线时间**: _______________
**上线人员**: _______________
**备注**: _______________

---

**检查清单版本**: v1.0
**最后更新**: 2026-02-05