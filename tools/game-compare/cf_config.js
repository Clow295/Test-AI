const fs = require("fs"), vm = require("vm");
const code = fs.readFileSync(process.argv[2], "utf8");
const sandbox = { BR: {}, window: {}, console: { log() {}, warn() {}, error() {} }, localStorage: { getItem() { return null; }, setItem() {} }, location: { search: "" }, navigator: {}, document: {} };
sandbox.window = sandbox;
vm.createContext(sandbox);
try { vm.runInContext(code, sandbox, { timeout: 2000 }); } catch (e) { console.error("ERR", e.message); }
const C = sandbox.BR.CONFIG || sandbox.CONFIG || (sandbox.BR && Object.values(sandbox.BR).find(v => v && v.startCoins));
console.log(JSON.stringify(C, (k, v) => typeof v === "function" ? "[fn]" : v, 1));
