// Tìm playwright-core: node_modules cục bộ → biến PLAYWRIGHT_CORE → vài chỗ đã cài sẵn trên máy. (npm 11 + node 26 đang lỗi nên không ép `npm install`.)
const fs = require('fs');
const path = require('path');
const os = require('os');
function load() {
  const tries = [
    () => require('playwright-core'),
    process.env.PLAYWRIGHT_CORE && (() => require(process.env.PLAYWRIGHT_CORE)),
    () => require(path.join(os.homedir(), '.t3/runtime/versions/0.1.9/node_modules/playwright-core')),
    () => require(path.join(os.homedir(), '.npm-global/lib/node_modules/rea-agents/node_modules/playwright-core')),
    () => require('/usr/lib/chatgpt/resources/cua_node/lib/node_modules/playwright-core'),
  ].filter(Boolean);
  for (const t of tries) { try { return t(); } catch (e) { /* thử tiếp */ } }
  throw new Error('Không tìm thấy playwright-core. Cài: npm i playwright-core (trong tools/playtest) hoặc đặt PLAYWRIGHT_CORE=/đường/dẫn/playwright-core');
}
function chromePath() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  for (const p of ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium']) if (fs.existsSync(p)) return p;
  return undefined;
}
module.exports = { load, chromePath };
