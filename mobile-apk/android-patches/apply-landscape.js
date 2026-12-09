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

function ensureAttrInTag(xml, tagName, attrName, attrValue) {
  const tagRegex = new RegExp(`<${tagName}\\b([^>]*)>`, 'm');
  const match = xml.match(tagRegex);
  if (!match) return { xml, changed: false, found: false };

  const fullTag = match[0];
  const attrs = match[1];
  const attrRegex = new RegExp(`\\b${attrName}="[^"]*"`);

  let updatedTag;
  if (attrRegex.test(attrs)) {
    updatedTag = fullTag.replace(attrRegex, `${attrName}="${attrValue}"`);
  } else {
    updatedTag = `<${tagName}${attrs}\n        ${attrName}="${attrValue}">`;
  }

  if (updatedTag === fullTag) {
    return { xml, changed: false, found: true };
  }

  return {
    xml: xml.replace(fullTag, updatedTag),
    changed: true,
    found: true,
  };
}

function main() {
  if (!fs.existsSync(MANIFEST_PATH)) {
    console.warn(`[apply-landscape] AndroidManifest.xml not found at ${MANIFEST_PATH}. Run "npx cap add android" first.`);
    process.exit(0);
  }

  let xml = fs.readFileSync(MANIFEST_PATH, 'utf8');
  const changes = [];

  const appHw = ensureAttrInTag(xml, 'application', 'android:hardwareAccelerated', 'true');
  xml = appHw.xml;
  if (appHw.changed) changes.push('application: hardwareAccelerated="true"');

  const appClear = ensureAttrInTag(xml, 'application', 'android:usesCleartextTraffic', 'true');
  xml = appClear.xml;
  if (appClear.changed) changes.push('application: usesCleartextTraffic="true"');

  const actOrient = ensureAttrInTag(xml, 'activity', 'android:screenOrientation', 'sensorLandscape');
  xml = actOrient.xml;
  if (actOrient.changed) changes.push('activity: screenOrientation="sensorLandscape"');

  fs.writeFileSync(MANIFEST_PATH, xml, 'utf8');

  if (changes.length > 0) {
    console.log(`[apply-landscape] Patched AndroidManifest.xml:\n  - ${changes.join('\n  - ')}`);
  } else {
    console.log('[apply-landscape] AndroidManifest.xml already configured for landscape + WebGL hardware acceleration.');
  }
}

main();
