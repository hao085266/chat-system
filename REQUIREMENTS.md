# 临时加密聊天系统 - 详细需求文档

## 1. 项目概述

### 1.1 项目名称
临时加密聊天系统 (Chat System v2.0.0)

### 1.2 项目简介
这是一个基于 Node.js + Express.js 构建的临时加密聊天系统，提供安全、私密、便捷的即时通讯服务。系统采用端到端加密技术，支持临时聊天链接的创建、分享和自动销毁功能。

### 1.3 主要目的
- 提供安全私密的临时聊天服务
- 保护用户隐私，聊天记录自动销毁
- 支持多级代理分销体系
- 提供灵活的套餐购买和支付系统

---

## 2. 技术架构

### 2.1 后端技术栈
| 技术 | 版本/说明 |
|------|----------|
| Node.js | 运行环境 |
| Express.js | Web框架 |
| Socket.IO | 实时通信 |
| LowDB | JSON文件数据库 |
| JWT | 身份认证 |
| bcryptjs | 密码加密 |
| Helmet | 安全中间件 |
| CORS | 跨域支持 |
| express-rate-limit | 请求限流 |
| express-validator | 输入验证 |

### 2.2 前端技术栈
| 技术 | 说明 |
|------|------|
| HTML5 | 页面结构 |
| CSS3 | 样式设计（渐变、动画、响应式） |
| JavaScript (ES6+) | 交互逻辑 |
| Socket.IO Client | 实时通信 |
| QRCode.js | 二维码生成 |

### 2.3 加密技术
- **算法**: AES-256-CBC
- **密钥生成**: 基于用户密码派生
- **端到端加密**: 消息在发送前加密，接收后解密
- **房间密钥**: 每个聊天室独立密钥

---

## 3. UI设计规范

### 3.1 设计风格
- **主题**: 现代简约风格
- **主色调**: 紫蓝渐变 (#667eea → #764ba2)
- **背景**: 渐变背景 + 毛玻璃效果 (backdrop-filter: blur)
- **圆角**: 大圆角设计 (12px-24px)
- **阴影**: 多层次阴影效果
- **动画**: 淡入淡出、滑动、脉冲等动画

### 3.2 响应式设计
- 支持桌面端和移动端
- 断点: 480px, 768px
- 移动端优化布局

### 3.3 页面列表

| 页面 | 文件 | 功能描述 |
|------|------|----------|
| 首页/登录 | index.html | 用户登录入口 |
| 注册 | register.html | 用户注册 |
| 用户中心 | user.html | 用户仪表盘、链接管理、订单管理、购买链接 |
| 聊天室 | chat.html | 实时加密聊天界面 |
| 支付 | payment.html | 订单支付页面 |
| 管理员登录 | admin-login.html | 管理员登录入口 |
| 管理后台 | admin.html | 系统管理控制台 |
| 代理登录/注册 | agent.html | 代理人入口 |
| 代理仪表盘 | agent-dashboard.html | 代理人管理中心 |

---

## 4. 功能模块设计

### 4.1 用户系统

#### 4.1.1 用户注册
- 用户名要求: 3-20个字符
- 密码要求: 至少6个字符
- 新用户赠送15分钟免费体验
- 请求限流: 15分钟内最多10次注册尝试

#### 4.1.2 用户登录
- 用户名 + 密码登录
- JWT Token认证 (24小时有效期)
- Cookie + Header双重Token支持
- 请求限流: 15分钟内最多10次登录尝试

#### 4.1.3 用户角色
- **普通用户 (user)**: 使用聊天服务
- **管理员 (admin)**: 系统管理
- **代理人 (agent)**: 推广分销

### 4.2 聊天系统

#### 4.2.1 聊天链接
- 唯一链接ID (UUID)
- 有效期计时 (分钟级)
- 链接状态: active / expired
- 支持续费延长

#### 4.2.2 实时聊天功能
- Socket.IO 实时通信
- 消息端到端加密
- 支持文字消息
- 支持图片发送 (最大5MB)
- 消息时间戳显示
- 系统消息通知

#### 4.2.3 聊天界面功能
- 倒计时显示 (正常/警告/紧急状态)
- 链接分享 (复制链接 + 二维码)
- 续费弹窗
- 连接状态指示
- 消息自动滚动

### 4.3 套餐系统

#### 4.3.1 默认套餐
| 套餐ID | 名称 | 时长 | 价格 |
|--------|------|------|------|
| pkg_30min | 30分钟标准 | 30分钟 | ¥5.00 |
| pkg_1hour | 1小时畅聊 | 60分钟 | ¥8.00 |
| pkg_1day | 1天不限 | 1440分钟 | ¥15.00 |

#### 4.3.2 套餐管理
- 管理员可增删改套餐
- 套餐属性: 名称、时长、价格、描述、状态、排序
- 套餐启用/禁用功能

### 4.4 订单系统

#### 4.4.1 订单创建
- 选择套餐生成订单
- 订单状态: pending / paid
- 支持续费订单

#### 4.4.2 支付流程
- 微信/支付宝二维码支付
- 管理员手动确认收款
- 支付成功自动生成聊天链接

#### 4.4.3 订单信息
- 订单编号
- 用户名
- 套餐信息
- 支付金额
- 创建时间
- 支付状态

### 4.5 代理分销系统

#### 4.5.1 代理等级
| 等级 | 佣金率 | 折扣率 | 升级条件 |
|------|--------|--------|----------|
| Level 1 | 15% | 10% | 默认 |
| Level 2 | 10% | 15% | 累计200元 |
| Level 3 | 5% | 20% | 更高级别 |

#### 4.5.2 代理功能
- 代理注册 (需管理员审核)
- 推广链接生成
- 佣金计算与提现
- 多级分销 (3级)
- 代理专属折扣

#### 4.5.3 提现规则
- 最低提现金额: ¥100
- 提现状态: pending / approved / rejected

### 4.6 管理后台

#### 4.6.1 控制台
- 系统概览统计
  - 总用户数
  - 总订单数
  - 代理人数
  - 总收入
- 最近活动记录

#### 4.6.2 用户管理
- 用户列表查看
- 用户编辑
- 用户删除

#### 4.6.3 订单管理
- 订单列表
- 确认收款
- 查看链接
- 删除订单

#### 4.6.4 套餐管理
- 套餐列表
- 新增套餐
- 编辑套餐
- 删除套餐

#### 4.6.5 代理人管理
- 代理人列表
- 状态审核
- 提现审批

#### 4.6.6 系统监控
- 服务器状态
- 运行端口
- 运行时间
- 系统日志

---

## 5. API接口设计

### 5.1 认证接口

```
POST /api/login          - 用户登录
POST /api/register       - 用户注册
POST /api/admin/login    - 管理员登录
```

### 5.2 用户接口

```
GET  /api/links          - 获取用户链接列表
GET  /api/links/:id      - 获取链接详情
GET  /api/links/:id/status - 获取链接状态
GET  /api/orders         - 获取用户订单
POST /api/orders         - 创建订单
POST /api/orders/:id/confirm - 确认订单
```

### 5.3 套餐接口

```
GET  /api/packages       - 获取套餐列表
```

### 5.4 管理员接口

```
GET  /api/admin/stats    - 获取系统统计
GET  /api/admin/users    - 获取用户列表
DELETE /api/admin/users/:id - 删除用户
GET  /api/admin/orders   - 获取订单列表
POST /api/admin/orders/:id/confirm - 确认收款
DELETE /api/admin/orders/:id - 删除订单
GET  /api/admin/packages - 获取套餐列表
POST /api/admin/packages - 创建套餐
PUT  /api/admin/packages/:id - 更新套餐
DELETE /api/admin/packages/:id - 删除套餐
```

### 5.5 代理接口

```
POST /api/agent/register - 代理注册
POST /api/agent/login    - 代理登录
GET  /api/agent/dashboard - 代理仪表盘数据
POST /api/agent/withdraw - 申请提现
```

### 5.6 Socket.IO事件

```
Client → Server:
- join-room        - 加入聊天室
- send-message     - 发送消息

Server → Client:
- user-joined      - 用户加入通知
- receive-message  - 接收消息
```

---

## 6. 安全特性

### 6.1 认证安全
- JWT Token认证
- bcrypt密码哈希 (10轮salt)
- Token 24小时过期
- HttpOnly Cookie

### 6.2 请求安全
- Helmet安全头
- CORS跨域限制
- 请求限流保护
- 输入验证 (express-validator)

### 6.3 数据安全
- AES-256-CBC端到端加密
- 敏感文件排除 (.gitignore)
- 环境变量配置

### 6.4 限流策略
| 类型 | 时间窗口 | 最大请求数 |
|------|----------|-----------|
| 通用 | 15分钟 | 100次 |
| 登录 | 15分钟 | 10次 |
| 注册 | 15分钟 | 10次 |

---

## 7. 数据库设计 (LowDB JSON)

### 7.1 数据结构

```javascript
{
  users: [],        // 用户表
  messages: [],     // 消息表
  orders: [],       // 订单表
  links: [],        // 聊天链接表
  agents: [],       // 代理人表
  commissions: [],  // 佣金记录表
  withdrawals: [],  // 提现记录表
  packages: []      // 套餐表
}
```

### 7.2 用户表 (users)
```javascript
{
  id: String,           // UUID
  username: String,     // 用户名
  password: String,     // bcrypt哈希密码
  role: String,         // 角色: user/admin
  createdAt: String     // 创建时间 (ISO 8601)
}
```

### 7.3 订单表 (orders)
```javascript
{
  id: String,           // 订单ID
  userId: String,       // 用户ID
  userUsername: String, // 用户名
  packageId: String,    // 套餐ID
  duration: Number,     // 时长(分钟)
  amount: Number,       // 实付金额
  originalAmount: Number, // 原价
  agentDiscount: Number,  // 代理折扣
  isAgentOrder: Boolean,  // 是否代理订单
  agentId: String,        // 代理ID
  status: String,         // pending/paid
  linkId: String,         // 关联链接ID
  isRenewal: Boolean,     // 是否续费
  renewLinkId: String,    // 续费链接ID
  createdAt: String       // 创建时间
}
```

### 7.4 链接表 (links)
```javascript
{
  id: String,           // 链接ID (UUID)
  userId: String,       // 所属用户ID
  duration: Number,     // 有效时长(分钟)
  createdAt: String,    // 创建时间
  status: String,       // active/expired
  type: String,         // free_trial/purchased
  maxUses: Number,      // 最大使用次数
  usageCount: Number    // 已使用次数
}
```

### 7.5 代理人表 (agents)
```javascript
{
  id: String,           // 代理ID
  userId: String,       // 关联用户ID
  username: String,     // 用户名
  contact: String,      // 联系方式
  referralCode: String, // 推荐码
  parentId: String,     // 上级代理ID
  level: Number,        // 代理等级
  status: String,       // pending/active/rejected
  balance: Number,      // 可用余额
  totalEarnings: Number, // 累计收益
  createdAt: String     // 创建时间
}
```

### 7.6 套餐表 (packages)
```javascript
{
  id: String,           // 套餐ID
  name: String,         // 套餐名称
  duration: Number,     // 时长(分钟)
  price: Number,        // 价格
  description: String,  // 描述
  isActive: Boolean,    // 是否启用
  sortOrder: Number     // 排序
}
```

---

## 8. 部署配置

### 8.1 环境变量
```bash
PORT=3000
NODE_ENV=production
JWT_SECRET=your-secret-key
DOMAIN=https://your-domain.com
```

### 8.2 生产环境要求
- Node.js 14+
- 内存: 512MB+
- 存储: 1GB+

### 8.3 启动命令
```bash
npm install     # 安装依赖
npm start       # 启动服务
```

---

## 9. 文件结构

```
chat-system/
├── server.js           # 主服务器文件
├── db.js               # 数据库配置
├── crypto.js           # 加密模块
├── agent.js            # 代理系统
├── payment.js          # 支付模块
├── package.json        # 项目配置
├── index.html          # 登录页
├── register.html       # 注册页
├── user.html           # 用户中心
├── chat.html           # 聊天页面
├── payment.html        # 支付页面
├── admin.html          # 管理后台
├── admin-login.html    # 管理员登录
├── agent.html          # 代理入口
├── agent-dashboard.html # 代理仪表盘
├── db.json             # 数据库文件
└── .env                # 环境变量
```

---

## 10. 版本信息

- **当前版本**: 2.0.0
- **更新日期**: 2024年
- **开发状态**: 生产可用

---

*文档生成时间: 2026-02-23*
