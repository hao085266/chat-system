#!/bin/bash

# 聊天系统部署脚本
# 用于自动化部署到阿里云服务器

set -e

echo "========================================"
echo "  聊天系统自动化部署脚本"
echo "========================================"
echo ""

# 颜色定义
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# 检查是否为 root 用户
if [ "$EUID" -ne 0 ]; then 
    echo -e "${RED}错误: 请使用 root 用户或 sudo 运行此脚本${NC}"
    exit 1
fi

# 获取用户输入
read -p "请输入您的域名（例如: example.com）: " DOMAIN
read -p "请输入您的邮箱（用于 SSL 证书）: " EMAIL
read -p "请输入服务器公网 IP: " SERVER_IP

# 配置变量
APP_DIR="/var/www/chat-system"
SERVICE_NAME="chat-system"
NGINX_CONF="/etc/nginx/sites-available/$SERVICE_NAME"
SYSTEMD_SERVICE="/etc/systemd/system/$SERVICE_NAME.service"

echo ""
echo -e "${GREEN}开始部署...${NC}"
echo ""

# 1. 更新系统
echo -e "${YELLOW}[1/10] 更新系统...${NC}"
apt update && apt upgrade -y

# 2. 安装 Node.js
echo -e "${YELLOW}[2/10] 安装 Node.js...${NC}"
if ! command -v node &> /dev/null; then
    curl -fsSL https://deb.nodesource.com/setup_18.x | bash -
    apt install -y nodejs
    echo -e "${GREEN}Node.js 安装成功: $(node --version)${NC}"
else
    echo -e "${GREEN}Node.js 已安装: $(node --version)${NC}"
fi

# 3. 安装 Nginx
echo -e "${YELLOW}[3/10] 安装 Nginx...${NC}"
if ! command -v nginx &> /dev/null; then
    apt install -y nginx
    echo -e "${GREEN}Nginx 安装成功${NC}"
else
    echo -e "${GREEN}Nginx 已安装${NC}"
fi

# 4. 安装 PM2
echo -e "${YELLOW}[4/10] 安装 PM2...${NC}"
if ! command -v pm2 &> /dev/null; then
    npm install -g pm2
    echo -e "${GREEN}PM2 安装成功${NC}"
else
    echo -e "${GREEN}PM2 已安装${NC}"
fi

# 5. 配置防火墙
echo -e "${YELLOW}[5/10] 配置防火墙...${NC}"
ufw allow 22/tcp    # SSH
ufw allow 80/tcp    # HTTP
ufw allow 443/tcp   # HTTPS
ufw --force enable
echo -e "${GREEN}防火墙配置完成${NC}"

# 6. 创建应用目录
echo -e "${YELLOW}[6/10] 创建应用目录...${NC}"
mkdir -p $APP_DIR
mkdir -p $APP_DIR/logs
mkdir -p /var/log/$SERVICE_NAME
useradd -r -s /bin/false www-data || true
chown -R www-data:www-data $APP_DIR
chown -R www-data:www-data /var/log/$SERVICE_NAME
echo -e "${GREEN}应用目录创建完成${NC}"

# 7. 上传应用文件
echo -e "${YELLOW}[7/10] 上传应用文件...${NC}"
echo -e "${YELLOW}请手动上传项目文件到 $APP_DIR${NC}"
echo -e "${YELLOW}使用以下命令:${NC}"
echo -e "  scp -r ./* root@$SERVER_IP:$APP_DIR/"
echo ""
read -p "文件上传完成后按 Enter 继续..."

# 8. 安装依赖
echo -e "${YELLOW}[8/10] 安装依赖...${NC}"
cd $APP_DIR
sudo -u www-data npm install --production
echo -e "${GREEN}依赖安装完成${NC}"

# 9. 配置环境变量
echo -e "${YELLOW}[9/10] 配置环境变量...${NC}"
if [ ! -f "$APP_DIR/.env" ]; then
    cp $APP_DIR/.env.production.example $APP_DIR/.env
    
    # 生成随机密钥
    JWT_SECRET=$(openssl rand -hex 32)
    SESSION_SECRET=$(openssl rand -hex 32)
    
    # 更新 .env 文件
    sed -i "s/请使用_openssl_rand_hex_32_生成_64位随机密钥/$JWT_SECRET/g" $APP_DIR/.env
    sed -i "s/请使用_openssl_rand_hex_32_生成_64位随机密钥/$SESSION_SECRET/g" $APP_DIR/.env
    sed -i "s/你的阿里云公网IP/$SERVER_IP/g" $APP_DIR/.env
    sed -i "s/your-domain.com/$DOMAIN/g" $APP_DIR/.env
    
    echo -e "${YELLOW}请设置管理员密码:${NC}"
    read -sp "管理员密码: " ADMIN_PASS
    echo ""
    sed -i "s/请设置_复杂密码_至少12位_包含大小写字母_数字和特殊字符/$ADMIN_PASS/g" $APP_DIR/.env
    
    chmod 600 $APP_DIR/.env
    chown www-data:www-data $APP_DIR/.env
    echo -e "${GREEN}环境变量配置完成${NC}"
else
    echo -e "${GREEN}环境变量文件已存在${NC}"
fi

# 10. 配置 SSL 证书
echo -e "${YELLOW}[10/10] 配置 SSL 证书...${NC}"
if [ -n "$DOMAIN" ] && [ "$DOMAIN" != "your-domain.com" ]; then
    # 安装 Certbot
    apt install -y certbot python3-certbot-nginx
    
    # 获取 SSL 证书
    certbot --nginx -d $DOMAIN --non-interactive --agree-tos --email $EMAIL
    
    # 配置 Nginx
    cat > $NGINX_CONF << EOF
server {
    listen 80;
    server_name $DOMAIN;

    return 301 https://\$host\$request_uri;
}

server {
    listen 443 ssl http2;
    server_name $DOMAIN;

    ssl_certificate /etc/letsencrypt/live/$DOMAIN/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/$DOMAIN/privkey.pem;
    ssl_session_timeout 1d;
    ssl_session_cache shared:SSL:50m;
    ssl_session_tickets off;

    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384;
    ssl_prefer_server_ciphers off;
    add_header Strict-Transport-Security "max-age=63072000" always;

    ssl_trusted_certificate /etc/letsencrypt/live/$DOMAIN/chain.pem;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_connect_timeout 60s;
        proxy_read_timeout 86400s;
        proxy_send_timeout 60s;
    }

    location /socket.io/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_connect_timeout 60s;
        proxy_read_timeout 86400s;
        proxy_send_timeout 60s;
    }
}
EOF
    
    # 创建软链接
    ln -sf $NGINX_CONF /etc/nginx/sites-enabled/
    
    # 测试 Nginx 配置
    nginx -t
    
    # 重启 Nginx
    systemctl restart nginx
    
    echo -e "${GREEN}SSL 证书配置完成${NC}"
else
    echo -e "${YELLOW}跳过 SSL 配置（未提供域名）${NC}"
fi

# 配置 Systemd 服务
echo ""
echo -e "${YELLOW}配置 Systemd 服务...${NC}"
cat > $SYSTEMD_SERVICE << EOF
[Unit]
Description=Chat System Service
After=network.target

[Service]
Type=simple
User=www-data
Group=www-data
WorkingDirectory=$APP_DIR
ExecStart=/usr/bin/node server.js
Restart=always
RestartSec=10
Environment=NODE_ENV=production
EnvironmentFile=$APP_DIR/.env

StandardOutput=append:/var/log/$SERVICE_NAME/stdout.log
StandardError=append:/var/log/$SERVICE_NAME/stderr.log

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable $SERVICE_NAME
systemctl start $SERVICE_NAME

echo -e "${GREEN}Systemd 服务配置完成${NC}"

# 配置日志轮转
echo -e "${YELLOW}配置日志轮转...${NC}"
cat > /etc/logrotate.d/$SERVICE_NAME << EOF
/var/log/$SERVICE_NAME/*.log {
    daily
    rotate 7
    compress
    delaycompress
    missingok
    notifempty
    create 0640 www-data www-data
    sharedscripts
    postrotate
        systemctl reload $SERVICE_NAME
    endscript
}
EOF

echo -e "${GREEN}日志轮转配置完成${NC}"

# 验证部署
echo ""
echo "========================================"
echo "  验证部署"
echo "========================================"
echo ""

# 检查服务状态
echo -e "${YELLOW}检查服务状态...${NC}"
systemctl status $SERVICE_NAME --no-pager
systemctl status nginx --no-pager

# 检查端口监听
echo -e "${YELLOW}检查端口监听...${NC}"
netstat -tlnp | grep -E ':(3000|80|443)'

# 测试访问
if [ -n "$DOMAIN" ] && [ "$DOMAIN" != "your-domain.com" ]; then
    echo -e "${YELLOW}测试访问...${NC}"
    curl -I http://$DOMAIN
    curl -I https://$DOMAIN
fi

# 完成
echo ""
echo "========================================"
echo -e "${GREEN}  部署完成！${NC}"
echo "========================================"
echo ""
echo "应用目录: $APP_DIR"
echo "服务名称: $SERVICE_NAME"
echo "访问地址: https://$DOMAIN"
echo ""
echo "常用命令:"
echo "  查看服务状态: sudo systemctl status $SERVICE_NAME"
echo "  重启服务: sudo systemctl restart $SERVICE_NAME"
echo "  查看日志: sudo tail -f /var/log/$SERVICE_NAME/stdout.log"
echo "  重启 Nginx: sudo systemctl restart nginx"
echo ""
echo -e "${YELLOW}请确保完成以下操作:${NC}"
echo "  1. 修改管理员密码"
echo "  2. 配置支付接口（如需要）"
echo "  3. 设置数据库备份"
echo "  4. 配置监控和告警"
echo ""