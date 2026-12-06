# 小洛包桌面宠物（XiaoLuoBao Desktop Pet）

> **上游原仓库致谢（Upstream Attribution）**  
> 本项目基于开源桌面宠物项目 **[qianyiai/KuroCat](https://github.com/qianyiai/KuroCat)**（MIT License · 官网 [kurocat.org](https://kurocat.org/)）的本地 OBS SSE 事件流与 AI Companion MCP/Hook 协议构建独立 Electron + Canvas2D 互动前端外壳。  
> 所有系统级全局键鼠监听、密码框隐私拦截及 AI Agent Hook 后端服务均由未修改的官方 **KuroCat** 运行时提供。非常感谢原作者与贡献者们的卓越工作！

![小洛包桌宠预览](./docs/preview.png)

## 特性亮点

- **3/4 斜坐看电脑姿态 & 3D 黏土短手骨骼联动**：采用与原版 [xiaoluobao.png](./assets/xiaoluobao.png) 同画风的 3/4 斜坐视角，配以无损提取的 3D 黏土双臂精灵围绕肩关节刚性旋转（严格锁定比例、拒绝橡皮筋拉伸），敲击键盘与握鼠时配合身体轻倾和 Q 弹微挤压。
- **3/4 斜透视 3D 糖果桌台 & 迷你笔记本**：搭载统一 3/4 斜投影的立体桌垫、3D 挤出糖果 65% 小键盘、胖圆无线小鼠标，以及斜前方带柔光屏幕与小音符标识的天依蓝迷你小笔记本；鼠标垫位于她右手侧（画面左前），鼠标移动/点击刚性贴手同步。
- **灵动纯黑豆豆眼与交互表情**：常态保持原版哑光黑豆豆眼，支持大范围视线追随、球面透视微收窄、平滑弹性眨眼与双连眨、待机随机张望、摸头开心（`♥` / `♪` 粒子）、思考歪头、等待星星眼以及 45 秒闲置自动打盹。
- **系统级密码隐私保护**：配合 KuroCat 后端 `privacyPasswordGuard`，在输入密码时立即屏蔽具体键值，小洛包双手举起捂住双眼并在底部弹出 `🙈 隐私保护中` 徽章。
- **AI 多会话气泡与自动伴随敲代码**：监听本地端口 `27420`，支持在头顶上方堆叠显示最多 4 组 AI 会话状态气泡（工作中、思考中、等待确认、任务完成、出错），AI 工作中自动触发虚拟打字并在真人操作时退让，同时内置 Web Audio 合成提示音。
- **高 DPI 防膨胀拖拽与完整托盘菜单**：针对 Windows 高缩放显示器通过 `setBounds` + 尺寸锁彻底避免无边框窗口拖拽越拖越大；提供右键与系统托盘菜单（缩放 60%–150%、置顶、鼠标穿透、按键气泡/音效开关、状态预览测试等）。

## 快速开始

### 1. 克隆仓库并安装依赖

```bash
git clone https://github.com/XEsx630/xiaoluobao-pet.git
cd xiaoluobao-pet
npm install
```

### 2. 准备官方 KuroCat 运行时（可选但推荐）

从原仓库 **[qianyiai/KuroCat Releases](https://github.com/qianyiai/KuroCat/releases)** 下载对应版本的官方 `KuroCat.exe`，按以下任意一种方式放置即可启用全局键鼠联动与 AI Hook 监听（若未配置，小洛包仍会以独立预览模式运行）：

1. 放入本项目 `./runtime/KuroCat.exe` 目录；
2. 设置环境变量 `KUROCAT_EXE` 指向 `KuroCat.exe` 的完整路径；
3. 或安装到 Windows 默认路径 `%LOCALAPPDATA%\KuroCat\KuroCat.exe`。

### 3. 启动小洛包

```bash
npm start
```

左键按住任意位置即可拖动，短按小洛包头部触发摸头交互，右键点击或通过系统托盘打开功能菜单。

## 接入 AI 编程伴侣（Codex / Antigravity Hooks）

参考 [`examples/`](./examples/) 中的模板，将 `<PATH_TO_KUROCAT_EXE>` 替换为你本机的 `KuroCat.exe` 路径后合并到对应客户端配置（注意不要注册会阻塞工具调用的 `PreToolUse`）：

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
│   ├── arm-l.png           # 提取并摆正的 3D 黏土右臂（画面左侧）
│   ├── arm-r.png           # 提取并摆正的 3D 黏土左臂（画面右侧）
│   └── tray-icon.png       # 系统托盘图标
├── docs/
│   └── preview.png         # 四态实拍预览图
├── examples/
│   ├── codex-hooks.json
│   └── antigravity-hooks.json
├── main.cjs                # Electron 主进程、SSE 转发、托盘与高 DPI 窗口管理
├── preload.cjs             # 安全 contextBridge 预加载脚本
├── package.json
└── LICENSE
```

## 开源协议与免责声明

- 本项目代码基于 **MIT License** 开源，详见 [LICENSE](./LICENSE)，上游源码与桌面监听器版权归原项目 **[qianyiai/KuroCat](https://github.com/qianyiai/KuroCat)** 及相关贡献者所有。
- 仓库内的洛天依（小洛包）角色图像为粉丝向二创/参考绘制素材，仅供个人桌面学习与非商业技术交流使用，请勿将本仓库素材用于商业用途或冒充官方模型发布。
