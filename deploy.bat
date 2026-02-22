@echo off
REM 聊天系统部署脚本 - Windows 版本
REM 用于准备部署文件到阿里云服务器

echo ========================================
echo   聊天系统部署准备脚本
echo ========================================
echo.

set /p DOMAIN="请输入您的域名（例如: example.com）: "
set /p SERVER_IP="请输入服务器公网 IP: "

echo.
echo [1/5] 生成安全密钥...
echo.

REM 生成 JWT_SECRET
openssl rand -hex 32 > jwt_secret.txt
set /p JWT_SECRET=<jwt_secret.txt
del jwt_secret.txt

REM 生成 SESSION_SECRET
openssl rand -hex 32 > session_secret.txt
set /p SESSION_SECRET=<session_secret.txt
del session_secret.txt

echo.
echo [2/5] 创建生产环境配置文件...
echo.

if not exist .env.production (
    copy .env.production.example .env.production
    echo 已创建 .env.production 文件
) else (
    echo .env.production 文件已存在
)

REM 替换配置文件中的占位符
powershell -Command "(Get-Content .env.production) -replace '请使用_openssl_rand_hex_32_生成_64位随机密钥', '%JWT_SECRET%' | Set-Content .env.production"
powershell -Command "(Get-Content .env.production) -replace '请使用_openssl_rand_hex_32_生成_64位随机密钥', '%SESSION_SECRET%' | Set-Content .env.production"
powershell -Command "(Get-Content .env.production) -replace '你的阿里云公网IP', '%SERVER_IP%' | Set-Content .env.production"
powershell -Command "(Get-Content .env.production) -replace 'your-domain.com', '%DOMAIN%' | Set-Content .env.production"

echo.
echo [3/5] 设置管理员密码...
echo.
set /p ADMIN_PASS="请输入管理员密码（至少12位，包含大小写字母、数字和特殊字符）: "

REM 替换管理员密码
powershell -Command "(Get-Content .env.production) -replace '请设置_复杂密码_至少12位_包含大小写字母_数字和特殊字符', '%ADMIN_PASS%' | Set-Content .env.production"

echo.
echo [4/5] 准备部署文件...
echo.

REM 创建部署目录
if not exist deploy mkdir deploy
cd deploy

REM 复制必要文件
copy ..\server.js .
copy ..\db.js .
copy ..\payment.js .
copy ..\crypto.js .
copy ..\agent.js .
copy ..\package.json .
copy ..\.env.production .env
copy ..\nginx.conf .
copy ..\chat-system.service .

REM 复制 HTML 文件
copy ..\index.html .
copy ..\login.html .
copy ..\register.html .
copy ..\admin.html .
copy ..\user.html .
copy ..\payment.html .
copy ..\agent.html .
copy ..\chat.html .
copy ..\agent-register.html .
copy ..\agent-dashboard.html .
copy ..\admin-login.html .

echo.
echo [5/5] 创建部署说明文件...
echo.

echo 聊天系统部署说明 > README.txt
echo. >> README.txt
echo 部署步骤: >> README.txt
echo ========= >> README.txt
echo. >> README.txt
echo 1. 使用 SCP 或 SFTP 工具将 deploy 目录中的所有文件上传到服务器 >> README.txt
echo. >> README.txt
echo    例如: scp -r deploy/* root@%SERVER_IP%:/var/www/chat-system/ >> README.txt
echo. >> README.txt
echo. >> README.txt
echo 2. 在服务器上执行以下命令: >> README.txt
echo. >> README.txt
echo    cd /var/www/chat-system >> README.txt
echo    npm install --production >> README.txt
echo    chmod 600 .env >> README.txt
echo    chown -R www-data:www-data /var/www/chat-system >> README.txt
echo. >> README.txt
echo 3. 配置 Nginx: >> README.txt
echo. >> README.txt
echo    sudo cp nginx.conf /etc/nginx/sites-available/chat-system >> README.txt
echo    sudo ln -s /etc/nginx/sites-available/chat-system /etc/nginx/sites-enabled/ >> README.txt
echo    sudo nginx -t >> README.txt
echo    sudo systemctl restart nginx >> README.txt
echo. >> README.txt
echo 4. 配置 Systemd 服务: >> README.txt
echo. >> README.txt
echo    sudo cp chat-system.service /etc/systemd/system/ >> README.txt
echo    sudo systemctl daemon-reload >> README.txt
echo    sudo systemctl enable chat-system >> README.txt
echo    sudo systemctl start chat-system >> README.txt
echo. >> README.txt
echo 5. 验证部署: >> README.txt
echo. >> README.txt
echo    sudo systemctl status chat-system >> README.txt
echo    sudo tail -f /var/log/chat-system/stdout.log >> README.txt
echo. >> README.txt
echo. >> README.txt
echo 配置信息: >> README.txt
echo ========= >> README.txt
echo 域名: %DOMAIN% >> README.txt
echo 服务器 IP: %SERVER_IP% >> README.txt
echo 管理员用户名: admin >> README.txt
echo 管理员密码: %ADMIN_PASS% >> README.txt
echo. >> README.txt
echo 重要提示: >> README.txt
echo ========= >> README.txt
echo 1. 请妥善保管管理员密码 >> README.txt
echo 2. 定期备份数据库文件 db.json >> README.txt
echo 3. 配置 SSL 证书（推荐使用 Let's Encrypt） >> README.txt
echo 4. 配置防火墙，只开放必要端口（80, 443, 22） >> README.txt
echo 5. 定期更新系统和依赖包 >> README.txt

echo.
echo ========================================
echo   部署文件准备完成！
echo ========================================
echo.
echo 部署文件已准备好在 deploy 目录中
echo.
echo 下一步:
echo 1. 查看 deploy\README.txt 了解详细部署步骤
echo 2. 使用 SCP 或 SFTP 工具上传文件到服务器
echo 3. 按照说明在服务器上执行部署命令
echo.
echo 重要提示:
echo - 请妥善保管管理员密码: %ADMIN_PASS%
echo - 请确保服务器已安装 Node.js 18+ 和 Nginx
echo - 请确保服务器防火墙已开放端口 80, 443, 22
echo.
pause