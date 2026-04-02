const fs = require('fs');
const path = require('path');

function ensureExpoModuleScriptsTsconfigAlias() {
  const packageDir = path.join(process.cwd(), 'node_modules', 'expo-module-scripts');
  const source = path.join(packageDir, 'tsconfig.base.json');
  const alias = path.join(packageDir, 'tsconfig.base');
  const packageJsonPath = path.join(packageDir, 'package.json');

  if (!fs.existsSync(source) || fs.existsSync(alias)) {
    // continue to export patch even if alias already exists
  } else {
    fs.copyFileSync(source, alias);
    console.log('[postinstall] created expo-module-scripts/tsconfig.base alias');
  }

  if (!fs.existsSync(packageJsonPath)) {
    return;
  }

  const raw = fs.readFileSync(packageJsonPath, 'utf8');
  const json = JSON.parse(raw);

  if (!json.exports || typeof json.exports !== 'object') {
    return;
  }

  if (!json.exports['./tsconfig.base']) {
    json.exports['./tsconfig.base'] = './tsconfig.base.json';
    fs.writeFileSync(packageJsonPath, `${JSON.stringify(json, null, 2)}\n`, 'utf8');
    console.log('[postinstall] added expo-module-scripts tsconfig.base export');
  }
}

function patchExpoSqliteTsconfigExtends() {
  const sqliteTsconfigPath = path.join(
    process.cwd(),
    'node_modules',
    'expo-sqlite',
    'tsconfig.json'
  );

  if (!fs.existsSync(sqliteTsconfigPath)) {
    return;
  }

  const original = fs.readFileSync(sqliteTsconfigPath, 'utf8');
  const updated = original
    .replace(/\s*"extends":\s*"expo-module-scripts\/tsconfig\.base(?:\.json)?",?\n/g, '\n')
    .replace(/\s*"extends":\s*"\.\.\/expo-module-scripts\/tsconfig\.base\.json",?\n/g, '\n');

  if (updated === original) {
    return;
  }

  fs.writeFileSync(sqliteTsconfigPath, updated, 'utf8');
  console.log('[postinstall] removed expo-sqlite tsconfig extends path');
}

try {
  ensureExpoModuleScriptsTsconfigAlias();
  patchExpoSqliteTsconfigExtends();
} catch (error) {
  console.warn('[postinstall] compatibility fix failed:', error?.message || error);
}
