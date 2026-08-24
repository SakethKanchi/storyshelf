#!/usr/bin/env node
'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const manifestPath = path.join(root, 'manifest.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const dist = path.join(root, 'dist');
const version = manifest.version;
const packageFiles = ['src', 'icons'];
const packageNames = {
  chrome: `storyshelf-chrome-v${version}.zip`,
  firefox: `storyshelf-firefox-v${version}.xpi`,
};

function assertFile(relativePath) {
  const absolutePath = path.join(root, relativePath);
  if (!fs.existsSync(absolutePath)) throw new Error(`Missing package file: ${relativePath}`);
}

function validateManifest(value) {
  for (const script of value.content_scripts.flatMap((entry) => entry.js)) assertFile(script);
  assertFile(value.action.default_popup);
  for (const icon of Object.values(value.icons)) assertFile(icon);
}

function stageTarget(target) {
  const staging = path.join(dist, `.stage-${target}`);
  fs.rmSync(staging, { recursive: true, force: true });
  fs.mkdirSync(staging, { recursive: true });
  for (const entry of packageFiles) fs.cpSync(path.join(root, entry), path.join(staging, entry), { recursive: true });
  const targetManifest = JSON.parse(JSON.stringify(manifest));
  if (target === 'chrome') delete targetManifest.browser_specific_settings;
  fs.writeFileSync(path.join(staging, 'manifest.json'), `${JSON.stringify(targetManifest, null, 2)}\n`);
  return staging;
}

function archive(target, staging) {
  const output = path.join(dist, packageNames[target]);
  fs.rmSync(output, { force: true });
  execFileSync('zip', ['-q', '-r', output, '.'], { cwd: staging, stdio: 'inherit' });
  execFileSync('unzip', ['-tq', output], { stdio: 'inherit' });
  return output;
}

function sha256(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });
validateManifest(manifest);

const artifacts = Object.keys(packageNames).map((target) => {
  const staging = stageTarget(target);
  const output = archive(target, staging);
  fs.rmSync(staging, { recursive: true, force: true });
  return { name: path.basename(output), sha256: sha256(output) };
});

fs.writeFileSync(
  path.join(dist, 'SHA256SUMS.txt'),
  `${artifacts.map(({ name, sha256: digest }) => `${digest}  ${name}`).join('\n')}\n`,
);
console.log(`Built StoryShelf ${version}:`);
for (const artifact of artifacts) console.log(`- ${artifact.name} (${artifact.sha256})`);
