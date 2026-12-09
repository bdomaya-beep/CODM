#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');

const MANIFEST_PATH = path.resolve(
  __dirname,
  '..',
  'android',
  'app',
  'src',
  'main',
  'AndroidManifest.xml'
);

if (!fs.existsSync(MANIFEST_PATH)) {
  console.log('[mobile-apk] AndroidManifest.xml not found yet (run android:init first).');
  process.exit(0);
}

let xml = fs.readFileSync(MANIFEST_PATH, 'utf8');
let changed = false;

// 1. Allow HTTP LAN servers (e.g., http://192.168.1.x:8080) alongside HTTPS cloud servers
if (!xml.includes('android:usesCleartextTraffic')) {
  xml = xml.replace('<application', '<application\n        android:usesCleartextTraffic="true"');
  changed = true;
}

// 2. Lock MainActivity to Landscape for authentic CODM mobile gameplay
if (!xml.includes('android:screenOrientation')) {
  xml = xml.replace(
    'android:name=".MainActivity"',
    'android:name=".MainActivity"\n            android:screenOrientation="sensorLandscape"'
  );
  changed = true;
}

if (changed) {
  fs.writeFileSync(MANIFEST_PATH, xml, 'utf8');
  console.log('[mobile-apk] Patched AndroidManifest.xml (sensorLandscape + cleartext LAN enabled).');
} else {
  console.log('[mobile-apk] AndroidManifest.xml already configured.');
}
