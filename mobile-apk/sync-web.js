#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT_DIR = __dirname;
const WEB_SRC_DIR = path.resolve(ROOT_DIR, '..', 'web');
const WWW_OUT_DIR = path.join(ROOT_DIR, 'www');

// Strict client-only allowlist (never packages serve.js, data/, *.bat, *.ps1, *.md, Dockerfile, etc.)
const CLIENT_FILES = [
  'index.html',
  'styles.css',
  'manifest.webmanifest',
  'sw.js',
];

const CLIENT_DIRS = [
  'src',
  'assets',
];

const BLOCKED_EXTENSIONS = new Set(['.md', '.bat', '.ps1', '.log']);

function shouldCopyFile(fileName) {
  if (!fileName || fileName.startsWith('.')) return false;
  const ext = path.extname(fileName).toLowerCase();
  if (BLOCKED_EXTENSIONS.has(ext)) return false;
  if (fileName === 'serve.js' || fileName === 'package.json' || fileName === 'package-lock.json') {
    return false;
  }
  return true;
}

function copyDirRecursive(srcDir, dstDir) {
  if (!fs.existsSync(srcDir)) return 0;
  fs.mkdirSync(dstDir, { recursive: true });
  let count = 0;

  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const srcPath = path.join(srcDir, entry.name);
    const dstPath = path.join(dstDir, entry.name);

    if (entry.isDirectory()) {
      if (entry.name === 'data' || entry.name === 'node_modules') continue;
      count += copyDirRecursive(srcPath, dstPath);
    } else if (entry.isFile()) {
      if (!shouldCopyFile(entry.name)) continue;
      fs.copyFileSync(srcPath, dstPath);
      count++;
    }
  }
  return count;
}

function injectRuntimeConfig(indexHtmlPath, { serverUrl, supabaseUrl, supabaseKey }) {
  const lines = [];
  const cleanServer = String(serverUrl || '').trim().replace(/\/+$/, '');
  const cleanSbKey = String(supabaseKey || '').trim();
  const cleanSbUrl = String(supabaseUrl || '').trim().replace(/\/+$/, '') ||
    (cleanSbKey ? 'https://wkerrjjlgzndzsnkqnus.supabase.co' : '');

  if (cleanServer) {
    const safe = JSON.stringify(cleanServer).replace(/</g, '\\u003c');
    lines.push(`  <script>window.CODM_DEFAULT_SERVER_URL = ${safe};</script>`);
  }
  if (cleanSbUrl && cleanSbKey) {
    const safeUrl = JSON.stringify(cleanSbUrl).replace(/</g, '\\u003c');
    const safeKey = JSON.stringify(cleanSbKey).replace(/</g, '\\u003c');
    lines.push(`  <script>window.CODM_SUPABASE_URL = ${safeUrl}; window.CODM_SUPABASE_KEY = ${safeKey};</script>`);
  }

  if (lines.length === 0) return false;

  let html = fs.readFileSync(indexHtmlPath, 'utf8');
  const injection = `${lines.join('\n')}\n`;
  const mainTag = '<script type="module" src="./src/main.js"></script>';

  if (html.includes(mainTag)) {
    html = html.replace(mainTag, `${injection}  ${mainTag}`);
  } else if (html.includes('</head>')) {
    html = html.replace('</head>', `${injection}</head>`);
  } else {
    html = `${injection}${html}`;
  }

  fs.writeFileSync(indexHtmlPath, html, 'utf8');
  return true;
}

function main() {
  if (!fs.existsSync(WEB_SRC_DIR)) {
    console.error(`[sync-web] Error: web source directory not found at ${WEB_SRC_DIR}`);
    process.exit(1);
  }

  // Clean previous www/ bundle completely
  fs.rmSync(WWW_OUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(WWW_OUT_DIR, { recursive: true });

  let copied = 0;

  for (const relFile of CLIENT_FILES) {
    const src = path.join(WEB_SRC_DIR, relFile);
    const dst = path.join(WWW_OUT_DIR, relFile);
    if (fs.existsSync(src) && fs.statSync(src).isFile()) {
      fs.copyFileSync(src, dst);
      copied++;
    } else {
      console.warn(`[sync-web] Warning: expected client file missing: ${relFile}`);
    }
  }

  for (const relDir of CLIENT_DIRS) {
    copied += copyDirRecursive(
      path.join(WEB_SRC_DIR, relDir),
      path.join(WWW_OUT_DIR, relDir)
    );
  }

  const envServerUrl =
    process.env.CODM_SERVER_URL ||
    process.env.NEXT_PUBLIC_CODM_SERVER_URL ||
    process.env.VITE_CODM_SERVER_URL ||
    '';

  // Read ONLY publishable/anon Supabase keys (NEVER read SUPABASE_SERVICE_ROLE_KEY!)
  const envSupabaseKey =
    process.env.CODM_SUPABASE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    '';

  const envSupabaseUrl =
    process.env.CODM_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    '';

  const outIndex = path.join(WWW_OUT_DIR, 'index.html');
  if (fs.existsSync(outIndex)) {
    if (injectRuntimeConfig(outIndex, {
      serverUrl: envServerUrl,
      supabaseUrl: envSupabaseUrl,
      supabaseKey: envSupabaseKey,
    })) {
      if (envServerUrl) console.log(`[sync-web] Injected CODM_DEFAULT_SERVER_URL = ${envServerUrl}`);
      if (envSupabaseKey) console.log(`[sync-web] Injected CODM_SUPABASE_URL + publishable key`);
    }
  }

  console.log(`[sync-web] Staged ${copied} client files into ${WWW_OUT_DIR}`);
}

main();
