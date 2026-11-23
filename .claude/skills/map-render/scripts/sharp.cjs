const path = require('node:path');

// Also works when called outside the checkout, including via .agents/skills.
const frontend = path.resolve(__dirname, '../../../../imstargg-admin-frontend');
module.exports = require(require.resolve('sharp', { paths: [frontend, __dirname] }));
