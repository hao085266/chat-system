#!/bin/bash

# ========================================
# 应用部署脚本
# ========================================
# 使用方法: bash deploy.sh
# ========================================

set -e

APP_DIR="/var/www/chat-system"
APP_NAME="chat-system"

echo "=========================================="
echo "  临时加密聊天系统 - 部署脚本"
echo "=========================================="

# 进入应用目录
cd $APP_DIR

# 检查 .env 文件
if [ ! -f ".env" ]; then
    echo "错误: 未找到 .env 配置文件"
    echo "请复制 .env.production.example 为 .env 并配置"
    exit 1
fi

# 安装依赖
echo "[1/5] 安装项目依赖..."
npm install --production

# 创建日志目录
echo "[2/5] 创建日志目录..."
mkdir -p logs

# 停止旧进程
echo "[3/5] 停止旧进程..."
pm2 stop $APP_NAME 2>/dev/null || true
pm2 delete $APP_NAME 2>/dev/null || true

# 启动应用
echo "[4/5] 启动应用..."
pm2 start ecosystem.config.js --env production

# 保存 PM2 配置
pm2 save

# 设置开机自启
echo "[5/5] 配置开机自启..."
pm2 startup systemd -u root --hp /root

# 显示状态
echo ""
echo "=========================================="
echo "  部署完成！"
echo "=========================================="
echo ""
pm2 status
echo ""
echo "应用日志: pm2 logs $APP_NAME"
echo "错误日志: tail -f logs/pm2-error.log"
echo "输出日志: tail -f logs/pm2-out.log"
echo ""
