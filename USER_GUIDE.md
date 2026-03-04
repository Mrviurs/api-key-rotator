# API Key 轮换工具 - 使用说明书

> 专为 AI 开发者和爱好者设计的 API Key 自动轮换管理工具

---

## 目录

1. [什么是 API Key 轮换工具？](#什么是-api-key-轮换工具)
2. [为什么需要它？](#为什么需要它)
3. [支持哪些 AI 服务](#支持哪些-ai-服务)
4. [安装指南](#安装指南)
5. [快速上手](#快速上手)
6. [详细功能说明](#详细功能说明)
7. [常见问题](#常见问题)
8. [高级用法](#高级用法)

---

## 什么是 API Key 轮换工具？

这是一个命令行工具，帮助你管理多个 AI 服务的 API Key。它可以：

- 🔐 **安全存储** - 加密保存你的 API Key
- 🔄 **自动轮换** - 当一个 Key 用完时，自动切换到下一个
- 📊 **配额监控** - 实时查看每个 Key 的使用情况
- 🌐 **代理支持** - 通过代理访问国外 AI 服务
- 🤖 **守护进程** - 后台自动监控和轮换

---

## 为什么需要它？

### 痛点 1：API Key 配额限制

大多数 AI 服务都有使用限制：

| 服务 | 免费配额 |
|------|----------|
| 智谱 AI | 每天一定 token 数 |
| Moonshot | 有使用上限 |
| OpenAI | 有请求数限制 |

**解决方案**：配置多个 Key，工具自动轮换，无限使用！

### 痛点 2：手动切换麻烦

当某个 Key 用完时，需要手动修改代码。

**解决方案**：工具自动切换，无需人工干预。

### 痛点 3：国外服务访问困难

国内直接访问 Anthropic、OpenAI 等服务可能不稳定。

**解决方案**：内置代理支持，稳定访问。

---

## 支持哪些 AI 服务

### 🇨🇳 国内 AI 服务（推荐）

| 服务商 | 模型 | 特点 |
|--------|------|------|
| **智谱 AI** | GLM-4.7 | 中文理解强，适合对话 |
| **Moonshot** (Kimi) | Moonshot-v1-8k | 长文本处理优秀 |
| **MiniMax | ABAB5.5-chat | 角色扮演能力强 |

### 🌍 国外 AI 服务（需代理）

| 服务商 | 模型 | 特点 |
|--------|------|------|
| **Anthropic** | Claude 3.5 Sonnet | 逻辑推理强 |
| **OpenAI** | GPT-4o | 综合能力强 |
| **Google** | Gemini 2.0 Flash | 多模态支持 |
| **Cohere** | Command R+ | 企业级应用 |
| **Mistral AI** | Mistral Large | 性价比高 |

---

## 安装指南

### 方法一：使用 npm 安装（推荐）

```bash
npm install -g @claude-code/api-key-rotator
```

### 方法二：从源码安装

```bash
# 1. 克隆或下载项目
cd api-key-rotator

# 2. 安装依赖
npm install

# 3. 构建项目
npm run build

# 4. 全局链接
npm link
```

### 验证安装

```bash
api-key-rotator --version
```

或者

```bash
api-key-rotator providers
```

如果看到 8 个 Provider 列表，说明安装成功！

---

## 快速上手

### 第一步：初始化

```bash
api-key-rotator init
```

输出：
```
✓ Configuration initialized
Config location: ~/.api-key-rotator
```

### 第二步：添加 API Key

#### 国内服务（智谱 AI 示例）

```bash
api-key-rotator add zhipu
```

输入提示：
```
? Enter API key: [粘贴你的智谱 API Key]
```

#### 国内服务（Kimi 示例）

```bash
api-key-rotator add moonshot
```

#### 国内服务（MiniMax 示例）

```bash
api-key-rotator add minimax
```

#### 国外服务（需要代理）

```bash
# 先配置代理
api-key-rotator proxy --set http://127.0.0.1:7890

# 然后添加 Key
api-key-rotator add anthropic
api-key-rotator add openai
```

### 第三步：查看状态

```bash
api-key-rotator status
```

输出示例：
```
API Key Rotator Status

✓ zhipu
  Keys: 2
  Active: zhipu-xxx1

✓ moonshot
  Keys: 1
  Active: moonshot-xxx1
```

### 第四步：使用 API Key

#### 方法 1：自动同步到 Claude Code（推荐）

当使用 `rotate` 命令切换 Key 时，工具会自动同步到 Claude Code 的 `settings.json`：

```bash
# 切换 Key（自动同步）
api-key-rotator rotate zhipu
```

输出示例：
```
✓ Rotation successful
  Previous: zhipu-xxx1
  New: zhipu-xxx2
  Synced to settings.json (ANTHROPIC_AUTH_TOKEN)
```

⚠️ **注意**: 同步后需要重启 Claude Code 才能生效。

#### 方法 2：导出环境变量

```bash
# 导出智谱的 Key
api-key-rotator export zhipu

# 输出：export ZHIPU_API_KEY="你的key"
```

#### 方法 3：查看当前使用的 Key

```bash
api-key-rotator list zhipu
```

输出示例：
```
ZHIPU API Keys:

● ACTIVE zhipu-1234567890
  Key: sk-xxxx...xxxx
  Priority: 0
  Created: 2026-03-03 18:00:00
```

---

## 详细功能说明

### 1. Key 管理

#### 添加 Key

```bash
api-key-rotator add <服务商>
```

**示例：**
```bash
api-key-rotator add zhipu
api-key-rotator add moonshot -k "your-api-key-here"
api-key-rotator add openai -k "sk-xxxx" -p 1
```

**参数说明：**
- `-k, --key` - 直接指定 API Key（跳过交互输入）
- `-p, --priority` - 优先级（数字越小优先级越高）

#### 查看所有 Key

```bash
api-key-rotator list zhipu
```

#### 删除 Key

```bash
api-key-rotator remove zhipu <keyId>
```

### 2. 轮换策略

#### 手动轮换（自动同步）

手动触发 Key 切换，工具会自动同步到 Claude Code 的 `settings.json`：

```bash
api-key-rotator rotate zhipu
```

输出：
```
✓ Rotation successful
  Previous: zhipu-xxx1
  New: zhipu-xxx2
  Synced to settings.json (ANTHROPIC_AUTH_TOKEN)
```

**支持的同步提供商：**
- `zhipu` → `ANTHROPIC_AUTH_TOKEN`
- `moonshot` → `ANTHROPIC_AUTH_TOKEN`
- `minimax` → `ANTHROPIC_AUTH_TOKEN`
- `anthropic` → `ANTHROPIC_AUTH_TOKEN`
- `openai` → `OPENAI_API_KEY`
- `google` → `GOOGLE_API_KEY`

#### 手动同步

如果需要手动同步当前 Key 到 settings.json：

```bash
# 同步到默认路径
api-key-rotator sync zhipu

# 同步到自定义路径
api-key-rotator sync zhipu --path "C:\Users\YourName\.claude\settings.json"
```

#### 配额轮换（自动）

当使用量达到阈值时自动切换：

```bash
# 设置配额轮换，90% 时切换
api-key-rotator config zhipu -s quota -t 0.9
```

**参数说明：**
- `-s, --strategy` - 策略类型（manual/quota/schedule）
- `-t, --threshold` - 阈值（0-1，0.9 = 90%）

#### 定时轮换（自动）

按时间间隔自动切换：

```bash
# 每天午夜轮换
api-key-rotator config moonshot -s schedule -c "0 0 * * *"

# 每小时轮换
api-key-rotator config zhipu -s schedule -c "0 * * * *"
```

**Cron 表达式速查：**

| 表达式 | 说明 |
|--------|------|
| `0 0 * * *` | 每天午夜 |
| `0 * * * *` | 每小时 |
| `*/30 * * * *` | 每 30 分钟 |
| `0 0 * * 0` | 每周日午夜 |

### 3. 守护进程（自动轮换）

#### 前台运行（测试用）

```bash
# 每 60 秒检查一次
api-key-rotator daemon -i 60
```

#### 后台运行（生产环境）

**macOS/Linux：**

```bash
# 后台运行
api-key-rotator daemon -d -i 60

# 查看日志
tail -f ~/.api-key-rotator/daemon.log
```

**Windows：**

```bash
# Windows 不支持后台模式，使用前台模式
api-key-rotator daemon -i 60
```

#### 监控特定服务

```bash
# 只监控智谱和 Kimi
api-key-rotator daemon -i 60 -p zhipu,moonshot
```

#### 选项说明

| 选项 | 说明 |
|------|------|
| `-i, --interval` | 检查间隔（秒） |
| `-l, --log-level` | 日志级别（debug/info/warn/error） |
| `-p, --providers` | 监控的服务列表（逗号分隔） |
| `-d, --daemonize` | 后台运行（Unix only） |
| `--once` | 运行一次检查并退出 |

### 4. 代理配置

#### 设置代理

```bash
# HTTP 代理
api-key-rotator proxy --set http://127.0.0.1:7890

# HTTPS 代理
api-key-rotator proxy --set https://127.0.0.1:7890

# 带认证的代理
api-key-rotator proxy --set http://username:password@proxy.com:8080
```

#### 测试代理

```bash
api-key-rotator proxy --test
```

#### 查看当前代理

```bash
api-key-rotator proxy
```

#### 清除代理

```bash
api-key-rotator proxy --clear
```

### 5. 环境变量导出

#### 导出单个服务

```bash
# Bash 格式（默认）
api-key-rotator export zhipu

# Zsh 格式
api-key-rotator export zhipu --format zsh

# JSON 格式
api-key-rotator export zhipu --format json
```

#### 批量导出

```bash
# 导出所有服务
api-key-rotator env

# 导出指定服务
api-key-rotator env zhipu moonshot

# 导出到文件
api-key-rotator env --output ~/.env
```

#### 在项目中使用

**方式 1：命令行导出**

```bash
# 导出并设置环境变量
export $(api-key-rotator env zhipu | grep "export")

# 或使用 eval
eval $(api-key-rotator env zhipu)
```

**方式 2：写入 .env 文件**

```bash
api-key-rotator env --output .env
```

然后在代码中加载：

```javascript
// Node.js
require('dotenv').config();
const apiKey = process.env.ZHIPU_API_KEY;

// Python
import os
apiKey = os.getenv('ZHIPU_API_KEY')
```

### 6. 使用量查询

```bash
api-key-rotator usage zhipu
```

输出示例：
```
ZHIPU Usage:

  Used: 45,000
  Limit: 1,000,000
  Progress: [██░░░░░░░░░░░░░░░░░░░░░░░░] 4.5%
```

### 7. Key 验证

```bash
api-key-rotator validate zhipu
```

验证当前 Key 是否有效。

### 8. 交互模式

```bash
api-key-rotator interactive
```

进入交互式菜单，可以使用键盘选择操作。

---

## 常见问题

### Q1：安装后找不到命令？

**A：** 检查 npm 全局安装路径：

```bash
npm config get prefix
```

确保该路径在系统 PATH 环境变量中。

### Q2：初始化失败？

**A：** 检查是否有写入权限：

```bash
# macOS/Linux
ls -la ~/.config/

# Windows
echo %APPDATA%
```

### Q3：国外服务无法访问？

**A：** 配置代理：

```bash
api-key-rotator proxy --set http://127.0.0.1:7890
```

### Q4：如何停止守护进程？

**A：**

**前台运行：** 按 `Ctrl + C`

**后台运行（Unix）：**

```bash
# 查找进程
ps aux | grep api-key-rotator

# 停止进程
kill <进程ID>
```

### Q5：Key 泄露了怎么办？

**A：**

1. 立即在该服务的控制台撤销 Key
2. 使用工具删除该 Key：
```bash
api-key-rotator remove <服务商> <keyId>
```
3. 添加新的 Key

### Q6：支持多少个 Key？

**A：** 理论上无限制，建议每个服务 2-5 个 Key。

---

## 高级用法

### 场景 1：多个项目使用不同 Key

创建多个配置文件，使用环境变量指定配置路径。

### 场景 2：团队协作

1. 每个成员添加自己的 Key
2. 设置不同的优先级
3. 使用守护进程自动轮换

### 场景 3：生产环境部署

```bash
# 1. 配置多个 Key
api-key-rotator add zhipu -k "key1" -p 1
api-key-rotator add zhipu -k "key2" -p 2
api-key-rotator add zhipu -k "key3" -p 3

# 2. 设置配额轮换（80% 时切换）
api-key-rotator config zhipu -s quota -t 0.8

# 3. 启动守护进程（每分钟检查）
api-key-rotator daemon -d -i 60

# 4. 在应用中导出当前 Key
api-key-rotator export zhipu --format env
```

### 场景 4：监控日志

```bash
# 查看日志
tail -f ~/.api-key-rotator/daemon.log

# 设置 debug 级别
api-key-rotator daemon -i 60 -l debug
```

---

## 环境变量速查表

| 服务商 | 环境变量名 |
|--------|------------|
| 智谱 AI | `ZHIPU_API_KEY` |
| Moonshot Kimi | `MOONSHOT_API_KEY` |
| MiniMax | `MINIMAX_API_KEY` |
| Anthropic | `ANTHROPIC_API_KEY` |
| OpenAI | `OPENAI_API_KEY` |
| Google | `GOOGLE_API_KEY` |
| Cohere | `COHERE_API_KEY` |
| Mistral | `MISTRAL_API_KEY` |

---

## 配置文件位置

| 系统 | 位置 |
|------|------|
| macOS | `~/Library/Application Support/api-key-rotator/` |
| Windows | `%APPDATA%/api-key-rotator/` |
| Linux | `~/.config/api-key-rotator/` |

---

## 技术支持

如遇问题，请：

1. 查看本文档的"常见问题"部分
2. 检查日志文件
3. 提交 Issue 到 GitHub

---

**版本：** v0.1.1
**更新日期：** 2026-03-03
**许可证：** MIT

---

## 更新日志

### v0.1.1 (2026-03-03)

- 🐛 Bug Fix: 修复 API Key 添加后无法正确保存和加载的问题
- ✨ 优化: status/list/rotate/daemon 命令现在正确读取存储的 Key
- ✨ 优化: add 命令在添加前先加载已有 Keys 避免覆盖

### v0.1.0 (2026-03-03)

- ✅ 初始版本发布
- ✅ 支持 8 个 AI Provider
- ✅ 3 种轮换策略
- ✅ 守护进程模式
- ✅ 代理支持
- ✅ 环境变量导出
**更新日期：** 2026-03-03
**许可证：** MIT
