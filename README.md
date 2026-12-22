# 小洛包桌面宠物（XiaoLuoBao Desktop Pet）

> **上游原仓库灵感致谢（Upstream Attribution）**  
> 本项目的 AI Companion 交互协议（端口 `27420` `/hook` · `/agent/event` · `/mcp`）与键鼠/隐私联动设计受开源桌面宠物项目 **[qianyiai/KuroCat](https://github.com/qianyiai/KuroCat)**（MIT License · 官网 [kurocat.org](https://kurocat.org/)）启发，现已内置原生 Windows 键鼠/密码框监听与独立 `127.0.0.1:27420` HTTP/Hook/MCP 服务，系统托盘仅保留唯一的「小洛包桌宠」图标，无需额外安装或后台常驻第三方运行程序。

![小洛包桌宠预览](./docs/preview.png)

## 特性亮点

- **3/4 斜坐看电脑姿态 & 3D 黏土短手骨骼联动**：采用与原版 [xiaoluobao.png](./assets/xiaoluobao.png) 同画风的 3/4 斜坐视角，配以无损提取的 3D 黏土双臂精灵围绕肩关节刚性旋转（严格锁定比例、拒绝橡皮筋拉伸），敲击键盘与握鼠时配合身体轻倾和 Q 弹微挤压。
- **3/4 斜透视 3D 糖果桌台 & 迷你笔记本**：搭载统一 3/4 斜投影的立体桌垫、3D 挤出糖果 65% 小键盘、胖圆无线小鼠标，以及正前方带柔光屏幕与洛天依「प (羽)」印记的天依蓝迷你小笔记本；鼠标垫位于她右手侧（画面左前），鼠标移动/点击刚性贴手同步。
- **灵动纯黑豆豆眼与交互表情**：常态保持原版哑光黑豆豆眼，支持大范围视线追随、球面透视微收窄、平滑弹性眨眼与双连眨、待机随机张望、摸头开心（`♥` / `♪` 粒子）、思考歪头、等待星星眼以及 45 秒闲置自动打盹。
- **零托盘原生键鼠与密码隐私保护**：内置超轻量无窗口 Windows 原生钩子助手 [win-input-helper.cs](./win-input-helper.cs)（首次启动由系统内置 `.NET Framework 4.x csc.exe` 自动编译至 `profile/`），自动识别密码输入框并立即屏蔽键值、举起双手捂住双眼且底部显示 `🙈 隐私保护中`。
- **单托盘唯一图标 & 内置 AI 联动服务（`27420`）**：不再启动外部托盘程序，系统托盘仅显示唯一的「小洛包桌宠」图标；主进程内置 `127.0.0.1:27420` 服务（支持 `/hook`、`/agent/event`、`/mcp` 与 `/health`），头顶安全居中堆叠显示多会话 AI 状态气泡，AI 工作中自动触发伴随打字并在真人操作时退让。
- **高 DPI 防膨胀拖拽与低功耗渲染优化**：针对 Windows 高缩放显示器通过 `setBounds` + 尺寸锁彻底避免无边框窗口拖拽越拖越大；内置 3D 外设分层离屏缓存（`deskStaticFullCanvas` / `laptopStaticCanvas`）、自适应帧率降频（活跃 60fps / 待机 24fps / 打盹 15fps）、隐藏或锁屏彻底停帧，以及事件驱动焦点密码隐私监听与系统托盘完整菜单（缩放 60%–150%、置顶、鼠标穿透、按键气泡/音效开关、状态预览测试等）。

## 快速开始

### 1. 克隆仓库并安装依赖

```bash
git clone https://github.com/XEsx630/xiaoluobao-pet.git
cd xiaoluobao-pet
npm install
```

### 2. 启动小洛包

```bash
npm start
```

无需单独下载或运行 `KuroCat.exe`，Electron 主进程会自动初始化系统托盘、本地 `127.0.0.1:27420` 联动接口与无窗口原生键鼠/隐私监听助手。

左键按住任意位置即可拖动，短按小洛包头部触发摸头交互，右键点击或通过系统托盘打开功能菜单。

## 接入 AI 编程伴侣（Codex / Antigravity Hooks）

参考 [`examples/`](./examples/) 中的模板，直接通过系统内置 `curl.exe` 将 Hook 事件推送至 `http://127.0.0.1:27420/hook`（注意不要注册会阻塞工具调用的 `PreToolUse`，也兼容既有向 `27420` 端口 `/agent/event` 或 `/mcp` 发送请求的客户端）：

- **Codex**：参考 [`examples/codex-hooks.json`](./examples/codex-hooks.json) 合并至 `~/.codex/hooks.json`。
- **Antigravity**：参考 [`examples/antigravity-hooks.json`](./examples/antigravity-hooks.json) 合并至 `~/.gemini/config/hooks.json`。

## 目录结构

```text
xiaoluobao-pet/
├── assets/
│   ├── bao.html            # 透明舞台页面与多会话气泡样式
│   ├── pet.js              # Canvas2D 渲染、弹簧物理、眼动与 AI 状态控制器
│   ├── xiaoluobao.png      # 原始正面参考立绘
│   ├── xiaoluobao-rig.png  # 正面去静态臂精灵图
│   ├── xiaoluobao-3q-rig.png # 3/4 斜坐去静态臂精灵图
│   ├── collar-overlay.png    # 白色翻领前景遮罩（让双臂自然从领下长出）
│   ├── lty-logo.png          # 洛天依「प (羽)」白色透明 Logo 精灵图
│   ├── arm-l.png             # 提取并摆正的 3D 黏土右臂（画面左侧）
│   ├── arm-r.png             # 提取并摆正的 3D 黏土左臂（画面右侧）
│   └── tray-icon.png         # 系统托盘图标
├── docs/
│   └── preview.png           # 3/4 坐姿预览图
├── examples/
│   ├── codex-hooks.json
│   └── antigravity-hooks.json
├── win-input-helper.cs       # 零托盘零窗口 Windows 原生键鼠与密码隐私监听助手
├── main.cjs                  # Electron 主进程、原生助手调度、内置 27420 Hook/MCP 服务与托盘管理
├── preload.cjs             # 安全 contextBridge 预加载脚本
├── package.json
├── LICENSE
└── LICENSE-KuroCat
```

## 开源协议与免责声明

- 本项目原创代码采用 **MITNC-1.0**（MIT 条款 + 明确禁止 Anthropic, PBC 及其关联方使用），详见 [LICENSE](./LICENSE)。
- 源自上游 **[qianyiai/KuroCat](https://github.com/qianyiai/KuroCat)** 的源码与桌面监听器设计仍按 **MIT** 许可保留，原版权与许可声明见 [LICENSE-KuroCat](./LICENSE-KuroCat)（MIT 授权不可撤销）。
- 仓库内的洛天依（小洛包）角色图像为粉丝向二创/参考绘制素材，仅供个人桌面学习与非商业技术交流使用，请勿将本仓库素材用于商业用途或冒充官方模型发布。
