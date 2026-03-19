const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..', '..');
const rootEnv = path.join(rootDir, '.env');
const rootEnvExample = path.join(rootDir, '.env.example');
const dbEnv = path.join(rootDir, 'packages', 'database', '.env');

function resolveSourceEnv() {
  if (fs.existsSync(rootEnv)) {
    return rootEnv;
  }
  if (fs.existsSync(rootEnvExample)) {
    return rootEnvExample;
  }
  throw new Error('No .env or .env.example found at repository root.');
}

function main() {
  const source = resolveSourceEnv();
  const sourceContent = fs.readFileSync(source, 'utf8');

  if (fs.existsSync(dbEnv)) {
    const currentContent = fs.readFileSync(dbEnv, 'utf8');
    if (currentContent === sourceContent) {
      console.log('Database .env already synchronized.');
      return;
    }
  }

  fs.writeFileSync(dbEnv, sourceContent, 'utf8');
  console.log(`Synchronized environment file to ${dbEnv}`);
}

main();
