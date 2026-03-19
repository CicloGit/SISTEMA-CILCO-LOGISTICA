const fs = require('fs');
const path = require('path');

const pnpmDirectory = path.resolve(__dirname, '../../node_modules/.pnpm');
const tsJestPackage = fs
  .readdirSync(pnpmDirectory)
  .find((entry) => entry.startsWith('ts-jest@'));

if (!tsJestPackage) {
  throw new Error('Unable to locate ts-jest inside node_modules/.pnpm');
}

const tsJestTransform = path.join(
  pnpmDirectory,
  tsJestPackage,
  'node_modules',
  'ts-jest',
);
const tsconfigSpecPath = path.resolve(__dirname, 'tsconfig.spec.json');

module.exports = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: 'src',
  testRegex: '.*\\.spec\\.ts$',
  transform: {
    '^.+\\.(t|j)s$': [tsJestTransform, { tsconfig: tsconfigSpecPath }],
  },
  testEnvironment: 'node',
};
