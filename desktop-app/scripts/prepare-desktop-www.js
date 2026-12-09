#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

const DESKTOP_ROOT = path.resolve(__dirname, '..');
const WEB_SRC_DIR = path.resolve(DESKTOP_ROOT, '..', 'web');
const OUT_DIR = path.join(DESKTOP_ROOT, 'app-web');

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
    console.error(`[desktop-app] Error: web directory not found at ${WEB_SRC_DIR}`);
    process.exit(1);
  }

  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(OUT_DIR, { recursive: true });

  let copied = 0;
  for (const rel of CLIENT_FILES) {
    const src = path.join(WEB_SRC_DIR, rel);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(OUT_DIR, rel));
      copied++;
    }
  }
  for (const dir of CLIENT_DIRS) {
    copied += copyDirRecursive(path.join(WEB_SRC_DIR, dir), path.join(OUT_DIR, dir));
  }

  const serverUrl = String(
    process.env.CODM_SERVER_URL || process.env.NEXT_PUBLIC_CODM_SERVER_URL || ''
  )
    .trim()
    .replace(/\/+$/, '');

  const indexPath = path.join(OUT_DIR, 'index.html');
  let html = fs.readFileSync(indexPath, 'utf8');
  const inject = [
    '  <script>window.CODM_IS_DESKTOP_APP = true;</script>',
    serverUrl
      ? `  <script>window.CODM_DEFAULT_SERVER_URL = ${JSON.stringify(serverUrl).replace(/</g, '\\u003c')};</script>`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  if (html.includes('</head>')) {
    html = html.replace('</head>', `${inject}\n</head>`);
  } else {
    html = `${inject}\n${html}`;
  }
  fs.writeFileSync(indexPath, html, 'utf8');

  console.log(`[desktop-app] Synced ${copied} files to ${OUT_DIR}`);
  if (serverUrl) {
    console.log(`[desktop-app] Baked cross-platform CODM_DEFAULT_SERVER_URL: ${serverUrl}`);
  }
}

main();
