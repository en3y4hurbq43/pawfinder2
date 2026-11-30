import { spawnSync } from 'node:child_process';

const env = { ...process.env, PAWFINDER_EXPO_HOSTING: '1' };
for (const args of [
  ['node_modules/expo/bin/cli', 'export', '--platform', 'web', '--output-dir', 'dist-expo'],
  ['scripts/pwa.mjs', 'dist-expo/client', 'dist-expo/server'],
]) {
  const result = spawnSync(process.execPath, args, { env, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
