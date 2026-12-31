// ZeusPanel desktop shell (Windows via electron-builder NSIS).
// The built SPA is served from a loopback-only static server so BrowserRouter,
// absolute asset paths and the service-worker-free native shell behave exactly
// like the web build. Origin is http://127.0.0.1:47821 (add it to backend
// CORS_ORIGINS; it is included by default). If that port is busy an ephemeral
// port is used and the server address can still be set on the login screen.
const { app, BrowserWindow, shell } = require('electron')
const http = require('http')
const fs = require('fs')
const path = require('path')

const DIST = path.join(__dirname, '..', 'dist')
const PREFERRED_PORT = 47821
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ico': 'image/x-icon',
  '.map': 'application/json', '.txt': 'text/plain',
}

function serveStatic(req, res) {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0])
  const candidate = path.normalize(path.join(DIST, urlPath))
  const insideDist = candidate === DIST || candidate.startsWith(DIST + path.sep)
  const file = insideDist && fs.existsSync(candidate) && fs.statSync(candidate).isFile()
    ? candidate
    : path.join(DIST, 'index.html') // SPA fallback
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(500); res.end('ZeusPanel failed to load'); return }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': file.endsWith('index.html') ? 'no-cache' : 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    })
    res.end(data)
  })
}

function startServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer(serveStatic)
    server.once('error', err => {
      if (err.code === 'EADDRINUSE') server.listen(0, '127.0.0.1', () => resolve(server))
      else reject(err)
    })
    server.listen(PREFERRED_PORT, '127.0.0.1', () => resolve(server))
  })
}

let mainWindow = null
async function createWindow() {
  const server = await startServer()
  const { port } = server.address()
  mainWindow = new BrowserWindow({
    width: 1440, height: 900, minWidth: 360, minHeight: 560,
    title: 'ZeusPanel', backgroundColor: '#12141f', autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  })
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  mainWindow.on('closed', () => { mainWindow = null; server.close() })
  await mainWindow.loadURL(`http://127.0.0.1:${port}/`)
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => { if (mainWindow) { mainWindow.focus() } })
  app.whenReady().then(createWindow)
  app.on('window-all-closed', () => app.quit())
}
