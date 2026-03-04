# API Key Rotator

> 自动轮换和管理多个 AI 服务的 API Key 工具

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node](https://img.shields.io/badge/node-%3E%3D18.0.0-brightgreen)](https://nodejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.3-blue)](https://www.typescriptlang.org/)

## 功能特性

- 🔐 **AES-256 加密存储** - 安全存储 API Key
- 🔄 **3 种轮换策略** - 定时、配额、手动
- 🌐 **8 个 AI Provider** - 国外 5 个 + 国内 3 个
- ⚙️ **代理支持** - HTTP/HTTPS 代理
- 🖥️ **15+ CLI 命令** - 完整的命令行工具
- 📊 **守护进程** - 后台自动轮换
- 💾 **环境变量导出** - 支持 7 种格式
- 🔄 **自动同步** - 切换后自动同步到 Claude Code settings.json
- ✅ **跨平台** - macOS、Windows、Linux

## 支持的 AI 服务商

### 国外服务 (5个)

| 服务商 | 默认模型 | 免费配额 |
|--------|----------|----------|
| **Anthropic** (Claude) | claude-3-5-sonnet | 1M tokens |
| **OpenAI** (GPT) | gpt-4o | 10K requests |
| **Google** (Gemini) | gemini-2.0-flash-exp | 1500 requests |
| **Cohere** | command-r-plus-08-2024 | 1M tokens |
| **Mistral AI** | mistral-large-latest | 1M tokens |

### 国内服务 (3个)

| 服务商 | 默认模型 | 配额 |
|--------|----------|------|
| **智谱 AI** (Zhipu) | glm-4.7 | 1M tokens |
| **Moonshot AI** (Kimi) | moonshot-v1-8k | 1M tokens |
| **MiniMax** | abab5.5-chat | 1M tokens |

## 安装

### 从 npm 安装

```bash
npm install -g @claude-code/api-key-rotator
```

### 从源码安装

```bash
git clone <repository>
cd api-key-rotator
npm install
npm run build
npm link
```

## 快速开始

### 1. 初始化配置

```bash
api-key-rotator init
```

### 2. 添加 API Key

```bash
# 添加国内 AI 服务
api-key-rotator add zhipu
api-key-rotator add moonshot
api-key-rotator add minimax

# 添加国外 AI 服务 (可能需要代理)
api-key-rotator add anthropic
api-key-rotator add openai
```

### 3. 配置代理 (访问国外 API)

```bash
api-key-rotator proxy --set http://127.0.0.1:7890
```

### 4. 查看状态

```bash
api-key-rotator status
```

### 5. 手动轮换

```bash
api-key-rotator rotate zhipu
```

## CLI 命令

### 基础命令

| 命令 | 说明 |
|------|------|
| `init` | 初始化配置 |
| `status` | 查看所有状态 |
| `providers` | 列出可用 Provider |
| `interactive` | 交互模式 |

### Key 管理

| 命令 | 说明 |
|------|------|
| `add <provider>` | 添加 API Key |
| `remove <provider> <id>` | 删除 Key |
| `list <provider>` | 列出所有 Keys |
| `validate <provider>` | 验证 Key |

### 轮换操作

| 命令 | 说明 |
|------|------|
| `rotate <provider>` | 手动轮换 Key（自动同步到 settings.json） |
| `config <provider>` | 配置轮换策略 |
| `daemon` | 启动守护进程 |
| `usage <provider>` | 查看使用量 |
| `sync <provider>` | 手动同步到 Claude Code settings.json |

### 导出操作

| 命令 | 说明 |
|------|------|
| `export <provider>` | 导出单个环境变量 |
| `env [providers...]` | 批量导出 |

### 配置

| 命令 | 说明 |
|------|------|
| `proxy` | 代理配置 |

## 轮换策略

### 1. 手动轮换 (manual)

```bash
api-key-rotator config zhipu -s manual
```

### 2. 配额轮换 (quota)

达到配额阈值时自动轮换：

```bash
api-key-rotator config openai -s quota -t 0.9
```

### 3. 定时轮换 (schedule)

按 cron 表达式定时轮换：

```bash
# 每天午夜轮换
api-key-rotator config google -s schedule -c "0 0 * * *"

# 每小时轮换
api-key-rotator config anthropic -s schedule -c "0 * * * *"
```

## 代理配置

支持 HTTP/HTTPS 代理访问国外 API：

```bash
# 设置代理
api-key-rotator proxy --set http://127.0.0.1:7890

# 测试代理连接
api-key-rotator proxy --test

# 查看当前代理配置
api-key-rotator proxy

# 清除代理
api-key-rotator proxy --clear
```

## 环境变量导出

### 导出单个 Provider

```bash
# Bash 格式 (默认)
api-key-rotator export zhipu

# 指定格式
api-key-rotator export zhipu --format zsh

# 输出到文件
api-key-rotator export zhipu --output ~/.zhipu-key
```

### 批量导出

```bash
# 导出所有 providers
api-key-rotator env

# 导出指定 providers
api-key-rotator env zhipu moonshot

# 导出到 .env 文件
api-key-rotator env --output ~/.env

# 追加模式
api-key-rotator env --output ~/.env --append

# 查看配置说明
api-key-rotator env --setup --format zsh
```

### 支持的导出格式

- `env` - .env 文件格式
- `bash` - Bash shell 脚本
- `zsh` - Zsh shell 脚本
- `fish` - Fish shell 脚本
- `json` - JSON 格式
- `powershell` - PowerShell 脚本
- `cmd` - Windows CMD 批处理

## 守护进程

### 前台运行

```bash
# 每 60 秒检查一次
api-key-rotator daemon -i 60

# 指定日志级别
api-key-rotator daemon -i 60 -l debug

# 只监控指定 providers
api-key-rotator daemon -i 60 -p zhipu,moonshot
```

### 后台运行 (Unix/Linux/macOS)

```bash
# 启动后台守护进程
api-key-rotator daemon -d -i 60

# 查看日志
tail -f ~/.api-key-rotator/daemon.log
```

### 健康检查

```bash
# 执行健康检查
api-key-rotator daemon --health-check

# 显示使用统计
api-key-rotator daemon --health-check
```

### 单次检查

```bash
# 运行一次检查并退出
api-key-rotator daemon --once

# 检查指定 providers
api-key-rotator daemon --once -p zhipu,moonshot
```

## 自动同步到 Claude Code

当使用 `rotate` 命令切换 API key 时，工具会自动同步到 Claude Code 的 `settings.json` 文件。

### 支持的提供商

| Provider | settings.json 环境变量 |
|----------|------------------------|
| zhipu | `ANTHROPIC_AUTH_TOKEN` |
| moonshot | `ANTHROPIC_AUTH_TOKEN` |
| minimax | `ANTHROPIC_AUTH_TOKEN` |
| anthropic | `ANTHROPIC_AUTH_TOKEN` |
| openai | `OPENAI_API_KEY` |
| google | `GOOGLE_API_KEY` |

### 使用方式

```bash
# 切换 API key（自动同步到 settings.json）
api-key-rotator rotate zhipu

# 输出示例：
# ✓ Rotation successful
#   Previous: zhipu-xxx
#   New: zhipu-yyy
#   Synced to settings.json (ANTHROPIC_AUTH_TOKEN)
```

### 手动同步

如果需要手动同步当前 key 到 settings.json：

```bash
api-key-rotator sync zhipu

# 指定自定义路径
api-key-rotator sync zhipu --path "C:\Users\YourName\.claude\settings.json"
```

⚠️ **注意**: 同步后需要重启 Claude Code 才能生效。

## 环境变量映射

| Provider | 环境变量 |
|----------|----------|
| anthropic | `ANTHROPIC_API_KEY` |
| openai | `OPENAI_API_KEY` |
| google | `GOOGLE_API_KEY` |
| cohere | `COHERE_API_KEY` |
| mistral | `MISTRAL_API_KEY` |
| zhipu | `ZHIPU_API_KEY` |
| moonshot | `MOONSHOT_API_KEY` |
| minimax | `MINIMAX_API_KEY` |

## 配置文件

配置自动存储在系统配置目录：

- **macOS**: `~/Library/Application Support/api-key-rotator/`
- **Windows**: `%APPDATA%/api-key-rotator/`
- **Linux**: `~/.config/api-key-rotator/`

### 配置示例

```json
{
  "version": "1.0.0",
  "providers": {
    "zhipu": {
      "keys": [
        {
          "id": "zhipu-1234567890",
          "priority": 0,
          "quota": {
            "max": 1000000,
            "used": 45000
          },
          "createdAt": "2026-03-03T00:00:00.000Z"
        }
      ],
      "strategy": "quota",
      "currentKeyId": "zhipu-1234567890"
    }
  },
  "rotation": {
    "zhipu": {
      "strategy": "quota",
      "threshold": 0.9
    }
  },
  "global": {
    "checkInterval": 300,
    "logLevel": "info",
    "proxy": "http://127.0.0.1:7890"
  }
}
```

## 开发

### 安装依赖

```bash
npm install
```

### 构建

```bash
npm run build
```

### 开发模式

```bash
npm run dev
```

### 测试

```bash
npm test
```

### 代码检查

```bash
npm run lint
npm run format
```

## 安全

- ✅ API Key 使用 **AES-256-GCM** 加密存储
- ✅ 配置文件权限设置为 **仅所有者可读写**
- ✅ Key 遮码显示，避免泄露
- ✅ 支持 HTTP 代理认证

## 故障排除

### daemon 模式在 Windows 上无法后台运行

Windows 不支持 Unix 风格的后台守护进程。请使用前台模式：

```bash
api-key-rotator daemon -i 60
```

### 代理连接失败

检查代理 URL 格式是否正确：

```bash
# 正确格式
http://proxy.example.com:8080
https://proxy.example.com:8443

# 带认证
http://username:password@proxy.example.com:8080
```

### Key 验证失败

确保：
1. API Key 正确无误
2. 网络连接正常（国内服务）或代理配置正确（国外服务）
3. API Key 有足够的配额

## 许可证

MIT License - 详见 LICENSE 文件

## 贡献

欢迎提交 Issue 和 Pull Request！

## 更新日志

### v0.1.1 (2026-03-03)

- ✅ Bug Fix: 添加 `loadFromStorage()` 调用修复 API Key 无法正确加载的问题
- ✅ 优化: status/list/rotate/daemon 命令现在正确读取存储的 Key
- ✅ 优化: add 命令在添加前先加载已有 Keys 避免覆盖

### v0.1.0 (2026-03-03)

- ✅ 初始版本发布
- ✅ 支持 8 个 AI Provider
- ✅ 3 种轮换策略
- ✅ 守护进程模式
- ✅ 代理支持
- ✅ 环境变量导出
