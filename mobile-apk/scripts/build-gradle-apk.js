#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const MOBILE_ROOT = path.resolve(__dirname, '..');
const ANDROID_DIR = path.join(MOBILE_ROOT, 'android');
const OUT_DIR = path.join(MOBILE_ROOT, 'output');

if (!fs.existsSync(ANDROID_DIR)) {
  console.error('[mobile-apk] android/ folder not found. Run "npm run android:init" first.');
  process.exit(1);
}

const isWin = process.platform === 'win32';
const gradlew = isWin ? 'gradlew.bat' : './gradlew';
const res = spawnSync(gradlew, ['assembleDebug'], {
  cwd: ANDROID_DIR,
  stdio: 'inherit',
  shell: isWin,
});

if (res.status !== 0) {
  process.exit(res.status || 1);
}

const builtApk = path.join(ANDROID_DIR, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
if (!fs.existsSync(builtApk)) {
  console.error(`[mobile-apk] Expected APK not found at ${builtApk}`);
  process.exit(1);
}

fs.mkdirSync(OUT_DIR, { recursive: true });
const finalApk = path.join(OUT_DIR, 'mini-codm-mobile.apk');
fs.copyFileSync(builtApk, finalApk);
console.log(`\n[mobile-apk] SUCCESS! Installable Android APK ready at:\n  ${finalApk}\n`);
