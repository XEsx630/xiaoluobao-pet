const { app, BrowserWindow, Menu, Tray, ipcMain, screen, nativeImage, powerMonitor } = require('electron')
const crypto = require('node:crypto')
const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const { spawn, execFileSync } = require('node:child_process')

const BASE_W = 440
const BASE_H = 400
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

const AGENT_PORT = Math.max(1024, Math.min(65535, Number(process.env.XIAOLUOBAO_PORT) || 27420))
const MAX_JSON_BYTES = 512 * 1024

const assetsDir = path.join(__dirname, 'assets')
const profileDir = path.join(__dirname, 'profile')
const prefsPath = path.join(profileDir, 'preview-prefs.json')
const helperSourcePath = path.join(__dirname, 'win-input-helper.cs')
const helperExePath = path.join(profileDir, 'win-input-helper.exe')
const helperHashPath = path.join(profileDir, 'win-input-helper.hash')

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
}

let assetServer = null
let agentServer = null
let inputHelper = null
let tray = null
let windowRef = null
let stopping = false
let inputConnected = false
let agentServerStatus = 'starting' // 'starting' | 'listening' | 'occupied' | 'error'
let privacy = false
let lastAgentEvent = null
let dragOrigin = null
let helperRestartTimer = null
let prefs = { ...DEFAULT_PREFS }

app.setName('XiaoLuoBaoPet')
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

function dispatchAgentEvent(ev) {
  if (!ev || typeof ev !== 'object') return null
  lastAgentEvent = ev
  forward(windowRef, { type: 'agentEvent', event: ev })
  return ev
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
  dispatchAgentEvent({
    kind: 'status',
    status,
    source: '预览测试',
    session: 'preview-test',
    text: labelMap[status] ?? '',
    autoType: status === 'working',
    sound: ['waiting', 'done', 'error'].includes(status),
    ts: Date.now()
  })
}

function formatAgentStatusLabel() {
  if (agentServerStatus === 'listening') return `AI 联动：运行中 (${AGENT_PORT})`
  if (agentServerStatus === 'occupied') return `AI 联动：端口 ${AGENT_PORT} 被占用（请退出旧 KuroCat）`
  if (agentServerStatus === 'error') return `AI 联动：启动失败 (${AGENT_PORT})`
  return `AI 联动：启动中 (${AGENT_PORT})`
}

function buildAppMenu() {
  const isVisible = Boolean(windowRef && !windowRef.isDestroyed() && windowRef.isVisible())
  return Menu.buildFromTemplate([
    {
      label: formatAgentStatusLabel(),
      enabled: false
    },
    {
      label: inputConnected ? '键鼠与隐私监听：已启动' : '键鼠与隐私监听：未启动',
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

function resolveDotNetCompiler() {
  const windir = process.env.SystemRoot || process.env.WINDIR || 'C:\\Windows'
  const candidates = [
    path.join(windir, 'Microsoft.NET', 'Framework64', 'v4.0.30319'),
    path.join(windir, 'Microsoft.NET', 'Framework', 'v4.0.30319')
  ]
  for (const dir of candidates) {
    const csc = path.join(dir, 'csc.exe')
    const uiaClient = path.join(dir, 'WPF', 'UIAutomationClient.dll')
    const uiaTypes = path.join(dir, 'WPF', 'UIAutomationTypes.dll')
    if (fs.existsSync(csc) && fs.existsSync(uiaClient) && fs.existsSync(uiaTypes)) {
      return { csc, uiaClient, uiaTypes }
    }
  }
  return null
}

function ensureCompiledInputHelper() {
  if (process.platform !== 'win32' || !fs.existsSync(helperSourcePath)) return null
  const srcBytes = fs.readFileSync(helperSourcePath)
  const srcHash = crypto.createHash('sha256').update(srcBytes).digest('hex')
  let prevHash = ''
  try {
    prevHash = fs.readFileSync(helperHashPath, 'utf8').trim()
  } catch {
    prevHash = ''
  }
  if (fs.existsSync(helperExePath) && prevHash === srcHash) {
    return helperExePath
  }
  const toolchain = resolveDotNetCompiler()
  if (!toolchain) return fs.existsSync(helperExePath) ? helperExePath : null

  fs.mkdirSync(profileDir, { recursive: true })
  execFileSync(
    toolchain.csc,
    [
      '/nologo',
      '/optimize',
      '/target:winexe',
      `/out:${helperExePath}`,
      '/r:System.dll',
      '/r:System.Windows.Forms.dll',
      `/r:${toolchain.uiaClient}`,
      `/r:${toolchain.uiaTypes}`,
      helperSourcePath
    ],
    { windowsHide: true, stdio: 'ignore' }
  )
  fs.writeFileSync(helperHashPath, srcHash + '\n', 'utf8')
  return helperExePath
}

function handleHelperMessage(win, payload) {
  if (!payload || typeof payload !== 'object') return
  const kind = String(payload.kind || '')
  if (kind === 'ready') {
    inputConnected = true
    forward(win, { type: 'connection', connected: true })
    refreshTrayMenu()
    return
  }
  if (kind === 'privacy') {
    privacy = Boolean(payload.active)
    forward(win, { type: 'privacy', active: privacy })
    return
  }
  if (kind === 'privacyTyping') {
    if (privacy) forward(win, { type: 'privacyTyping' })
    return
  }
  if (privacy) return

  if (kind === 'keyDown') {
    forward(win, { type: 'keyDown', vk: payload.vk, repeat: Boolean(payload.repeat) })
  } else if (kind === 'keyUp') {
    forward(win, { type: 'keyUp', vk: payload.vk })
  } else if (kind === 'mouseMove') {
    forward(win, { type: 'mouseMove', nx: payload.nx, ny: payload.ny })
  } else if (kind === 'mouseDown') {
    forward(win, { type: 'mouseDown', button: payload.button || 'left' })
  } else if (kind === 'mouseUp') {
    forward(win, { type: 'mouseUp', button: payload.button || 'left' })
  } else if (kind === 'mouseWheel') {
    forward(win, { type: 'mouseWheel', delta: payload.delta || 0 })
  }
}

function startNativeInputHelper(win) {
  let exePath = null
  try {
    exePath = ensureCompiledInputHelper()
  } catch {
    exePath = null
  }
  if (!exePath) {
    inputConnected = false
    forward(win, { type: 'connection', connected: false })
    refreshTrayMenu()
    return
  }

  let lineBuf = ''
  const child = spawn(exePath, ['--parent-pid', String(process.pid)], {
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'ignore']
  })
  inputHelper = child

  child.stdout.setEncoding('utf8')
  child.stdout.on('data', (chunk) => {
    lineBuf += chunk
    if (lineBuf.length > 65536) lineBuf = ''
    let idx
    while ((idx = lineBuf.indexOf('\n')) !== -1) {
      const rawLine = lineBuf.slice(0, idx).trim()
      lineBuf = lineBuf.slice(idx + 1)
      if (!rawLine) continue
      try {
        handleHelperMessage(win, JSON.parse(rawLine))
      } catch {
        // Ignore malformed helper output lines
      }
    }
  })

  const onStop = () => {
    if (inputHelper === child) inputHelper = null
    inputConnected = false
    forward(win, { type: 'connection', connected: false })
    refreshTrayMenu()
    if (!stopping && !helperRestartTimer) {
      helperRestartTimer = setTimeout(() => {
        helperRestartTimer = null
        if (!stopping) startNativeInputHelper(win)
      }, 2000)
    }
  }
  child.once('exit', onStop)
  child.once('error', onStop)
}

function sanitizeText(val, maxLen = 72) {
  if (typeof val !== 'string') return ''
  return val.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen)
}

function sanitizeDirectAgentEvent(raw) {
  if (!raw || typeof raw !== 'object') return null
  const kind = String(raw.kind || 'status').toLowerCase()
  const out = {
    kind: ['status', 'action', 'bubble'].includes(kind) ? kind : 'status',
    source: sanitizeText(raw.source, 32) || undefined,
    session: sanitizeText(raw.session || raw.session_id, 64) || undefined,
    text: sanitizeText(raw.text || raw.message, 72) || undefined,
    tool: sanitizeText(raw.tool || raw.tool_name, 32) || undefined,
    ts: typeof raw.ts === 'number' && Number.isFinite(raw.ts) ? raw.ts : Date.now()
  }
  if (typeof raw.autoType === 'boolean') out.autoType = raw.autoType
  if (typeof raw.sound === 'boolean') out.sound = raw.sound
  if (typeof raw.ttlMs === 'number' && Number.isFinite(raw.ttlMs)) {
    out.ttlMs = Math.max(1200, Math.min(300000, raw.ttlMs))
  }
  if (out.kind === 'action') {
    const act = sanitizeText(raw.action, 24).toLowerCase()
    if (!act) return null
    out.action = act
  } else if (out.kind === 'status') {
    const st = sanitizeText(raw.status, 24).toLowerCase()
    out.status = ['working', 'thinking', 'waiting', 'done', 'error', 'idle'].includes(st) ? st : 'idle'
  }
  return out
}

function parseHookPayload(raw, query) {
  const obj = raw && typeof raw === 'object' ? raw : {}
  const source = sanitizeText(query.get('source') || obj.source || obj.client, 32) || 'AI'
  const session = sanitizeText(query.get('session') || obj.session || obj.session_id || obj.conversation_id, 64) || source
  const tool = sanitizeText(obj.tool || obj.tool_name, 32)
  const msgText = sanitizeText(query.get('text') || obj.text || obj.message || obj.title, 72)
  const hint = sanitizeText(
    query.get('status') || query.get('event') || obj.status || obj.hook_event_name || obj.event || obj.type || '',
    40
  ).toLowerCase()

  if (obj.action) {
    return sanitizeDirectAgentEvent({ ...obj, kind: 'action', source, session, text: msgText })
  }

  let status = null
  if (['working', 'pretooluse', 'preinvocation', 'tool_use', 'tool_start', 'running'].includes(hint)) {
    status = 'working'
  } else if (['thinking', 'userpromptsubmit', 'reasoning', 'planning'].includes(hint)) {
    status = 'thinking'
  } else if (['waiting', 'permissionrequest', 'approval', 'ask_user', 'input_required'].includes(hint)) {
    status = 'waiting'
  } else if (['error', 'failed', 'posttoolusefailure', 'tool_error'].includes(hint)) {
    status = 'error'
  } else if (['done', 'stop', 'sessionend', 'taskcomplete', 'completed', 'finished'].includes(hint)) {
    status = obj.error || obj.is_error ? 'error' : 'done'
  } else if (['idle', 'clear', 'reset'].includes(hint)) {
    status = 'idle'
  } else if (hint === 'posttooluse') {
    status = obj.error || obj.is_error ? 'error' : 'working'
  } else if (hint === 'sessionstart') {
    status = 'thinking'
  } else if (msgText) {
    return sanitizeDirectAgentEvent({ kind: 'bubble', source, session, text: msgText })
  }

  if (!status) return null
  let text = msgText
  if (!text && status === 'working' && tool) text = `使用 ${tool}`
  return sanitizeDirectAgentEvent({
    kind: 'status',
    status,
    source,
    session,
    tool: tool || undefined,
    text: text || undefined,
    autoType: typeof obj.autoType === 'boolean' ? obj.autoType : status === 'working',
    sound: typeof obj.sound === 'boolean' ? obj.sound : undefined
  })
}

function isLoopbackHost(hostHeader) {
  if (!hostHeader || typeof hostHeader !== 'string') return false
  const host = hostHeader.split(':')[0].toLowerCase()
  return host === '127.0.0.1' || host === 'localhost' || host === '[::1]'
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let total = 0
    req.on('data', (chunk) => {
      total += chunk.length
      if (total > MAX_JSON_BYTES) {
        reject(new Error('PAYLOAD_TOO_LARGE'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim()
      if (!raw) {
        resolve({})
        return
      }
      try {
        resolve(JSON.parse(raw))
      } catch (err) {
        reject(err)
      }
    })
    req.on('error', reject)
  })
}

function writeJson(res, statusCode, obj) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  })
  res.end(JSON.stringify(obj))
}

function handleMcpRequest(body) {
  const id = body?.id ?? null
  const method = String(body?.method || '')
  const params = body?.params && typeof body.params === 'object' ? body.params : {}

  if (method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'xiaoluobao-pet', version: '1.1.0' }
      }
    }
  }
  if (method === 'notifications/initialized') {
    return { jsonrpc: '2.0', id, result: {} }
  }
  if (method === 'tools/list') {
    return {
      jsonrpc: '2.0',
      id,
      result: {
        tools: [
          {
            name: 'set_status',
            description: 'Update XiaoLuoBao companion AI status bubble and animation.',
            inputSchema: {
              type: 'object',
              properties: {
                status: { type: 'string', enum: ['working', 'thinking', 'waiting', 'done', 'error', 'idle'] },
                source: { type: 'string' },
                session: { type: 'string' },
                text: { type: 'string' }
              },
              required: ['status']
            }
          },
          {
            name: 'show_bubble',
            description: 'Show a temporary status bubble above XiaoLuoBao.',
            inputSchema: {
              type: 'object',
              properties: {
                text: { type: 'string' },
                source: { type: 'string' },
                session: { type: 'string' },
                ttlMs: { type: 'number' }
              },
              required: ['text']
            }
          },
          {
            name: 'trigger_action',
            description: 'Trigger an expression/action on XiaoLuoBao (happy, pat, sleep, wake, curious, angry).',
            inputSchema: {
              type: 'object',
              properties: {
                action: { type: 'string' },
                text: { type: 'string' },
                source: { type: 'string' }
              },
              required: ['action']
            }
          }
        ]
      }
    }
  }
  if (method === 'tools/call') {
    const toolName = String(params.name || '')
    const args = params.arguments && typeof params.arguments === 'object' ? params.arguments : {}
    let ev = null
    if (toolName === 'set_status') ev = sanitizeDirectAgentEvent({ kind: 'status', ...args })
    else if (toolName === 'show_bubble') ev = sanitizeDirectAgentEvent({ kind: 'bubble', ...args })
    else if (toolName === 'trigger_action') ev = sanitizeDirectAgentEvent({ kind: 'action', ...args })
    else {
      return { jsonrpc: '2.0', id, error: { code: -32602, message: `Unknown tool: ${toolName}` } }
    }
    if (!ev) {
      return { jsonrpc: '2.0', id, error: { code: -32602, message: 'Invalid tool arguments' } }
    }
    dispatchAgentEvent(ev)
    return {
      jsonrpc: '2.0',
      id,
      result: { content: [{ type: 'text', text: JSON.stringify({ ok: true, event: ev }) }] }
    }
  }
  return { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } }
}

function startAgentHttpServer() {
  agentServer = http.createServer(async (req, res) => {
    if (req.headers.origin) {
      writeJson(res, 403, { error: 'Browser cross-origin requests are not allowed' })
      return
    }
    if (!isLoopbackHost(req.headers.host)) {
      writeJson(res, 403, { error: 'Only loopback Host headers are allowed' })
      return
    }

    let parsedUrl
    try {
      parsedUrl = new URL(req.url, `http://127.0.0.1:${AGENT_PORT}`)
    } catch {
      writeJson(res, 400, { error: 'Bad URL' })
      return
    }

    const pathname = parsedUrl.pathname
    if (req.method === 'GET' && pathname === '/health') {
      writeJson(res, 200, {
        ok: true,
        service: 'xiaoluobao-pet',
        port: AGENT_PORT,
        inputConnected,
        privacy,
        lastAgentEvent
      })
      return
    }

    if (req.method === 'POST' && (pathname === '/hook' || pathname === '/agent/event' || pathname === '/mcp' || pathname === '/')) {
      let body
      try {
        body = await readJsonBody(req)
      } catch (err) {
        if (err && err.message === 'PAYLOAD_TOO_LARGE') {
          writeJson(res, 413, { error: 'Payload too large' })
        } else {
          writeJson(res, 400, { error: 'Invalid JSON body' })
        }
        return
      }

      if (pathname === '/mcp' || pathname === '/') {
        const rpcResp = handleMcpRequest(body)
        writeJson(res, 200, rpcResp)
        return
      }

      const ev =
        pathname === '/agent/event' && (body.kind || body.action || ['working', 'thinking', 'waiting', 'done', 'error', 'idle'].includes(String(body.status || '').toLowerCase()))
          ? sanitizeDirectAgentEvent({
              ...body,
              session: body.session || parsedUrl.searchParams.get('session') || undefined,
              source: body.source || parsedUrl.searchParams.get('source') || undefined
            })
          : parseHookPayload(body, parsedUrl.searchParams)

      if (ev) dispatchAgentEvent(ev)
      writeJson(res, 200, { ok: true, dispatched: Boolean(ev), event: ev })
      return
    }

    writeJson(res, 404, { error: 'Not found. Use POST /hook, POST /agent/event, POST /mcp, or GET /health' })
  })

  agentServer.on('error', (err) => {
    agentServerStatus = err && err.code === 'EADDRINUSE' ? 'occupied' : 'error'
    refreshTrayMenu()
  })

  agentServer.listen(AGENT_PORT, '127.0.0.1', () => {
    agentServerStatus = 'listening'
    refreshTrayMenu()
  })
}

app.whenReady().then(() => {
  loadPrefs()
  startAgentHttpServer()

  assetServer = http
    .createServer((req, res) => {
      let pathname
      try {
        pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
      } catch {
        res.writeHead(400).end()
        return
      }
      if (pathname === '/health') {
        writeJson(res, 200, {
          ok: true,
          connected: inputConnected,
          agentServerStatus,
          privacy,
          visible: Boolean(windowRef && !windowRef.isDestroyed() && windowRef.isVisible()),
          scale: prefs.scale,
          alwaysOnTop: prefs.alwaysOnTop,
          clickThrough: prefs.clickThrough,
          showKeyBubbles: prefs.showKeyBubbles,
          soundEnabled: prefs.soundEnabled,
          mcpPort: AGENT_PORT,
          lastAgentEvent
        })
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
        title: '小洛包桌宠',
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
      win.on('hide', () => forward(win, { type: 'visibility', visible: false }))
      win.on('show', () => forward(win, { type: 'visibility', visible: true }))
      powerMonitor.on('lock-screen', () => forward(win, { type: 'visibility', visible: false }))
      powerMonitor.on('unlock-screen', () => {
        if (windowRef && !windowRef.isDestroyed() && windowRef.isVisible()) {
          forward(windowRef, { type: 'visibility', visible: true })
        }
      })
      win.loadURL(`http://127.0.0.1:${assetServer.address().port}/bao.html`)
      win.webContents.once('did-finish-load', () => {
        syncPrefsToRenderer(win)
        startNativeInputHelper(win)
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
  if (helperRestartTimer) {
    clearTimeout(helperRestartTimer)
    helperRestartTimer = null
  }
  try {
    inputHelper?.kill()
  } catch {}
  try {
    if (tray && !tray.isDestroyed()) tray.destroy()
  } catch {}
  try {
    agentServer?.close()
  } catch {}
  try {
    assetServer?.close()
  } catch {}
})
