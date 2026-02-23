#!/bin/bash

# ========================================
# 阿里云服务器初始化脚本
# ========================================
# 使用方法: sudo bash server-init.sh
# ========================================

set -e

echo "=========================================="
echo "  临时加密聊天系统 - 服务器初始化"
echo "=========================================="

# 检查是否为 root 用户
if [ "$EUID" -ne 0 ]; then
    echo "请使用 root 用户或 sudo 运行此脚本"
    exit 1
fi

# 更新系统
echo "[1/8] 更新系统软件包..."
apt update && apt upgrade -y

# 安装基础工具
echo "[2/8] 安装基础工具..."
apt install -y curl wget git vim ufw

# 安装 Node.js 20.x
echo "[3/8] 安装 Node.js 20.x..."
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt install -y nodejs

# 验证 Node.js 安装
node --version
npm --version

# 安装 PM2
echo "[4/8] 安装 PM2 进程管理器..."
npm install -g pm2

# 安装 Nginx
echo "[5/8] 安装 Nginx..."
apt install -y nginx

# 配置防火墙
echo "[6/8] 配置防火墙..."
ufw allow 22/tcp      # SSH
ufw allow 80/tcp      # HTTP
ufw allow 443/tcp     # HTTPS
ufw --force enable

# 创建应用目录
echo "[7/8] 创建应用目录..."
mkdir -p /var/www/chat-system
mkdir -p /var/www/chat-system/logs

# 创建日志目录
mkdir -p /var/log/chat-system

# 设置目录权限
chown -R www-data:www-data /var/www/chat-system
chown -R www-data:www-data /var/log/chat-system

# 配置系统参数
echo "[8/8] 优化系统参数..."
cat > /etc/sysctl.d/99-chat-system.conf << EOF
# 网络优化
net.core.somaxconn = 65535
net.ipv4.tcp_max_syn_backlog = 65535
net.ipv4.ip_local_port_range = 1024 65535
net.ipv4.tcp_tw_reuse = 1

# 文件描述符
fs.file-max = 2097152
EOF
sysctl -p /etc/sysctl.d/99-chat-system.conf

# 配置文件描述符限制
cat > /etc/security/limits.d/chat-system.conf << EOF
* soft nofile 65535
* hard nofile 65535
* soft nproc 65535
* hard nproc 65535
EOF

echo ""
echo "=========================================="
echo "  服务器初始化完成！"
echo "=========================================="
echo ""
echo "已安装组件:"
echo "  - Node.js: $(node --version)"
echo "  - NPM: $(npm --version)"
echo "  - PM2: $(pm2 --version)"
echo "  - Nginx: $(nginx -v 2>&1)"
echo ""
echo "下一步:"
echo "  1. 上传项目文件到 /var/www/chat-system"
echo "  2. 复制 .env.production.example 为 .env 并配置"
echo "  3. 运行 npm install 安装依赖"
echo "  4. 配置 Nginx (复制 nginx-production.conf)"
echo "  5. 运行 deploy.sh 部署应用"
echo ""
