const crypto = require('node:crypto');

// Raw RGBA8 pixels of a PNG. ignoreIcc keeps the colors sips tags the PNG with from changing the values.
async function atlasPixels(sharp, path) {
  const { data, info } = await sharp(path, { ignoreIcc: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data };
}

function rgbaSha256(data) {
  return crypto.createHash('sha256').update(data).digest('hex');
}

module.exports = { atlasPixels, rgbaSha256 };

if (require.main === module) {
  const path = process.argv[2];
  if (!path) {
    console.error('usage: node atlas.cjs <png>');
    process.exit(2);
  }
  atlasPixels(require('./sharp.cjs'), path).then(({ width, height, data }) => {
    console.log(JSON.stringify({ width, height, rgbaSha256: rgbaSha256(data) }));
  }).catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
