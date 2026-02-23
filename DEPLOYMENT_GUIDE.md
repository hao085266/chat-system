# 阿里云服务器部署指南

## 📋 部署前准备

### 1. 服务器要求
- **操作系统**: Ubuntu 20.04 / 22.04 LTS 或 CentOS 7/8
- **配置**: 1核2G内存起步（推荐2核4G）
- **带宽**: 1Mbps起步（推荐3Mbps以上）
- **存储**: 20GB以上

### 2. 需要准备的信息
- 阿里云服务器公网IP
- 域名（可选，推荐用于SSL证书）
- SSH登录密码或密钥

---

## 🚀 第一步：连接服务器

### Windows用户
使用 PuTTY、Xshell 或 Windows Terminal 连接：
```bash
ssh root@你的服务器IP
```

### Mac/Linux用户
```bash
ssh root@你的服务器IP
```

---

## 🔧 第二步：初始化服务器

### 方法一：自动初始化（推荐）

1. 上传初始化脚本到服务器：
```bash
# 在本地执行
scp server-init.sh root@你的服务器IP:/root/
```

2. 在服务器上执行：
```bash
# SSH连接服务器后执行
chmod +x /root/server-init.sh
sudo bash /root/server-init.sh
```

### 方法二：手动初始化

```bash
# 更新系统
apt update && apt upgrade -y

# 安装 Node.js 20.x
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt install -y nodejs

# 安装 PM2
npm install -g pm2

# 安装 Nginx
apt install -y nginx

# 配置防火墙
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

# 创建应用目录
mkdir -p /var/www/chat-system/logs
```

---

## 📁 第三步：上传项目文件

### 方法一：使用 SCP 上传

在本地电脑执行：
```bash
# 打包项目
tar -czvf chat-system.tar.gz --exclude='node_modules' --exclude='.git' --exclude='logs' .

# 上传到服务器
scp chat-system.tar.gz root@你的服务器IP:/var/www/chat-system/
```

在服务器上解压：
```bash
cd /var/www/chat-system
tar -xzvf chat-system.tar.gz
rm chat-system.tar.gz
```

### 方法二：使用 Git 拉取（推荐）

```bash
cd /var/www/chat-system
git clone https://github.com/hao085266/chat-system.git .
```

### 方法三：使用 SFTP 工具

使用 FileZilla、WinSCP 等工具上传整个项目文件夹到 `/var/www/chat-system/`

---

## ⚙️ 第四步：配置环境变量

```bash
cd /var/www/chat-system

# 复制配置模板
cp .env.production.example .env

# 编辑配置文件
nano .env
```

修改以下关键配置：
```bash
# 服务器配置
PORT=3000
NODE_ENV=production

# 安全密钥（必须修改！）
# 使用 openssl rand -hex 32 生成
JWT_SECRET=你生成的64位随机密钥

# 服务器配置
SERVER_IP=你的阿里云公网IP
DOMAIN=你的域名（如果有）

# 管理员账户
ADMIN_USER=admin
ADMIN_PASS=设置一个强密码
```

生成密钥命令：
```bash
openssl rand -hex 32
```

---

## 📦 第五步：安装依赖并启动

```bash
cd /var/www/chat-system

# 安装依赖
npm install --production

# 启动应用
pm2 start ecosystem.config.js --env production

# 保存 PM2 配置
pm2 save

# 设置开机自启
pm2 startup systemd
```

验证启动：
```bash
pm2 status
pm2 logs chat-system
```

---

## 🌐 第六步：配置 Nginx

### 1. 复制 Nginx 配置

```bash
# 复制配置文件
cp /var/www/chat-system/nginx-production.conf /etc/nginx/sites-available/chat-system

# 创建软链接
ln -s /etc/nginx/sites-available/chat-system /etc/nginx/sites-enabled/

# 删除默认配置
rm /etc/nginx/sites-enabled/default
```

### 2. 修改配置中的域名

```bash
nano /etc/nginx/sites-available/chat-system
```

将 `your-domain.com` 替换为你的实际域名或服务器IP。

### 3. 测试并重启 Nginx

```bash
# 测试配置
nginx -t

# 重启 Nginx
systemctl restart nginx
systemctl enable nginx
```

---

## 🔒 第七步：配置 SSL 证书（可选但推荐）

### 使用 Let's Encrypt 免费证书

```bash
# 安装 Certbot
apt install -y certbot python3-certbot-nginx

# 申请证书（替换为你的域名）
certbot --nginx -d your-domain.com -d www.your-domain.com

# 测试自动续期
certbot renew --dry-run
```

### 手动配置证书

如果已有证书，将证书文件放到：
- 证书: `/etc/ssl/certs/your-domain.com.crt`
- 私钥: `/etc/ssl/private/your-domain.com.key`

---

## 🔥 第八步：配置阿里云安全组

在阿里云控制台配置安全组规则：

| 端口 | 协议 | 用途 |
|------|------|------|
| 22 | TCP | SSH |
| 80 | TCP | HTTP |
| 443 | TCP | HTTPS |

### 操作步骤：
1. 登录阿里云控制台
2. 进入 ECS 实例详情
3. 点击「安全组」
4. 点击「配置规则」
5. 添加入方向规则

---

## ✅ 验证部署

### 1. 检查服务状态
```bash
# 检查 Node.js 应用
pm2 status

# 检查 Nginx
systemctl status nginx

# 检查端口
netstat -tlnp | grep -E '80|443|3000'
```

### 2. 访问测试
- 首页: `http://你的域名或IP/`
- 用户中心: `http://你的域名或IP/user`
- 管理后台: `http://你的域名或IP/admin`

### 3. 日志查看
```bash
# 应用日志
pm2 logs chat-system

# Nginx 访问日志
tail -f /var/log/nginx/chat-system-access.log

# Nginx 错误日志
tail -f /var/log/nginx/chat-system-error.log
```

---

## 🔄 日常运维命令

### 应用管理
```bash
# 查看状态
pm2 status

# 重启应用
pm2 restart chat-system

# 停止应用
pm2 stop chat-system

# 查看日志
pm2 logs chat-system

# 监控面板
pm2 monit
```

### Nginx 管理
```bash
# 重启 Nginx
systemctl restart nginx

# 重载配置
systemctl reload nginx

# 查看状态
systemctl status nginx
```

### 更新部署
```bash
cd /var/www/chat-system

# 拉取最新代码
git pull

# 安装依赖
npm install --production

# 重启应用
pm2 restart chat-system
```

---

## 🛠️ 故障排查

### 1. 端口被占用
```bash
# 查看端口占用
netstat -tlnp | grep 3000

# 杀死进程
kill -9 <PID>
```

### 2. 权限问题
```bash
# 修改目录权限
chown -R www-data:www-data /var/www/chat-system
chmod -R 755 /var/www/chat-system
```

### 3. 内存不足
```bash
# 查看内存使用
free -h

# 创建交换分区
fallocate -l 2G /swapfile
chmod 600 /swapfile
mkswap /swapfile
swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
```

### 4. 查看错误日志
```bash
# PM2 错误日志
tail -100 /var/www/chat-system/logs/pm2-error.log

# Nginx 错误日志
tail -100 /var/log/nginx/error.log
```

---

## 📊 性能优化建议

### 1. 开启 Gzip 压缩
已在 Nginx 配置中启用

### 2. 配置 CDN
将静态资源放到阿里云 CDN

### 3. 数据库优化
生产环境建议使用 MongoDB 或 PostgreSQL 替代 LowDB

### 4. 监控告警
使用阿里云云监控服务

---

## 📞 技术支持

如遇问题，请检查：
1. 服务是否正常运行 (`pm2 status`)
2. 端口是否正确监听 (`netstat -tlnp`)
3. 防火墙是否开放 (`ufw status`)
4. 阿里云安全组是否配置
5. 日志中的错误信息

---

*文档更新时间: 2026-02-23*
