#!/usr/bin/env node

/**
 * Yandex Music Enhancer - Cross-platform Patcher & Installer
 * Compatible with Linux, Windows, macOS
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { execSync } = require('child_process');

const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';
const GREEN = '\x1b[32m';
const YELLOW = '\x1b[33m';
const RED = '\x1b[31m';
const CYAN = '\x1b[36m';

function log(msg) {
  console.log(`${CYAN}[YMEnhancer]${RESET} ${msg}`);
}
function success(msg) {
  console.log(`${GREEN}✔ ${msg}${RESET}`);
}
function warn(msg) {
  console.log(`${YELLOW}⚠ ${msg}${RESET}`);
}
function error(msg) {
  console.error(`${RED}✖ ${msg}${RESET}`);
}

const INJECTION_TAG_START = '/* --- YANDEX MUSIC ENHANCER INJECTION START --- */';
const INJECTION_TAG_END = '/* --- YANDEX MUSIC ENHANCER INJECTION END --- */';

function killRunningApp() {
  log('Checking for running instances of Yandex Music...');
  if (process.platform === 'win32') {
    const targets = ['Яндекс Музыка.exe', 'YandexMusic.exe', 'yandex-music.exe'];
    for (const target of targets) {
      try {
        execSync(`taskkill /F /IM "${target}" >nul 2>nul`, { stdio: 'ignore' });
      } catch (e) {}
    }
    try {
      execSync('ping 127.0.0.1 -n 2 >nul', { stdio: 'ignore' });
    } catch (e) {}
  } else if (process.platform === 'linux') {
    try {
      execSync('pkill -9 -f yandexmusic 2>/dev/null || true', { stdio: 'ignore' });
      execSync('killall -9 yandexmusic yandex-music yandex-music-electron 2>/dev/null || true', { stdio: 'ignore' });
    } catch (e) {}
  } else if (process.platform === 'darwin') {
    try {
      execSync('killall -9 "Yandex Music" 2>/dev/null', { stdio: 'ignore' });
    } catch (e) {}
  }
}

function getConfigDir(customConfigDir) {
  if (customConfigDir) return path.resolve(customConfigDir);
  if (process.platform === 'win32') {
    return path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'YandexMusic');
  } else if (process.platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Application Support', 'YandexMusic');
  } else {
    return path.join(os.homedir(), '.config', 'YandexMusic');
  }
}

function findAppAsar(customAppPath) {
  if (customAppPath) {
    const resolved = path.resolve(customAppPath);
    if (fs.existsSync(resolved)) {
      if (fs.statSync(resolved).isDirectory()) {
        const asarInside = path.join(resolved, 'resources', 'app.asar');
        if (fs.existsSync(asarInside)) return asarInside;
        const directAsar = path.join(resolved, 'app.asar');
        if (fs.existsSync(directAsar)) return directAsar;
      }
      return resolved;
    }
  }

  const candidates = [];
  if (process.platform === 'win32') {
    const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    const programFiles = process.env.ProgramFiles || 'C:\\Program Files';
    const programFilesX86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';

    candidates.push(
      path.join(localAppData, 'Programs', 'YandexMusic', 'resources', 'app.asar'),
      path.join(localAppData, 'Programs', 'Яндекс Музыка', 'resources', 'app.asar'),
      path.join(programFiles, 'YandexMusic', 'resources', 'app.asar'),
      path.join(programFiles, 'Яндекс Музыка', 'resources', 'app.asar'),
      path.join(programFilesX86, 'YandexMusic', 'resources', 'app.asar'),
      path.join(programFilesX86, 'Яндекс Музыка', 'resources', 'app.asar'),
      path.join(localAppData, 'YandexMusic', 'resources', 'app.asar'),
      path.join(localAppData, 'Яндекс Музыка', 'resources', 'app.asar')
    );

    try {
      for (const base of [localAppData, path.join(localAppData, 'Programs')]) {
        for (const name of ['YandexMusic', 'Яндекс Музыка']) {
          const dir = path.join(base, name);
          if (fs.existsSync(dir)) {
            for (const sub of fs.readdirSync(dir)) {
              if (sub.startsWith('app-')) {
                candidates.push(path.join(dir, sub, 'resources', 'app.asar'));
              }
            }
          }
        }
      }
    } catch (e) {}
  } else if (process.platform === 'darwin') {
    candidates.push(
      '/Applications/Yandex Music.app/Contents/Resources/app.asar',
      path.join(os.homedir(), 'Applications', 'Yandex Music.app', 'Contents', 'Resources', 'app.asar')
    );
  } else {
    // Linux
    candidates.push(
      path.join(os.homedir(), '.local', 'share', 'yandex-music', 'resources', 'app.asar'),
      '/opt/yandex-music/resources/app.asar',
      '/usr/lib/yandex-music/resources/app.asar',
      '/usr/share/yandex-music/resources/app.asar',
      path.join(os.homedir(), '.local', 'share', 'flatpak', 'app', 'ru.yandex.YandexMusic', 'current', 'active', 'files', 'yandex-music', 'resources', 'app.asar'),
      '/var/lib/flatpak/app/ru.yandex.YandexMusic/current/active/files/yandex-music/resources/app.asar'
    );
  }

  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function getIndexInjection() {
  return `
${INJECTION_TAG_START}
function setupYmEnhancer(win) {
  const fs = require('fs');
  const os = require('os');
  const path = require('path');
  const { spawn } = require('child_process');

  const getConfigDir = () => {
    if (process.platform === 'win32') {
      return path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'YandexMusic');
    } else if (process.platform === 'darwin') {
      return path.join(os.homedir(), 'Library', 'Application Support', 'YandexMusic');
    } else {
      return path.join(os.homedir(), '.config', 'YandexMusic');
    }
  };

  const configDir = getConfigDir();
  const cssPath = path.join(configDir, 'custom.css');
  const themeJsonPath = path.join(configDir, 'theme.json');
  const caelestiaScheme = path.join(os.homedir(), '.local', 'state', 'caelestia', 'scheme.json');
  const caelestiaFont = path.join(os.homedir(), '.config', 'caelestia', 'shell.json');
  const pywalColors = path.join(os.homedir(), '.cache', 'wal', 'colors.json');

  const hexToRgb = (hex, def = [15, 12, 15]) => {
    if (!hex) return def;
    hex = String(hex).replace('#', '').trim();
    if (hex.length === 6) {
      return [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
    }
    return def;
  };

  const injectStyles = () => {
    try {
      let font = 'YS Text, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif';
      let primary = '#ebbf89';
      let primaryFixed = '#f2cf9e';
      let bgHex = '050301';
      let surfHex = '0a0603';
      let textHex = '#f4e3d1';
      let subtextHex = '#b8a999';
      let outlineHex = '#817365';

      if (!fs.existsSync(themeJsonPath)) {
        try {
          const bundledTheme = path.join(__dirname, 'theme.json');
          if (fs.existsSync(bundledTheme)) {
            fs.copyFileSync(bundledTheme, themeJsonPath);
          }
        } catch (e) {}
      }

      if (fs.existsSync(themeJsonPath)) {
        try {
          const t = JSON.parse(fs.readFileSync(themeJsonPath, 'utf8'));
          if (t.font) font = t.font;
          if (t.primary) {
            primary = t.primary;
            primaryFixed = t.primaryHover || t.primary;
          }
          if (t.colors) {
            if (t.colors.primary) primary = t.colors.primary;
            if (t.colors.primaryHover) primaryFixed = t.colors.primaryHover;
            if (t.colors.background) bgHex = t.colors.background;
            if (t.colors.surface) surfHex = t.colors.surface;
            if (t.colors.text) textHex = t.colors.text;
            if (t.colors.subtext) subtextHex = t.colors.subtext;
            if (t.colors.outline) outlineHex = t.colors.outline;
          }
        } catch (e) {}
      } else if (fs.existsSync(caelestiaScheme)) {
        try {
          const sc = JSON.parse(fs.readFileSync(caelestiaScheme, 'utf8')).colours || {};
          if (sc.primary) primary = '#' + sc.primary;
          if (sc.primaryFixed) primaryFixed = '#' + sc.primaryFixed; else primaryFixed = primary;
          if (sc.background) bgHex = sc.background;
          if (sc.surface) surfHex = sc.surface;
          if (sc.text) textHex = '#' + sc.text;
          if (sc.subtext1) subtextHex = '#' + sc.subtext1;
          if (sc.outline) outlineHex = '#' + sc.outline;
          if (fs.existsSync(caelestiaFont)) {
            const fd = JSON.parse(fs.readFileSync(caelestiaFont, 'utf8'));
            if (fd && fd.appearance && fd.appearance.font && fd.appearance.font.body && fd.appearance.font.body.family) {
              font = fd.appearance.font.body.family;
            }
          }
        } catch (e) {}
      } else if (fs.existsSync(pywalColors)) {
        try {
          const pw = JSON.parse(fs.readFileSync(pywalColors, 'utf8'));
          if (pw.colors && pw.colors.color1) primary = pw.colors.color1;
          if (pw.colors && pw.colors.color3) primaryFixed = pw.colors.color3;
          if (pw.special && pw.special.background) bgHex = pw.special.background;
          if (pw.special && pw.special.foreground) textHex = pw.special.foreground;
        } catch (e) {}
      }

      const [rBg, gBg, bBg] = hexToRgb(bgHex, [5, 3, 1]);
      const [rSurf, gSurf, bSurf] = hexToRgb(surfHex, [10, 6, 3]);

      let customCss = '';
      if (fs.existsSync(cssPath)) {
        try {
          customCss = fs.readFileSync(cssPath, 'utf8');
        } catch (e) {}
      }
      if (!customCss) {
        try {
          const bundledCss = path.join(__dirname, 'custom.css');
          if (fs.existsSync(bundledCss)) {
            customCss = fs.readFileSync(bundledCss, 'utf8');
          }
        } catch (e) {}
      }

      const isDefaultFont = !font || font.startsWith('YS Text');
      const fontFaceRule = (!isDefaultFont && font && !font.includes(','))
        ? \`
          @font-face { font-family: 'YS Text'; src: local('\${font}'); }
          @font-face { font-family: 'YSMusic Headline'; src: local('\${font}'); }
        \`
        : '';

      const fullCss = \`
        \${fontFaceRule}
        :root {
          --g-font-family-sans: '\${font}', sans-serif;
          --g-text-body-font-family: '\${font}', sans-serif;
          --g-text-caption-font-family: '\${font}', sans-serif;
          --g-text-display-font-family: '\${font}', sans-serif;
          --g-text-header-font-family: '\${font}', sans-serif;
          --g-text-subheader-font-family: '\${font}', sans-serif;
          --ym-font-family-text: '\${font}', sans-serif;
          --ym-font-heading: '\${font}', sans-serif;
          --ym-font-text: '\${font}', sans-serif;

          --sys-primary: \${primary};
          --sys-primary-hover: \${primaryFixed};
          --sys-text: \${textHex};
          --sys-subtext: \${subtextHex};
          --sys-outline: \${outlineHex};
          --sys-glass-bg: rgba(\${rBg}, \${gBg}, \${bBg}, 0.70);
          --sys-glass-surface: rgba(\${rSurf}, \${gSurf}, \${bSurf}, 0.60);
          --sys-glass-player: rgba(\${rSurf}, \${gSurf}, \${bSurf}, 0.75);
          --sys-glass-popover: rgba(\${rSurf}, \${gSurf}, \${bSurf}, 0.85);

          --ym-background-color-primary-enabled-basic: rgba(\${rBg}, \${gBg}, \${bBg}, 0.70);
          --ym-background-color-primary-enabled-content: transparent;
          --ym-background-color-primary-enabled-header: rgba(\${rSurf}, \${gSurf}, \${bSurf}, 0.60);
          --ym-background-color-primary-enabled-player: rgba(\${rSurf}, \${gSurf}, \${bSurf}, 0.75);
          --ym-background-color-primary-enabled-popover: rgba(\${rSurf}, \${gSurf}, \${bSurf}, 0.85);
          --ym-background-color-primary-enabled-menu: rgba(\${rSurf}, \${gSurf}, \${bSurf}, 0.85);

          --ym-controls-color-primary-default-enabled: \${primary};
          --ym-controls-color-primary-default-hovered: \${primaryFixed};
          --ym-controls-color-primary-outline-selected_stroke: \${primary};
          --ym-slider-color-primary-enabled: \${primary};
          --ym-slider-color-primary-progress: \${primary};
          --ym-logo-color-primary-variant: \${primary};
          --ym-logo-color-primary-player: \${primary};
          --ym-logo-color-primary-text: \${primary};
          --text-color-accent: \${primary};
        }
        \${!isDefaultFont ? \`
        body, [class*="Text_root"], [class*="titleRoot"], [class*="Typography"] {
          font-family: '\${font}', sans-serif !important;
        }
        \` : ''}
        \${customCss}
      \`;

      if (win && win.webContents && !win.webContents.isDestroyed()) {
        win.webContents.insertCSS(fullCss);
      }
    } catch (e) {
      console.warn('[Enhancer] CSS injection error:', e);
    }
  };

  win.webContents.on('did-finish-load', injectStyles);
  win.webContents.on('dom-ready', injectStyles);
  win.webContents.on('did-navigate', injectStyles);
  win.webContents.on('did-navigate-in-page', injectStyles);

  try {
    if (fs.existsSync(cssPath)) fs.watchFile(cssPath, { interval: 800 }, injectStyles);
    if (fs.existsSync(themeJsonPath)) fs.watchFile(themeJsonPath, { interval: 800 }, injectStyles);
    if (fs.existsSync(caelestiaScheme)) fs.watchFile(caelestiaScheme, { interval: 800 }, injectStyles);
  } catch (e) {}

  let cavaProc = null;
  const isWindows = process.platform === 'win32';
  let cavaBin = null;

  if (!isWindows) {
    if (fs.existsSync('/usr/bin/cava')) cavaBin = '/usr/bin/cava';
    else if (fs.existsSync('/usr/local/bin/cava')) cavaBin = '/usr/local/bin/cava';
  } else {
    const localCava = path.join(configDir, 'cava.exe');
    if (fs.existsSync(localCava)) cavaBin = localCava;
  }

  if (cavaBin) {
    try {
      const cavaTmpConf = path.join(os.tmpdir(), 'ym_cava_desktop.conf');
      const inputMethod = isWindows ? 'wasapi' : 'pulse';
      const conf = [
        '[general]',
        'bars = 64',
        'framerate = 60',
        '[input]',
        \`method = \${inputMethod}\`,
        'source = auto',
        '[output]',
        'method = raw',
        'raw_target = /dev/stdout',
        'data_format = ascii',
        'ascii_max_range = 100',
        'bar_delimiter = 59',
        'frame_delimiter = 10',
        '[smoothing]',
        'noise_reduction = 70',
        'monstercat = 1',
        'gravity = 110',
        ''
      ].join('\\n');
      fs.writeFileSync(cavaTmpConf, conf, 'utf8');

      cavaProc = spawn(cavaBin, ['-p', cavaTmpConf], { stdio: ['ignore', 'pipe', 'ignore'] });
      let buf = '';
      if (cavaProc && cavaProc.stdout) {
        cavaProc.stdout.on('data', (chunk) => {
          buf += chunk.toString('utf8');
          const lines = buf.split('\\n');
          buf = lines.pop();
          for (const line of lines) {
            if (!line.trim()) continue;
            const vals = line.split(';').filter(Boolean).map(Number);
            if (vals.length > 0 && !win.isDestroyed()) {
              win.webContents.send('ym-cava-stream', vals);
            }
          }
        });
      }
      if (cavaProc) {
        cavaProc.on('error', () => {});
      }
    } catch (e) {}
  }

  win.on('closed', () => {
    if (cavaProc) {
      try { cavaProc.kill(); } catch (e) {}
    }
  });
}

try {
  const electronMod = require('electron');
  electronMod.ipcMain.on('get-audio-hub-script', (event) => {
    const fs = require('fs');
    const os = require('os');
    const path = require('path');
    const configDir = process.platform === 'win32'
      ? path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'YandexMusic')
      : (process.platform === 'darwin'
          ? path.join(os.homedir(), 'Library', 'Application Support', 'YandexMusic')
          : path.join(os.homedir(), '.config', 'YandexMusic'));
    const hubScript = path.join(configDir, 'audio_hub.js');
    try {
      event.returnValue = fs.readFileSync(hubScript, 'utf8');
    } catch (e) {
      event.returnValue = '';
    }
  });
  electronMod.ipcMain.on('save-theme-color', (event, hex) => {
    const fs = require('fs');
    const os = require('os');
    const path = require('path');
    const configDir = process.platform === 'win32'
      ? path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'YandexMusic')
      : (process.platform === 'darwin'
          ? path.join(os.homedir(), 'Library', 'Application Support', 'YandexMusic')
          : path.join(os.homedir(), '.config', 'YandexMusic'));
    const themeJsonPath = path.join(configDir, 'theme.json');
    try {
      let data = {};
      if (fs.existsSync(themeJsonPath)) {
        try { data = JSON.parse(fs.readFileSync(themeJsonPath, 'utf8')); } catch (e) {}
      }
      data.primary = hex;
      if (!data.colors) data.colors = {};
      data.colors.primary = hex;
      data.colors.primaryHover = hex;
      fs.writeFileSync(themeJsonPath, JSON.stringify(data, null, 2), 'utf8');
    } catch (e) {}
  });
} catch (e) {}
${INJECTION_TAG_END}
`;
}

function getPreloadInjection() {
  return `
${INJECTION_TAG_START}
(() => {
  if (typeof window !== 'undefined' && window !== window.top) return;

  try {
    let code = '';
    try {
      code = electron.ipcRenderer.sendSync('get-audio-hub-script');
    } catch (e) {}

    if (!code) {
      try {
        const fs = require('fs');
        const path = require('path');
        const bundled = path.join(__dirname, 'audio_hub.js');
        if (fs.existsSync(bundled)) {
          code = fs.readFileSync(bundled, 'utf8');
        }
      } catch (e) {}
    }

    if (code) {
      const executeHub = () => {
        try {
          if (typeof electron !== 'undefined' && electron.webFrame && typeof electron.webFrame.executeJavaScript === 'function') {
            electron.webFrame.executeJavaScript(code).catch(() => {});
          } else {
            const fn = new Function('window', 'document', code);
            fn(window, document);
          }
          if (typeof window.initAudioHub === 'function') {
            window.initAudioHub();
          }
        } catch (err) {
          console.error('[Enhancer] Failed to execute audio hub script:', err);
        }
      };

      if (document.readyState === 'loading') {
        window.addEventListener('DOMContentLoaded', executeHub, { once: true });
      } else {
        executeHub();
      }
    }
  } catch (e) {
    console.warn('[Enhancer] Failed to load audio hub:', e);
  }

  try {
    electron.ipcRenderer.on('ym-cava-stream', (_event, data) => {
      window.postMessage({ type: 'ym-cava-data', data }, '*');
    });
    window.addEventListener('message', (event) => {
      if (event.data && event.data.type === 'ym-save-theme-color' && event.data.hex) {
        try {
          electron.ipcRenderer.send('save-theme-color', event.data.hex);
        } catch (e) {}
      }
    });
  } catch (e) {}
})();
${INJECTION_TAG_END}
`;
}

// Built-in Pure Node.js ASAR extractor (zero external npm dependencies, instant speed)
function extractAsarPure(asarPath, destDir) {
  const fd = fs.openSync(asarPath, 'r');
  try {
    const buf = Buffer.alloc(16);
    fs.readSync(fd, buf, 0, 16, 0);
    const headerPayloadSize = buf.readUInt32LE(4);
    const totalHeaderSize = 8 + headerPayloadSize;
    const jsonLen = buf.readUInt32LE(12);
    const jsonBuf = Buffer.alloc(jsonLen);
    fs.readSync(fd, jsonBuf, 0, jsonLen, 16);
    const header = JSON.parse(jsonBuf.toString('utf8'));

    function extractDir(tree, currentDir) {
      fs.mkdirSync(currentDir, { recursive: true });
      for (const [name, node] of Object.entries(tree.files || {})) {
        const fullPath = path.join(currentDir, name);
        if (node.files) {
          extractDir(node, fullPath);
        } else {
          const fileBuf = Buffer.alloc(node.size);
          fs.readSync(fd, fileBuf, 0, node.size, totalHeaderSize + Number(node.offset));
          fs.writeFileSync(fullPath, fileBuf);
        }
      }
    }
    extractDir(header, destDir);
  } finally {
    fs.closeSync(fd);
  }
}

// Built-in Pure Node.js ASAR packer (zero external npm dependencies, instant speed)
function packAsarPure(srcDir, destAsar) {
  const fileList = [];
  function walk(currentDir, relDir = '') {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const ent of entries) {
      const full = path.join(currentDir, ent.name);
      const rel = relDir ? relDir + '/' + ent.name : ent.name;
      if (ent.isDirectory()) {
        walk(full, rel);
      } else if (ent.isFile()) {
        const stat = fs.statSync(full);
        fileList.push({ full, rel, size: stat.size });
      }
    }
  }
  walk(srcDir);

  const header = { files: {} };
  let currentOffset = 0;
  for (const f of fileList) {
    const parts = f.rel.split('/');
    let cur = header.files;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (i === parts.length - 1) {
        cur[part] = { size: f.size, offset: String(currentOffset) };
        currentOffset += f.size;
      } else {
        if (!cur[part]) cur[part] = { files: {} };
        cur = cur[part].files;
      }
    }
  }

  const jsonStr = JSON.stringify(header);
  const jsonBuf = Buffer.from(jsonStr, 'utf8');
  const jsonLen = jsonBuf.length;
  const padding = (4 - (jsonLen % 4)) % 4;
  const headerPayloadSize = 8 + jsonLen + padding;

  const headerBuf = Buffer.alloc(16 + jsonLen + padding);
  headerBuf.writeUInt32LE(4, 0);
  headerBuf.writeUInt32LE(headerPayloadSize, 4);
  headerBuf.writeUInt32LE(headerPayloadSize - 4, 8);
  headerBuf.writeUInt32LE(jsonLen, 12);
  jsonBuf.copy(headerBuf, 16);

  const outFd = fs.openSync(destAsar, 'w');
  try {
    fs.writeSync(outFd, headerBuf);

    const chunkBuf = Buffer.alloc(1024 * 1024);
    for (const f of fileList) {
      const inFd = fs.openSync(f.full, 'r');
      try {
        let bytesRead = 0;
        let pos = 0;
        while ((bytesRead = fs.readSync(inFd, chunkBuf, 0, chunkBuf.length, pos)) > 0) {
          fs.writeSync(outFd, chunkBuf, 0, bytesRead);
          pos += bytesRead;
        }
      } finally {
        fs.closeSync(inFd);
      }
    }
  } finally {
    fs.closeSync(outFd);
  }
}

function extractAsar(asarPath, destDir) {
  log(`Extracting ${asarPath} to temporary directory...`);
  try {
    extractAsarPure(asarPath, destDir);
    return;
  } catch (errPure) {
    warn(`Pure JS extraction warning: ${errPure.message}. Attempting CLI fallback...`);
  }

  try {
    execSync(`npx --yes @electron/asar extract "${asarPath}" "${destDir}"`, { stdio: 'inherit' });
  } catch (e) {
    try {
      execSync(`npx --yes asar extract "${asarPath}" "${destDir}"`, { stdio: 'inherit' });
    } catch (e2) {
      throw new Error(`Failed to extract asar archive: ${e2.message}`);
    }
  }
}

function packAsar(srcDir, asarPath) {
  log(`Repacking modified files to ${asarPath}...`);
  try {
    packAsarPure(srcDir, asarPath);
    return;
  } catch (errPure) {
    warn(`Pure JS packing warning: ${errPure.message}. Attempting CLI fallback...`);
  }

  try {
    execSync(`npx --yes @electron/asar pack "${srcDir}" "${asarPath}"`, { stdio: 'inherit' });
  } catch (e) {
    try {
      execSync(`npx --yes asar pack "${srcDir}" "${asarPath}"`, { stdio: 'inherit' });
    } catch (e2) {
      throw new Error(`Failed to pack asar archive: ${e2.message}`);
    }
  }
}

function patchFiles(unpackedDir) {
  const indexPath = path.join(unpackedDir, 'index.js');
  const preloadPath = path.join(unpackedDir, 'preload.js');

  if (!fs.existsSync(indexPath) || !fs.existsSync(preloadPath)) {
    throw new Error('Could not find index.js or preload.js inside extracted asar!');
  }

  log('Patching index.js...');
  let indexCode = fs.readFileSync(indexPath, 'utf8');

  // Strip previous injection if present
  if (indexCode.includes(INJECTION_TAG_START)) {
    const re = new RegExp(`${escapeRegex(INJECTION_TAG_START)}[\\s\\S]*?${escapeRegex(INJECTION_TAG_END)}`, 'g');
    indexCode = indexCode.replace(re, '');
    indexCode = indexCode.replace(/\n\s*setupYmEnhancer\(window\);/g, '');
  }

  // Strip legacy un-tagged injections (e.g. injectCustomization with hardcoded Minecraft font)
  if (indexCode.includes('const injectCustomization = () => {')) {
    const startIdx = indexCode.indexOf('const injectCustomization = () => {');
    const endAnchor = 'electron.app.on("before-quit"';
    const endIdx = indexCode.indexOf(endAnchor, startIdx);
    if (startIdx !== -1 && endIdx !== -1) {
      indexCode = indexCode.slice(0, startIdx) + indexCode.slice(endIdx);
    }
  }

  // Hook setupYmEnhancer into window creation
  const windowCreationPattern = /const\s+window\s*=\s*await\s+createWindow\(\);/;
  if (windowCreationPattern.test(indexCode)) {
    indexCode = indexCode.replace(
      windowCreationPattern,
      'const window = await createWindow();\n  setupYmEnhancer(window);'
    );
  } else {
    // Fallback: hook inside handleWindowLifecycleEvents
    const lifecyclePattern = /const\s+handleWindowLifecycleEvents\s*=\s*\(window\)\s*=>\s*\{/;
    if (lifecyclePattern.test(indexCode)) {
      indexCode = indexCode.replace(
        lifecyclePattern,
        'const handleWindowLifecycleEvents = (window) => {\n  setupYmEnhancer(window);'
      );
    } else {
      warn('Could not find standard createWindow or handleWindowLifecycleEvents anchor in index.js, appending setup hook.');
    }
  }

  indexCode += '\n' + getIndexInjection();
  fs.writeFileSync(indexPath, indexCode, 'utf8');

  log('Patching preload.js...');
  let preloadCode = fs.readFileSync(preloadPath, 'utf8');

  // Strip previous injection if present
  if (preloadCode.includes(INJECTION_TAG_START)) {
    const re = new RegExp(`${escapeRegex(INJECTION_TAG_START)}[\\s\\S]*?${escapeRegex(INJECTION_TAG_END)}`, 'g');
    preloadCode = preloadCode.replace(re, '');
  }

  // Strip legacy un-tagged injections (e.g. system-font-override, old wave-tuning, old setupAudioHub)
  if (preloadCode.includes('system-font-override')) {
    preloadCode = preloadCode.replace(/\s*const getSystemFont =[\s\S]*?applyFont\(\);/g, '');
  }
  if (preloadCode.includes('setupWaveTuningPill')) {
    preloadCode = preloadCode.replace(/\s*\/\/ Antigravity Wave Tuning Pill Injection[\s\S]*?setupWaveTuningPill\(\);/g, '');
  }
  if (preloadCode.includes('setupAudioHub')) {
    preloadCode = preloadCode.replace(/\s*\/\/ Antigravity Audio Studio Hub loader[\s\S]*?setupAudioHub\(\);/g, '');
  }
  if (preloadCode.includes('ym-cava-stream')) {
    preloadCode = preloadCode.replace(/\s*\/\/ Antigravity Cava stream IPC bridge[\s\S]*?catch \(e\) \{\}/g, '');
  }

  preloadCode += '\n' + getPreloadInjection();
  fs.writeFileSync(preloadPath, preloadCode, 'utf8');

  // Bundle audio_hub.js, custom.css, and theme.json inside asar for bulletproof standalone operation
  const hubSrc = path.join(__dirname, '..', 'src', 'audio_hub.js');
  if (fs.existsSync(hubSrc)) {
    fs.copyFileSync(hubSrc, path.join(unpackedDir, 'audio_hub.js'));
  }
  const cssSrc = path.join(__dirname, '..', 'src', 'custom.css');
  if (fs.existsSync(cssSrc)) {
    fs.copyFileSync(cssSrc, path.join(unpackedDir, 'custom.css'));
  }
  const themeSrc = path.join(__dirname, '..', 'src', 'theme.json');
  if (fs.existsSync(themeSrc)) {
    fs.copyFileSync(themeSrc, path.join(unpackedDir, 'theme.json'));
  }

  // Hook Next.js internal audio graph to enable real native WebAudio DSP
  try {
    const chunksDir = path.join(unpackedDir, 'app', '_next', 'static', 'chunks');
    if (fs.existsSync(chunksDir)) {
      const findFiles = (dir) => {
        let results = [];
        for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, item.name);
          if (item.isDirectory()) results = results.concat(findFiles(full));
          else if (item.name.endsWith('.js')) results.push(full);
        }
        return results;
      };

      for (const file of findFiles(chunksDir)) {
        let content = fs.readFileSync(file, 'utf8');
        if (content.includes('this.sourceNode=this.context.createMediaElementSource')) {
          log(`Hooking WebAudio pipeline in chunk: ${path.basename(file)}...`);
          if (content.includes('this.config=t,this.connectNodes(),(window.__ymAudioGraphs=')) {
            content = content.replace(
              /this\.config=t,this\.connectNodes\(\),\(window\.__ymAudioGraphs=.*?\),window\.__ymHookGraph&&window\.__ymHookGraph\(this\)/,
              'this.config=t,this.connectNodes(),(window.__ymAudioGraphs=window.__ymAudioGraphs||[]).push(this),window.__ymActiveGraph=this,this.audioElement&&this.audioElement.addEventListener&&this.audioElement.addEventListener("play",function(){window.__ymActiveGraph=this;window.__ymCapturedAudio=this.audioElement}.bind(this)),window.__ymHookGraph&&window.__ymHookGraph(this)'
            );
          } else {
            content = content.replace(
              'this.config=t,this.connectNodes()',
              'this.config=t,this.connectNodes(),(window.__ymAudioGraphs=window.__ymAudioGraphs||[]).push(this),window.__ymActiveGraph=this,this.audioElement&&this.audioElement.addEventListener&&this.audioElement.addEventListener("play",function(){window.__ymActiveGraph=this;window.__ymCapturedAudio=this.audioElement}.bind(this)),window.__ymHookGraph&&window.__ymHookGraph(this)'
            );
          }
          fs.writeFileSync(file, content, 'utf8');
          break;
        }
      }
    }
  } catch (err) {
    warn(`Could not hook Next.js chunk: ${err.message}`);
  }
}

function escapeRegex(string) {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function findAppExe(asarPath) {
  if (process.platform !== 'win32') return null;
  const appDir = path.dirname(path.dirname(asarPath));
  const candidates = [
    path.join(appDir, 'Яндекс Музыка.exe'),
    path.join(appDir, 'YandexMusic.exe'),
    path.join(appDir, 'yandex-music.exe')
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  try {
    const entries = fs.readdirSync(appDir);
    for (const ent of entries) {
      if (ent.endsWith('.exe') && !ent.toLowerCase().includes('uninstall') && !ent.toLowerCase().includes('elevate')) {
        return path.join(appDir, ent);
      }
    }
  } catch (e) {}
  return null;
}

function patchExeIntegrity(exePath, newAsarHash) {
  if (!fs.existsSync(exePath)) return;
  log(`Configuring Windows Electron executable: ${path.basename(exePath)}...`);

  const backupExe = exePath + '.orig';
  if (!fs.existsSync(backupExe)) {
    log(`Creating safe backup at: ${backupExe}`);
    fs.copyFileSync(exePath, backupExe);
  }

  let exeBuf = fs.readFileSync(exePath);
  let modified = false;

  // 1. Flip Electron Fuse: EnableEmbeddedAsarIntegrityValidation
  const sentinel = Buffer.from('dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX', 'utf8');
  const fusePos = exeBuf.indexOf(sentinel);
  if (fusePos !== -1) {
    const fuse4Pos = fusePos + 38;
    if (exeBuf[fuse4Pos] === 0x31) {
      exeBuf[fuse4Pos] = 0x30;
      modified = true;
      log('Adjusted Electron Fuse: EnableEmbeddedAsarIntegrityValidation -> disabled');
    }
  }

  // 2. Synchronize embedded SHA256 hash if present in executable resources
  const integrityPrefix = Buffer.from('INTEGRITY', 'utf8');
  const intPos = exeBuf.indexOf(integrityPrefix);
  if (intPos !== -1) {
    const searchSlice = exeBuf.slice(intPos, intPos + 500).toString('utf8');
    const hashMatch = searchSlice.match(/[a-f0-9]{64}/i);
    if (hashMatch) {
      const oldHashPos = exeBuf.indexOf(hashMatch[0], intPos);
      if (oldHashPos !== -1) {
        if (exeBuf.slice(oldHashPos, oldHashPos + 64).toString('ascii') !== newAsarHash) {
          exeBuf.write(newAsarHash, oldHashPos, 'ascii');
          modified = true;
          log(`Synchronized embedded SHA256 integrity hash in ${path.basename(exePath)}`);
        }
      }
    }
  }

  if (modified) {
    for (let attempt = 1; attempt <= 6; attempt++) {
      try {
        fs.writeFileSync(exePath, exeBuf);
        break;
      } catch (err) {
        if (attempt === 6) throw err;
        const end = Date.now() + 600;
        while (Date.now() < end) {}
      }
    }
  } else {
    log(`Executable ${path.basename(exePath)} is already correctly configured`);
  }
}

function install(options) {
  killRunningApp();

  const asarPath = findAppAsar(options.appPath);
  if (!asarPath) {
    error('Could not find Yandex Music (app.asar)!');
    console.log('\nMake sure official Yandex Music Desktop is installed on your computer:');
    if (process.platform === 'win32') {
      console.log('  👉 Download for Windows: https://music.yandex.ru/download');
      console.log('     (or install via Microsoft Store)');
    } else {
      console.log('  👉 Install on Linux: yay -S yandex-music-electron (AUR), deb package or Flatpak');
    }
    console.log('\nIf installed in a custom directory, run:');
    console.log('  node scripts/patcher.js install --app-path "path/to/resources/app.asar"\n');
    process.exit(1);
  }

  const configDir = getConfigDir(options.configPath);
  log(`Found application ASAR: ${BOLD}${asarPath}${RESET}`);
  log(`Target configuration directory: ${BOLD}${configDir}${RESET}`);

  // Create config directory
  fs.mkdirSync(configDir, { recursive: true });

  // Copy assets from src
  const repoRoot = path.resolve(__dirname, '..');
  const srcDir = path.join(repoRoot, 'src');

  const cssSrc = path.join(srcDir, 'custom.css');
  const hubSrc = path.join(srcDir, 'audio_hub.js');
  const themeSrc = path.join(srcDir, 'theme.json');

  const cssDest = path.join(configDir, 'custom.css');
  const hubDest = path.join(configDir, 'audio_hub.js');
  const themeDest = path.join(configDir, 'theme.json');

  log('Deploying enhancement scripts and styles...');
  if (fs.existsSync(cssSrc)) fs.copyFileSync(cssSrc, cssDest);
  if (fs.existsSync(hubSrc)) fs.copyFileSync(hubSrc, hubDest);
  if (fs.existsSync(themeSrc) && !fs.existsSync(themeDest)) fs.copyFileSync(themeSrc, themeDest);

  // Backup app.asar if orig doesn't exist
  const backupPath = asarPath + '.orig';
  if (!fs.existsSync(backupPath)) {
    log(`Creating safe backup at: ${backupPath}`);
    fs.copyFileSync(asarPath, backupPath);
  } else {
    log(`Safe backup already exists at: ${backupPath}`);
  }

  // Temporary unpacking directory
  const tmpDir = path.join(os.tmpdir(), `ym_enhancer_build_${Date.now()}`);
  fs.mkdirSync(tmpDir, { recursive: true });

  try {
    extractAsar(fs.existsSync(backupPath) ? backupPath : asarPath, tmpDir);
    patchFiles(tmpDir);
    packAsar(tmpDir, asarPath);

    if (process.platform === 'win32') {
      const asarBytes = fs.readFileSync(asarPath);
      const newAsarHash = crypto.createHash('sha256').update(asarBytes).digest('hex');
      const exePath = findAppExe(asarPath);
      if (exePath) {
        patchExeIntegrity(exePath, newAsarHash);
      }
    }

    success('Yandex Music has been successfully patched with Enhancer v1.0.0!');
    log(`Restart Yandex Music to enjoy the new Glassmorphic theme & Audio Studio Hub.`);
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch (e) {}
  }
}

function restore(options) {
  killRunningApp();

  const asarPath = findAppAsar(options.appPath);
  if (!asarPath) {
    error('Could not find Yandex Music app.asar to restore!');
    process.exit(1);
  }

  const backupPath = asarPath + '.orig';
  if (!fs.existsSync(backupPath)) {
    error(`Original backup not found at ${backupPath}. Cannot restore.`);
    process.exit(1);
  }

  log(`Restoring pristine ${backupPath} -> ${asarPath}...`);
  fs.copyFileSync(backupPath, asarPath);

  if (process.platform === 'win32') {
    const exePath = findAppExe(asarPath);
    if (exePath) {
      const backupExe = exePath + '.orig';
      if (fs.existsSync(backupExe)) {
        log(`Restoring pristine ${backupExe} -> ${exePath}...`);
        fs.copyFileSync(backupExe, exePath);
      }
    }
  }

  success('Successfully restored original unpatched Yandex Music!');
}

function main() {
  const args = process.argv.slice(2);
  const command = args[0] || 'install';

  const options = {
    appPath: null,
    configPath: null
  };

  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--app-path' && args[i + 1]) options.appPath = args[++i];
    if (args[i] === '--config-path' && args[i + 1]) options.configPath = args[++i];
  }

  console.log(`\n${BOLD}${CYAN}=== YANDEX MUSIC ENHANCER ===${RESET}\n`);

  if (command === 'install') {
    install(options);
  } else if (command === 'uninstall' || command === 'restore') {
    restore(options);
  } else {
    console.log(`Usage: node patcher.js [install | uninstall | restore] [--app-path <path>] [--config-path <path>]`);
  }
}

if (require.main === module) {
  main();
}

module.exports = {
  findAppAsar,
  getConfigDir,
  extractAsarPure,
  packAsarPure,
  patchFiles,
  install,
  restore
};
