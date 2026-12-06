const { app, BrowserWindow, Menu, Tray, ipcMain, screen, nativeImage } = require('electron')
const http = require('node:http')
const net = require('node:net')
const fs = require('node:fs')
const path = require('node:path')
const { spawn, execFileSync } = require('node:child_process')

const BASE_W = 380
const BASE_H = 440
const SCALES = [0.6, 0.8, 1.0, 1.25, 1.5]
const DEFAULT_PREFS = {
  x: null,
  y: null,
  scale: 1.0,
  alwaysOnTop: true,
  clickThrough: false,
  showKeyBubbles: true,
  soundEnabled: true
}

const assetsDir = path.join(__dirname, 'assets')
const profileDir = path.join(__dirname, 'profile')
const prefsPath = path.join(profileDir, 'preview-prefs.json')
const kuroSettingsPath = path.join(profileDir, 'kuro-cat-pet', 'settings.json')

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
}

let server = null
let backend = null
let tray = null
let windowRef = null
let stopping = false
let connected = false
let privacy = false
let lastAgentEvent = null
let dragOrigin = null
let prefs = { ...DEFAULT_PREFS }

app.setName('XiaoLuoBaoPreview')
app.setPath('userData', path.join(profileDir, 'electron'))
if (!app.requestSingleInstanceLock()) app.exit(0)
app.on('second-instance', () => {
  if (windowRef && !windowRef.isDestroyed()) {
    windowRef.show()
    windowRef.focus()
  }
})

function loadPrefs() {
  try {
    const raw = JSON.parse(fs.readFileSync(prefsPath, 'utf8'))
    if (raw && typeof raw === 'object') {
      if (typeof raw.x === 'number' && Number.isFinite(raw.x)) prefs.x = Math.round(raw.x)
      if (typeof raw.y === 'number' && Number.isFinite(raw.y)) prefs.y = Math.round(raw.y)
      if (typeof raw.scale === 'number' && Number.isFinite(raw.scale)) {
        prefs.scale = Math.max(0.5, Math.min(1.6, raw.scale))
      }
      if (typeof raw.alwaysOnTop === 'boolean') prefs.alwaysOnTop = raw.alwaysOnTop
      if (typeof raw.clickThrough === 'boolean') prefs.clickThrough = raw.clickThrough
      if (typeof raw.showKeyBubbles === 'boolean') prefs.showKeyBubbles = raw.showKeyBubbles
      if (typeof raw.soundEnabled === 'boolean') prefs.soundEnabled = raw.soundEnabled
    }
  } catch {
    // Use defaults
  }
}

function savePrefs() {
  try {
    fs.mkdirSync(profileDir, { recursive: true })
    fs.writeFileSync(prefsPath, JSON.stringify(prefs, null, 2) + '\n', 'utf8')
  } catch {
    // Ignore write failure
  }
}

function getWindowDimensions(scale) {
  return {
    w: Math.round(BASE_W * scale),
    h: Math.round(BASE_H * scale)
  }
}

function applyWindowBounds(win, x, y, w, h) {
  if (!win || win.isDestroyed()) return
  win.setMinimumSize(100, 100)
  win.setMaximumSize(4000, 4000)
  win.setBounds({ x: Math.round(x), y: Math.round(y), width: w, height: h })
  win.setMinimumSize(w, h)
  win.setMaximumSize(w, h)
}

function defaultCornerPosition(w, h) {
  const area = screen.getPrimaryDisplay().workArea
  return {
    x: area.x + area.width - w - 20,
    y: area.y + area.height - h - 20
  }
}

function clampPositionToDisplays(x, y, w, h) {
  if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) {
    return defaultCornerPosition(w, h)
  }
  const displays = screen.getAllDisplays()
  if (!displays.length) return defaultCornerPosition(w, h)
  const cx = x + w * 0.5
  const cy = y + h * 0.5
  let best = displays[0].workArea
  let bestDist = Infinity
  for (const d of displays) {
    const wa = d.workArea
    const dx = cx < wa.x ? wa.x - cx : cx > wa.x + wa.width ? cx - (wa.x + wa.width) : 0
    const dy = cy < wa.y ? wa.y - cy : cy > wa.y + wa.height ? cy - (wa.y + wa.height) : 0
    const dist = Math.hypot(dx, dy)
    if (dist < bestDist) {
      bestDist = dist
      best = wa
    }
  }
  if (bestDist > Math.max(w, h)) {
    return defaultCornerPosition(w, h)
  }
  const minX = best.x - Math.round(w * 0.2)
  const maxX = Math.max(minX, best.x + best.width - Math.round(w * 0.8))
  const minY = best.y - Math.round(h * 0.1)
  const maxY = Math.max(minY, best.y + best.height - Math.round(h * 0.5))
  return {
    x: Math.max(minX, Math.min(maxX, Math.round(x))),
    y: Math.max(minY, Math.min(maxY, Math.round(y)))
  }
}

function forward(win, payload) {
  if (win && !win.isDestroyed()) {
    win.webContents.send('kuro-event', payload)
  }
}

function syncPrefsToRenderer(win) {
  forward(win, {
    type: 'prefs',
    showKeyBubbles: prefs.showKeyBubbles,
    soundEnabled: prefs.soundEnabled
  })
}

function applyScale(newScale) {
  if (!windowRef || windowRef.isDestroyed()) return
  const prevDim = getWindowDimensions(prefs.scale)
  const [oldX, oldY] = windowRef.getPosition()
  prefs.scale = newScale
  const { w, h } = getWindowDimensions(newScale)
  const rawX = oldX + prevDim.w - w
  const rawY = oldY + prevDim.h - h
  const pos = clampPositionToDisplays(rawX, rawY, w, h)
  prefs.x = pos.x
  prefs.y = pos.y
  applyWindowBounds(windowRef, pos.x, pos.y, w, h)
  savePrefs()
  refreshTrayMenu()
}

function sendTestAgentStatus(status) {
  const labelMap = {
    working: '写代码中…',
    thinking: '思考分析中…',
    waiting: '等你确认操作',
    done: '任务完成！',
    error: '任务出错了',
    idle: ''
  }
  const ev = {
    kind: 'status',
    status,
    source: '预览测试',
    session: 'preview-test',
    text: labelMap[status] ?? '',
    autoType: status === 'working',
    sound: ['waiting', 'done', 'error'].includes(status),
    ts: Date.now()
  }
  lastAgentEvent = ev
  forward(windowRef, { type: 'agentEvent', event: ev })
}

function buildAppMenu() {
  const isVisible = Boolean(windowRef && !windowRef.isDestroyed() && windowRef.isVisible())
  return Menu.buildFromTemplate([
    {
      label: connected ? 'KuroCat 联动：已连接 (MCP 27420)' : 'KuroCat 联动：未连接',
      enabled: false
    },
    {
      label: '摸摸小洛包',
      click: () => {
        if (windowRef && !windowRef.isDestroyed()) {
          if (!windowRef.isVisible()) windowRef.show()
          forward(windowRef, { type: 'pat' })
        }
      }
    },
    { type: 'separator' },
    {
      label: '缩放大小',
      submenu: SCALES.map((s) => ({
        label: `${Math.round(s * 100)}%`,
        type: 'radio',
        checked: Math.abs(prefs.scale - s) < 0.02,
        click: () => applyScale(s)
      }))
    },
    {
      label: '窗口置顶',
      type: 'checkbox',
      checked: prefs.alwaysOnTop,
      click: (item) => {
        prefs.alwaysOnTop = item.checked
        if (windowRef && !windowRef.isDestroyed()) {
          windowRef.setAlwaysOnTop(prefs.alwaysOnTop)
        }
        savePrefs()
        refreshTrayMenu()
      }
    },
    {
      label: '锁定鼠标穿透',
      type: 'checkbox',
      checked: prefs.clickThrough,
      click: (item) => {
        prefs.clickThrough = item.checked
        if (windowRef && !windowRef.isDestroyed()) {
          windowRef.setIgnoreMouseEvents(prefs.clickThrough, { forward: true })
        }
        savePrefs()
        refreshTrayMenu()
      }
    },
    {
      label: '按键气泡',
      type: 'checkbox',
      checked: prefs.showKeyBubbles,
      click: (item) => {
        prefs.showKeyBubbles = item.checked
        syncPrefsToRenderer(windowRef)
        savePrefs()
        refreshTrayMenu()
      }
    },
    {
      label: '提示音效',
      type: 'checkbox',
      checked: prefs.soundEnabled,
      click: (item) => {
        prefs.soundEnabled = item.checked
        syncPrefsToRenderer(windowRef)
        savePrefs()
        refreshTrayMenu()
      }
    },
    {
      label: isVisible ? '隐藏桌宠' : '显示桌宠',
      click: () => {
        if (!windowRef || windowRef.isDestroyed()) return
        if (windowRef.isVisible()) {
          windowRef.hide()
        } else {
          windowRef.show()
          windowRef.focus()
        }
        refreshTrayMenu()
      }
    },
    {
      label: '重置到右下角',
      click: () => {
        if (!windowRef || windowRef.isDestroyed()) return
        const { w, h } = getWindowDimensions(prefs.scale)
        const pos = defaultCornerPosition(w, h)
        prefs.x = pos.x
        prefs.y = pos.y
        applyWindowBounds(windowRef, pos.x, pos.y, w, h)
        windowRef.show()
        savePrefs()
      }
    },
    { type: 'separator' },
    {
      label: '测试 AI 状态',
      submenu: [
        { label: '工作中', click: () => sendTestAgentStatus('working') },
        { label: '思考中', click: () => sendTestAgentStatus('thinking') },
        { label: '等待确认', click: () => sendTestAgentStatus('waiting') },
        { label: '任务完成', click: () => sendTestAgentStatus('done') },
        { label: '任务出错', click: () => sendTestAgentStatus('error') },
        { type: 'separator' },
        { label: '清除状态', click: () => sendTestAgentStatus('idle') }
      ]
    },
    { type: 'separator' },
    {
      label: '退出小洛包',
      click: () => app.quit()
    }
  ])
}

function refreshTrayMenu() {
  if (tray && !tray.isDestroyed()) {
    tray.setContextMenu(buildAppMenu())
  }
}

function setupTray() {
  const iconPath = path.join(assetsDir, 'tray-icon.png')
  const icon = fs.existsSync(iconPath)
    ? nativeImage.createFromPath(iconPath)
    : nativeImage.createEmpty()
  tray = new Tray(icon)
  tray.setToolTip('小洛包桌宠')
  tray.on('click', () => {
    if (!windowRef || windowRef.isDestroyed()) return
    if (windowRef.isVisible()) {
      windowRef.focus()
    } else {
      windowRef.show()
      windowRef.focus()
    }
    refreshTrayMenu()
  })
  refreshTrayMenu()
}

function handleSseEvent(win, event, payload) {
  if (event === 'state') {
    if (typeof payload.privacy === 'boolean') {
      privacy = payload.privacy
      forward(win, { type: 'privacy', active: privacy })
    }
  } else if (event === 'privacy' && typeof payload === 'boolean') {
    privacy = payload
    forward(win, { type: 'privacy', active: privacy })
  } else if (event === 'input') {
    if (privacy) {
      if (payload.kind === 'privacyTyping') {
        forward(win, { type: 'privacyTyping' })
      }
      return
    }
    if (payload.kind === 'keyDown') {
      forward(win, { type: 'keyDown', vk: payload.vk, repeat: Boolean(payload.repeat) })
    } else if (payload.kind === 'keyUp') {
      forward(win, { type: 'keyUp', vk: payload.vk })
    } else if (payload.kind === 'mouseMove') {
      forward(win, { type: 'mouseMove', nx: payload.nx, ny: payload.ny })
    } else if (payload.kind === 'mouseDown') {
      forward(win, { type: 'mouseDown', button: payload.button || 'left' })
    } else if (payload.kind === 'mouseUp') {
      forward(win, { type: 'mouseUp', button: payload.button || 'left' })
    } else if (payload.kind === 'mouseWheel') {
      forward(win, { type: 'mouseWheel', delta: payload.delta || 0 })
    }
  } else if (event === 'agentEvent') {
    lastAgentEvent = payload
    forward(win, { type: 'agentEvent', event: payload })
  } else if (event === 'petInteraction' && !privacy) {
    if (payload && (payload.zone === 'head' || payload.action === 'pet' || payload.action === 'happy')) {
      forward(win, { type: 'pat' })
    }
  }
}

function resolveKuroCatBinary() {
  const candidates = [
    process.env.KUROCAT_EXE,
    path.join(__dirname, 'runtime', 'KuroCat.exe'),
    path.resolve(__dirname, '..', '上游运行时', 'KuroCat.exe'),
    process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, 'KuroCat', 'KuroCat.exe') : ''
  ].filter(Boolean)

  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) return candidate
    } catch {
      // Skip unreadable path
    }
  }
  return ''
}

async function startBackend(win) {
  const binary = resolveKuroCatBinary()
  if (!binary) return
  // KuroCat uses a session-wide lock; do not disturb an existing instance owned by the user.
  const running = execFileSync('tasklist.exe', ['/FI', 'IMAGENAME eq KuroCat.exe', '/NH'], {
    encoding: 'utf8',
    windowsHide: true
  })
  if (/KuroCat\.exe/i.test(running)) return

  const obsPort = await new Promise((resolve, reject) => {
    const probe = net.createServer()
    probe.once('error', reject)
    probe.listen(0, '127.0.0.1', () => {
      const port = probe.address().port
      probe.close(() => resolve(port))
    })
  })
  if (stopping) return

  fs.mkdirSync(path.dirname(kuroSettingsPath), { recursive: true })
  let settings = {}
  try {
    settings = JSON.parse(fs.readFileSync(kuroSettingsPath, 'utf8'))
  } catch {
    settings = {}
  }
  Object.assign(settings, {
    obsEnabled: true,
    obsHidePet: true,
    obsPort,
    mcpEnabled: true,
    mcpPort: 27420,
    autostart: false,
    autostartAdmin: false,
    privacyPasswordGuard: true
  })
  fs.writeFileSync(kuroSettingsPath, JSON.stringify(settings, null, 2) + '\n', 'utf8')

  backend = spawn(binary, [], {
    env: { ...process.env, APPDATA: profileDir },
    windowsHide: true,
    stdio: 'ignore'
  })
  backend.once('exit', () => {
    connected = false
    backend = null
    forward(win, { type: 'connection', connected: false })
    refreshTrayMenu()
  })
  backend.once('error', () => {
    connected = false
    backend = null
    forward(win, { type: 'connection', connected: false })
    refreshTrayMenu()
  })

  while (!stopping && backend) {
    try {
      const page = await fetch(`http://127.0.0.1:${obsPort}/obs`, {
        signal: AbortSignal.timeout(2000)
      })
      const html = await page.text()
      const token = html.match(/<meta name="kuro-obs-token" content="([a-f0-9]+)"/i)?.[1]
      if (!page.ok || !token) throw new Error('OBS endpoint unavailable')

      const response = await fetch(`http://127.0.0.1:${obsPort}/obs/events`, {
        headers: { 'X-Kuro-Obs-Token': token }
      })
      if (!response.ok || !response.body) throw new Error('OBS event stream unavailable')

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      connected = true
      forward(win, { type: 'connection', connected: true })
      refreshTrayMenu()

      while (!stopping && backend) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n')
        if (buffer.length > 262144) throw new Error('OBS event buffer exceeded')
        let boundary
        while ((boundary = buffer.indexOf('\n\n')) !== -1) {
          const frame = buffer.slice(0, boundary)
          buffer = buffer.slice(boundary + 2)
          const event = frame.match(/^event:\s*(.+)$/m)?.[1]
          const data = frame
            .split('\n')
            .filter((line) => line.startsWith('data:'))
            .map((line) => line.slice(5).trimStart())
            .join('\n')
          if (!data) continue
          let payload
          try {
            payload = JSON.parse(data)
          } catch {
            continue
          }
          handleSseEvent(win, event, payload)
        }
      }
    } catch {
      // Retry while our backend is still running.
    }
    connected = false
    forward(win, { type: 'connection', connected: false })
    refreshTrayMenu()
    if (!stopping && backend) await new Promise((resolve) => setTimeout(resolve, 1500))
  }
}

app.whenReady().then(() => {
  loadPrefs()

  server = http
    .createServer((req, res) => {
      let pathname
      try {
        pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
      } catch {
        res.writeHead(400).end()
        return
      }
      if (pathname === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
        res.end(
          JSON.stringify({
            connected,
            privacy,
            visible: Boolean(windowRef && !windowRef.isDestroyed() && windowRef.isVisible()),
            scale: prefs.scale,
            alwaysOnTop: prefs.alwaysOnTop,
            clickThrough: prefs.clickThrough,
            showKeyBubbles: prefs.showKeyBubbles,
            soundEnabled: prefs.soundEnabled,
            mcpPort: 27420,
            lastAgentEvent
          })
        )
        return
      }
      const target = path.resolve(assetsDir, '.' + (pathname === '/' ? '/bao.html' : pathname))
      if (!target.startsWith(assetsDir + path.sep)) {
        res.writeHead(403).end()
        return
      }
      fs.readFile(target, (error, bytes) => {
        if (error) {
          res.writeHead(404).end()
          return
        }
        res.writeHead(200, {
          'Content-Type': mimeTypes[path.extname(target)] || 'application/octet-stream',
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'no-store'
        })
        res.end(bytes)
      })
    })
    .listen(0, '127.0.0.1', () => {
      const { w, h } = getWindowDimensions(prefs.scale)
      const pos = clampPositionToDisplays(prefs.x, prefs.y, w, h)
      const win = new BrowserWindow({
        width: w,
        height: h,
        x: pos.x,
        y: pos.y,
        transparent: true,
        frame: false,
        resizable: false,
        hasShadow: false,
        alwaysOnTop: prefs.alwaysOnTop,
        skipTaskbar: true,
        backgroundColor: '#00000000',
        title: '小洛包桌宠预览',
        webPreferences: {
          contextIsolation: true,
          sandbox: true,
          nodeIntegration: false,
          preload: path.join(__dirname, 'preload.cjs')
        }
      })
      windowRef = win
      win.setSkipTaskbar(true)
      applyWindowBounds(win, pos.x, pos.y, w, h)
      if (prefs.clickThrough) {
        win.setIgnoreMouseEvents(true, { forward: true })
      }
      win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
      win.loadURL(`http://127.0.0.1:${server.address().port}/bao.html`)
      win.webContents.once('did-finish-load', () => {
        syncPrefsToRenderer(win)
        startBackend(win).catch(() => {
          connected = false
          forward(win, { type: 'connection', connected: false })
          refreshTrayMenu()
        })
      })
      setupTray()
    })
})

ipcMain.on('open-context-menu', () => {
  if (!windowRef || windowRef.isDestroyed()) return
  buildAppMenu().popup({ window: windowRef })
})

ipcMain.on('drag-start', () => {
  if (!windowRef || windowRef.isDestroyed()) return
  const pt = screen.getCursorScreenPoint()
  const [winX, winY] = windowRef.getPosition()
  const { w, h } = getWindowDimensions(prefs.scale)
  dragOrigin = {
    cursorX: pt.x,
    cursorY: pt.y,
    winX,
    winY,
    w,
    h
  }
})

ipcMain.on('drag-move', () => {
  if (!dragOrigin || !windowRef || windowRef.isDestroyed()) return
  const pt = screen.getCursorScreenPoint()
  const nextX = dragOrigin.winX + (pt.x - dragOrigin.cursorX)
  const nextY = dragOrigin.winY + (pt.y - dragOrigin.cursorY)
  const clamped = clampPositionToDisplays(nextX, nextY, dragOrigin.w, dragOrigin.h)
  windowRef.setBounds({ x: clamped.x, y: clamped.y, width: dragOrigin.w, height: dragOrigin.h })
})

ipcMain.on('drag-end', () => {
  if (windowRef && !windowRef.isDestroyed()) {
    const [bx, by] = windowRef.getPosition()
    prefs.x = bx
    prefs.y = by
    savePrefs()
  }
  dragOrigin = null
})

app.on('window-all-closed', () => app.quit())
app.on('before-quit', () => {
  stopping = true
  try {
    backend?.kill()
  } catch {}
  try {
    if (tray && !tray.isDestroyed()) tray.destroy()
  } catch {}
  try {
    server?.close()
  } catch {}
})
