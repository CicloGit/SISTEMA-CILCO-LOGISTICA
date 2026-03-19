const fs = require('fs');
const path = require('path');

const pnpmDirectory = path.resolve(__dirname, '../../../node_modules/.pnpm');
const jestPackage = fs
  .readdirSync(pnpmDirectory)
  .find((entry) => entry.startsWith('jest@'));

if (!jestPackage) {
  throw new Error('Unable to locate jest inside node_modules/.pnpm');
}

const jestBin = path.join(
  pnpmDirectory,
  jestPackage,
  'node_modules',
  'jest',
  'bin',
  'jest.js',
);

process.argv = ['node', jestBin, ...process.argv.slice(2)];
require(jestBin);
