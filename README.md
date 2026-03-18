# RouteLink

路由链接管理平台

## 项目结构

```
routelink/
├── main.go                    # Go 后端入口
├── go.mod, go.sum             # Go 依赖
├── .env, .env.example         # 环境变量配置
├── frontend/                  # React 前端
│   ├── package.json           # pnpm 依赖
│   ├── vite.config.ts         # Vite 配置
│   ├── tailwind.config.js     # Tailwind + DaisyUI
│   ├── tsconfig.json          # TypeScript 配置
│   └── src/
│       ├── main.tsx           # React 入口
│       ├── App.tsx            # 路由配置
│       ├── index.css          # Tailwind 导入
│       ├── components/        # 共享组件
│       └── pages/             # 页面组件
├── handlers/                  # HTTP 处理器 (Controller)
├── services/                  # 业务逻辑层 (Service)
├── internal/
│   ├── database/              # 数据库连接 (SQLite + XORM)
│   └── repository/            # 数据模型 + DAO
└── middleware/                # Gin 中间件
    ├── cors.go                # 跨域中间件
    ├── auth.go                # 认证中间件
    └── logging.go             # 日志中间件
```

## 技术栈

- **后端**: Go + Gin + SQLite + XORM + urfave/cli
- **前端**: React + TypeScript + Vite + TailwindCSS + DaisyUI
- **部署**: 前端通过 Go embed 嵌入二进制

## 开发指南

### 后端开发

```bash
# 安装依赖
go mod tidy

# 运行开发服务器
go run main.go --admin-key=your-key --debug

# 构建
CGO_ENABLED=0 go build -o routelink .
```

### 前端开发

```bash
cd frontend

# 安装依赖
pnpm install

# 开发服务器
pnpm dev

# 构建
pnpm build
```

### 完整构建

```bash
# 1. 构建前端
cd frontend
pnpm install
pnpm build
cd ..

# 2. 构建后端（包含嵌入的前端资源）
go mod tidy
CGO_ENABLED=0 go build -o routelink .

# 3. 运行
./routelink --admin-key=your-secret-key
```

## TODO

- [ ] 定义数据模型 (internal/repository/)
- [ ] 实现业务服务 (services/)
- [ ] 实现 HTTP 处理器 (handlers/)
- [ ] 配置 API 路由 (main.go)
- [ ] 开发前端页面 (frontend/src/pages/)
