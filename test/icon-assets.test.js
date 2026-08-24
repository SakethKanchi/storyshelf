const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const root = path.join(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));

function pngDimensions(filePath) {
  const bytes = fs.readFileSync(filePath);
  assert.equal(bytes.readUInt32BE(0), 0x89504e47);
  assert.equal(bytes.readUInt32BE(4), 0x0d0a1a0a);
  return {
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
  };
}

test('manifest points to complete StoryShelf icon set', () => {
  assert.deepEqual(manifest.icons, {
    '16': 'icons/icon-16.png',
    '32': 'icons/icon-32.png',
    '48': 'icons/icon-48.png',
    '128': 'icons/icon-128.png',
  });
  assert.deepEqual(manifest.action.default_icon, {
    '16': 'icons/icon-16.png',
    '32': 'icons/icon-32.png',
  });

  for (const file of Object.values(manifest.icons)) {
    assert.ok(fs.existsSync(path.join(root, file)), `${file} is missing`);
  }
});

test('icon PNGs have their declared square dimensions', () => {
  for (const [size, file] of Object.entries(manifest.icons)) {
    assert.deepEqual(pngDimensions(path.join(root, file)), {
      width: Number(size),
      height: Number(size),
    });
  }
});
