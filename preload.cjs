const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('xiaoLuoBao', {
  onEvent(callback) {
    if (typeof callback !== 'function') return () => {}
    const listener = (_event, payload) => callback(payload)
    ipcRenderer.on('kuro-event', listener)
    return () => ipcRenderer.removeListener('kuro-event', listener)
  },
  openContextMenu() {
    ipcRenderer.send('open-context-menu')
  },
  dragStart() {
    ipcRenderer.send('drag-start')
  },
  dragMove() {
    ipcRenderer.send('drag-move')
  },
  dragEnd() {
    ipcRenderer.send('drag-end')
  }
})
