const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const test = require('node:test');

const root = path.join(__dirname, '..');
const dist = path.join(root, 'dist');
const version = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8')).version;

function manifestFrom(archive) {
  return JSON.parse(execFileSync('unzip', ['-p', archive, 'manifest.json'], { encoding: 'utf8' }));
}

test('build emits browser-safe Chrome and Firefox archives', () => {
  execFileSync(process.execPath, ['scripts/build.js'], { cwd: root, stdio: 'pipe' });

  const chrome = path.join(dist, `storyshelf-chrome-v${version}.zip`);
  const firefox = path.join(dist, `storyshelf-firefox-v${version}.zip`);
  assert.ok(fs.existsSync(chrome));
  assert.ok(fs.existsSync(firefox));

  const chromeManifest = manifestFrom(chrome);
  const firefoxManifest = manifestFrom(firefox);
  assert.equal(chromeManifest.browser_specific_settings, undefined);
  assert.equal(firefoxManifest.browser_specific_settings.gecko.id, 'storyshelf@local.invalid');
});
