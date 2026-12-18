import { spawn } from "node:child_process";

const isWin = process.platform === "win32";
const npmCmd = isWin ? "npm.cmd" : "npm";

function startProcess(name, args) {
  const child = spawn(npmCmd, args, {
    stdio: "inherit",
    shell: isWin,
  });
  child.on("exit", (code) => {
    if (code && code !== 0) {
      console.error(`[${name}] exited with code ${code}`);
    }
  });
  return child;
}

const server = startProcess("server", ["run", "dev:server"]);
const client = startProcess("client", ["run", "dev:client"]);

function shutdown() {
  server.kill("SIGINT");
  client.kill("SIGINT");
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
