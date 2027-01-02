const { mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { withDangerousMod } = require('expo/config-plugins');

// One transparent pixel.
const EMPTY = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNgYGBgAAAABQABeqhXUAAAAABJRU5ErkJggg==';

/**
 * On Android, expo-blur puts grain over what it blurs, with no way to turn it off. It makes the blur a little gray, so
 * its end is a line. The grain is the picture `blue_noise`, and a picture of the app wins over one of a library.
 */
module.exports = (config) =>
  withDangerousMod(config, [
    'android',
    (config) => {
      const folder = join(config.modRequest.platformProjectRoot, 'app/src/main/res/drawable-nodpi');
      mkdirSync(folder, { recursive: true });
      writeFileSync(join(folder, 'blue_noise.png'), Buffer.from(EMPTY, 'base64'));
      return config;
    },
  ]);
