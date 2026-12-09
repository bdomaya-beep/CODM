#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

const MOBILE_ROOT = path.resolve(__dirname, '..');
const WEB_SRC_DIR = path.resolve(MOBILE_ROOT, '..', 'web');
const MOBILE_UI_DIR = path.join(MOBILE_ROOT, 'mobile-ui');
const WWW_OUT_DIR = path.join(MOBILE_ROOT, 'www');

const CLIENT_FILES = ['index.html', 'styles.css', 'manifest.webmanifest', 'sw.js'];
const CLIENT_DIRS = ['src', 'assets'];
const BLOCKED_EXT = new Set(['.md', '.bat', '.ps1', '.log', '.yaml', '.yml']);
const BLOCKED_NAMES = new Set([
  'serve.js',
  'serve.ps1',
  'package.json',
  'package-lock.json',
  'Dockerfile',
  'render.yaml',
  'railway.json',
]);

function copyDirRecursive(srcDir, dstDir) {
  if (!fs.existsSync(srcDir)) return 0;
  fs.mkdirSync(dstDir, { recursive: true });
  let count = 0;
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const srcPath = path.join(srcDir, entry.name);
    const dstPath = path.join(dstDir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'data' || entry.name === 'node_modules') continue;
      count += copyDirRecursive(srcPath, dstPath);
    } else if (entry.isFile()) {
      if (BLOCKED_NAMES.has(entry.name)) continue;
      if (BLOCKED_EXT.has(path.extname(entry.name).toLowerCase())) continue;
      fs.copyFileSync(srcPath, dstPath);
      count++;
    }
  }
  return count;
}

function main() {
  if (!fs.existsSync(WEB_SRC_DIR)) {
    console.error(`[mobile-apk] Error: web directory not found at ${WEB_SRC_DIR}`);
    process.exit(1);
  }

  fs.rmSync(WWW_OUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(WWW_OUT_DIR, { recursive: true });

  let copied = 0;
  for (const rel of CLIENT_FILES) {
    const src = path.join(WEB_SRC_DIR, rel);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(WWW_OUT_DIR, rel));
      copied++;
    }
  }
  for (const dir of CLIENT_DIRS) {
    copied += copyDirRecursive(path.join(WEB_SRC_DIR, dir), path.join(WWW_OUT_DIR, dir));
  }

  // Copy dedicated Mobile APK UI overlay & native bridge
  fs.copyFileSync(
    path.join(MOBILE_UI_DIR, 'mobile-apk-ui.css'),
    path.join(WWW_OUT_DIR, 'mobile-apk-ui.css')
  );
  fs.copyFileSync(
    path.join(MOBILE_UI_DIR, 'mobile-apk-bridge.js'),
    path.join(WWW_OUT_DIR, 'mobile-apk-bridge.js')
  );
  copied += 2;

  // Inject Mobile APK CSS, Bridge, and optional default Cross-Platform Server URL
  const indexPath = path.join(WWW_OUT_DIR, 'index.html');
  let html = fs.readFileSync(indexPath, 'utf8');

  const serverUrl = String(
    process.env.CODM_SERVER_URL || process.env.NEXT_PUBLIC_CODM_SERVER_URL || ''
  )
    .trim()
    .replace(/\/+$/, '');

  const headInject = [
    '  <link rel="stylesheet" href="./mobile-apk-ui.css">',
    '  <script>window.CODM_IS_MOBILE_APK = true;</script>',
    serverUrl
      ? `  <script>window.CODM_DEFAULT_SERVER_URL = ${JSON.stringify(serverUrl).replace(/</g, '\\u003c')};</script>`
      : '',
    '  <script src="./mobile-apk-bridge.js"></script>',
  ]
    .filter(Boolean)
    .join('\n');

  if (html.includes('</head>')) {
    html = html.replace('</head>', `${headInject}\n</head>`);
  } else {
    html = `${headInject}\n${html}`;
  }
  fs.writeFileSync(indexPath, html, 'utf8');

  console.log(`[mobile-apk] Prepared ${copied} files in ${WWW_OUT_DIR}`);
  if (serverUrl) {
    console.log(`[mobile-apk] Baked cross-platform CODM_DEFAULT_SERVER_URL: ${serverUrl}`);
  } else {
    console.log(
      '[mobile-apk] No CODM_SERVER_URL set — players can set their Server URL anytime in-game under SETTINGS.'
    );
  }
}

main();
