import { defineConfig } from 'vite';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

// App version shown on the home page: major.minor from package.json, the
// patch is the git commit count, so every pushed commit gets a higher number
// (CI checks out the full history for this — see deploy.yml).
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const git = (args, fallback) => {
  try {
    return execSync(`git ${args}`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return fallback;
  }
};
const [major, minor] = pkg.version.split('.');
const buildNumber = git('rev-list --count HEAD', '0');
const commit = git('rev-parse --short HEAD', 'unknown');

export default defineConfig(({ command }) => ({
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(`${major}.${minor}.${buildNumber}${command === 'serve' ? '-dev' : ''}`),
    __APP_COMMIT__: JSON.stringify(commit),
    __APP_BUILD_TIME__: JSON.stringify(new Date().toISOString()),
  },
  server: {
    host: true,
    port: 5000,
    strictPort: true,
    allowedHosts: ['.ts.net', 'localhost'],
    hmr: {
      protocol: 'wss',
      host: '20180089nb.flicker-broadnose.ts.net',
      clientPort: 443,
    },
  },
}));
