import { BrowserWindow, desktopCapturer, screen, nativeImage, session, ipcMain } from 'electron'

let mainWindowRef: BrowserWindow | null = null

export function setMainWindowRef(win: BrowserWindow | null) {
  mainWindowRef = win
}

/**
 * 화면 캡처 (getDisplayMedia) - 캡처 헬퍼 창에서 실행
 */
async function captureScreenToDataUrl(): Promise<string> {
  const { width, height } = screen.getPrimaryDisplay().size
  const helper = new BrowserWindow({
    width: 1,
    height: 1,
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  })

  try {
    await helper.loadURL('about:blank')
    const dataUrl = await helper.webContents.executeJavaScript(`
      (async () => {
        const stream = await navigator.mediaDevices.getDisplayMedia({
          video: { width: ${width}, height: ${height}, displaySurface: 'monitor' },
          audio: false,
          preferCurrentTab: false
        });
        const video = document.createElement('video');
        video.srcObject = stream;
        await video.play();
        await new Promise((r) => { video.onloadeddata = r; });
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        canvas.getContext('2d').drawImage(video, 0, 0);
        stream.getTracks().forEach(t => t.stop());
        return canvas.toDataURL('image/png');
      })()
    `)
    return dataUrl
  } finally {
    helper.destroy()
  }
}

/**
 * 창 캡처 (활성 창)
 */
async function captureWindowToDataUrl(): Promise<string> {
  const sources = await desktopCapturer.getSources({
    types: ['window'],
    thumbnailSize: { width: 1920, height: 1080 },
    fetchWindowIcons: false,
  })
  const primary = sources[0]
  if (!primary?.thumbnail) {
    throw new Error('활성 창을 찾을 수 없습니다')
  }
  const png = primary.thumbnail.toPNG()
  return `data:image/png;base64,${png.toString('base64')}`
}

const OVERLAY_HTML = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    html, body { width: 100%; height: 100%; overflow: hidden; cursor: crosshair; }
    body {
      background: rgba(0,0,0,0.3);
      -webkit-app-region: no-drag;
    }
    #selection {
      position: absolute;
      border: 2px solid #0066ff;
      background: rgba(0,102,255,0.15);
      box-shadow: 0 0 0 9999px rgba(0,0,0,0.4);
      pointer-events: none;
    }
    #hint {
      position: fixed;
      bottom: 24px;
      left: 50%;
      transform: translateX(-50%);
      color: white;
      background: rgba(0,0,0,0.7);
      padding: 8px 16px;
      border-radius: 8px;
      font-family: system-ui, sans-serif;
      font-size: 14px;
      pointer-events: none;
    }
    .dark #hint { background: rgba(255,255,255,0.2); }
  </style>
</head>
<body>
  <div id="selection" style="display:none;"></div>
  <div id="hint">영역을 드래그하여 선택하세요. ESC로 취소</div>
  <script>
    const { ipcRenderer } = require('electron');
    const sel = document.getElementById('selection');
    let startX = 0, startY = 0, endX = 0, endY = 0;

    function updateRect() {
      const x = Math.min(startX, endX);
      const y = Math.min(startY, endY);
      const w = Math.abs(endX - startX);
      const h = Math.abs(endY - startY);
      sel.style.left = x + 'px';
      sel.style.top = y + 'px';
      sel.style.width = w + 'px';
      sel.style.height = h + 'px';
    }

    document.addEventListener('mousedown', (e) => {
      startX = endX = e.screenX;
      startY = endY = e.screenY;
      sel.style.display = 'block';
      updateRect();
    });

    document.addEventListener('mousemove', (e) => {
      if (sel.style.display === 'none') return;
      endX = e.screenX;
      endY = e.screenY;
      updateRect();
    });

    document.addEventListener('mouseup', () => {
      if (sel.style.display === 'none') return;
      const x = Math.min(startX, endX);
      const y = Math.min(startY, endY);
      const w = Math.abs(endX - startX);
      const h = Math.abs(endY - startY);
      if (w >= 5 && h >= 5) {
        ipcRenderer.send('capture-overlay:region-selected', { x, y, width: w, height: h });
      }
      sel.style.display = 'none';
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        ipcRenderer.send('capture-overlay:cancel');
      }
    });
  </script>
</body>
</html>
`

/**
 * 부분 캡처 플로우: 화면 캡처 후 오버레이에서 영역 선택, 크롭 후 전달
 */
export async function runPartialCapture(): Promise<void> {
  const win = mainWindowRef
  if (!win?.webContents) return

  // 1. 먼저 전체 화면 캡처
  let fullDataUrl: string
  try {
    fullDataUrl = await captureScreenToDataUrl()
  } catch (err) {
    win.webContents.send('capture:error', '화면 캡처에 실패했습니다')
    return
  }

  const bounds = screen.getPrimaryDisplay().bounds
  const overlay = new BrowserWindow({
    ...bounds,
    x: bounds.x,
    y: bounds.y,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
      sandbox: false,
    },
  })

  overlay.setIgnoreMouseEvents(false)
  overlay.setVisibleOnAllWorkspaces(true)
  await overlay.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(OVERLAY_HTML))
  overlay.show()

  const region = await new Promise<{ x: number; y: number; width: number; height: number } | null>((resolve) => {
    const onSelected = (_e: Electron.IpcMainEvent, rect: { x: number; y: number; width: number; height: number }) => {
      ipcMain.off('capture-overlay:region-selected', onSelected)
      ipcMain.off('capture-overlay:cancel', onCancel)
      resolve(rect)
    }
    const onCancel = () => {
      ipcMain.off('capture-overlay:region-selected', onSelected)
      ipcMain.off('capture-overlay:cancel', onCancel)
      resolve(null)
    }
    ipcMain.once('capture-overlay:region-selected', onSelected)
    ipcMain.once('capture-overlay:cancel', onCancel)
  })

  overlay.destroy()

  if (!region) return

  try {
    // 선택 영역을 캡처 이미지 좌표로 변환 (오버레이/화면 좌표 → 이미지 좌표)
    const cropRect = {
      x: region.x - bounds.x,
      y: region.y - bounds.y,
      width: region.width,
      height: region.height,
    }
    const img = nativeImage.createFromDataURL(fullDataUrl)
    const cropped = img.crop(cropRect)
    const png = cropped.toPNG()
    const base64 = png.toString('base64')
    win.webContents.send('capture:image-received', { base64, mimeType: 'image/png' })
  } catch (err) {
    win.webContents.send('capture:error', '캡처 처리에 실패했습니다')
  }
}

/**
 * 활성 창 캡처
 */
export async function runWindowCapture(): Promise<void> {
  const win = mainWindowRef
  if (!win?.webContents) return

  try {
    const dataUrl = await captureWindowToDataUrl()
    const base64 = dataUrl.replace(/^data:image\/\w+;base64,/, '')
    win.webContents.send('capture:image-received', { base64, mimeType: 'image/png' })
  } catch (err) {
    win.webContents.send('capture:error', '활성 창 캡처에 실패했습니다')
  }
}

export function setupDisplayMediaHandler(): void {
  session.defaultSession.setDisplayMediaRequestHandler(async (_request, callback) => {
    const sources = await desktopCapturer.getSources({
      types: ['screen', 'window'],
      thumbnailSize: { width: 0, height: 0 },
      fetchWindowIcons: false,
    })
    const screenSource = sources.find((s) => s.id.startsWith('screen:'))
    const windowSource = sources.find((s) => s.id.startsWith('window:'))
    const video = screenSource ?? windowSource ?? sources[0]
    if (video) {
      callback({ video })
    } else {
      callback({})
    }
  })
}
