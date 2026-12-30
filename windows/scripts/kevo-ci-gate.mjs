// Kevo Phase 2 Step 2.8: Single local model CI gate
// Starts llama-server with the Q4_K_M GGUF model pinned in model_download/policy.rs
// (DeepSeek-V4-Pro-Qwen3.5-9B-UNCENSORED-heretic.Q4_K_M.gguf) and runs the whole phrase list through the real kevo_ask path.
// Fails below 95%.
//
// Usage: node scripts/kevo-ci-gate.mjs [phrase|perf|all]  (default: all)
// The Linux workflow runs `phrase` and `perf` BLOCKING in its build job,
// each as its own invocation so perf measures against a fresh llama-server
// (restored Dec 29, 2026 after the report-only streak passed; 5 s product /
// 10 s CI TTFS target unchanged, numbers published every run). This script
// exits non-zero on any suite failure in every mode. See
// docs/KEVO-PERF-GATE.md.

import { spawn } from 'node:child_process';
import { stat, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('../', import.meta.url));
const localAiDir = path.join(root, 'local-ai');
const testsDir = path.join(root, 'tests');

// Step 2.8: One local model (DeepSeek-V4-Pro-Qwen3.5-9B-UNCENSORED-heretic.Q4_K_M.gguf)
const defaultModelName = 'DeepSeek-V4-Pro-Qwen3.5-9B-UNCENSORED-heretic.Q4_K_M.gguf';

async function fileExists(p) {
  try {
    const s = await stat(p);
    return s.isFile();
  } catch {
    return false;
  }
}

async function findLlamaServer() {
  const candidates = [
    path.join(localAiDir, process.platform === 'win32' ? 'llama-server.exe' : 'llama-server'),
    path.join(root, 'target', 'offline-runtime-linux', 'llama-server'),
  ];
  for (const c of candidates) {
    if (await fileExists(c)) return c;
  }
  return null;
}

async function findModelPath() {
  if (process.env.KEVO_MODEL_PATH && (await fileExists(process.env.KEVO_MODEL_PATH))) {
    return process.env.KEVO_MODEL_PATH;
  }
  const candidates = [
    path.join(localAiDir, defaultModelName),
    path.join(localAiDir, 'models', defaultModelName),
    path.join(root, 'models', defaultModelName),
    path.join(root, 'target', defaultModelName),
  ];
  for (const c of candidates) {
    if (await fileExists(c)) return c;
  }
  return null;
}

function checkHealth(port) {
  return new Promise((resolve) => {
    const req = http.get(`http://127.0.0.1:${port}/v1/models`, (res) => {
      resolve(res.statusCode === 200);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(1000, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForServer(port, timeoutMs = 60000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await checkHealth(port)) return true;
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

async function main() {
  console.log('--- Kevo CI Gate: Phase 2 Step 2.8 ---');
  const llamaServer = await findLlamaServer();
  const modelPath = await findModelPath();

  console.log(`llama-server executable: ${llamaServer ?? 'not found'}`);
  console.log(`target Q4_K_M model: ${modelPath ?? 'not found'}`);

  let serverProc = null;
  const port = process.env.KEVO_LLAMA_PORT || '18089';
  const serverUrl = `http://127.0.0.1:${port}`;

  if (!llamaServer || !modelPath) {
    if (process.env.CI) {
      console.error(`::error::llama-server or target ${defaultModelName} not found in CI environment!`);
      process.exit(1);
    } else {
      console.log('Notice: running in mock mode because local-ai assets are not present locally.');
    }
  } else {
    console.log(`Starting llama-server on port ${port} with ${path.basename(modelPath)}...`);
    const serverArgs = [
      '-m',
      modelPath,
      '--jinja',
      '-c',
      // 16384: the full gate prompt (system prompt + 84 tools) is already
      // ~8,650 tokens (PR #340: 8,646-8,670 vs the old 8192 context, so
      // llama-server rejected every request). 16384 leaves headroom for
      // the next voice-tools PRs, which each add ~150-400 prompt tokens.
      '16384',
      '--parallel',
      '1',
      '--threads',
      '4',
      // Chunk cache-reuse via KV shifting (llama.cpp b11380 flag, default
      // off): per-query tool sets move shared schema chunks to new offsets,
      // so prefix matching alone re-prefills them. Min chunk 32 is about one
      // compact tool schema. A hybrid/recurrent model may be unable to
      // shift and simply ignore this; the perf job's published TTFS numbers
      // are the measurement, not an assumption. Production passes the same
      // flag (local_ai.rs residency args).
      '--cache-reuse',
      '32',
      '--port',
      port,
      '--host',
      '127.0.0.1',
    ];

    const templatePath = path.join(localAiDir, 'chat-template.jinja');
    if (await fileExists(templatePath)) {
      serverArgs.push('--chat-template-file', templatePath);
    }

    const env = {
      ...process.env,
      LD_LIBRARY_PATH: localAiDir + (process.env.LD_LIBRARY_PATH ? ':' + process.env.LD_LIBRARY_PATH : ''),
    };

    serverProc = spawn(llamaServer, serverArgs, {
      stdio: ['ignore', 'inherit', 'inherit'],
      env,
    });

    const isReady = await waitForServer(port, 90000);
    if (!isReady) {
      console.error('::error::llama-server did not become ready within 90 seconds.');
      serverProc.kill();
      process.exit(1);
    }
    console.log('llama-server is healthy and ready.');
  }

  const mode = process.argv[2] ?? 'all';
  if (!['phrase', 'perf', 'all'].includes(mode)) {
    console.error(`::error::unknown gate mode "${mode}" (expected phrase, perf or all)`);
    process.exit(2);
  }
  console.log(`gate mode: ${mode}`);
  const allGateTests = [
    { id: 'phrase', name: 'phrase list gate', entry: path.join(testsDir, 'kevo-phrases.test.ts'), out: path.join(testsDir, '.kevo-phrases-gate.mjs') },
    { id: 'perf', name: 'performance & reasoning evaluation suite', entry: path.join(testsDir, 'kevo-performance.test.ts'), out: path.join(testsDir, '.kevo-perf-gate.mjs') },
  ];
  const gateTests = allGateTests.filter((g) => mode === 'all' || g.id === mode);

  try {
    for (const gate of gateTests) {
      console.log(`Bundling ${gate.name} (${path.basename(gate.entry)})...`);
      await build({
        entryPoints: [gate.entry],
        bundle: true,
        platform: 'node',
        format: 'esm',
        target: 'node20',
        packages: 'external',
        loader: { '.css': 'empty' },
        outfile: gate.out,
      });

      console.log(`Executing ${gate.name}...`);
      const runnerEnv = {
        ...process.env,
        KEVO_CI_GATE: '1',
      };
      if (serverProc) {
        runnerEnv.KEVO_LLAMA_SERVER_URL = serverUrl;
      }

      const testChild = spawn(process.execPath, ['--test', gate.out], {
        stdio: 'inherit',
        env: runnerEnv,
      });

      const [exitCode, signal] = await new Promise((resolve) => {
        testChild.on('close', (code, sig) => resolve([code, sig]));
      });

      if (exitCode !== 0) {
        // A signal-killed child (e.g. OOM) closes with code=null;
        // process.exitCode = null would reset it and silently pass.
        console.error(
          `::error::${gate.name} failed with exit code ${exitCode}` +
            (signal ? ` (killed by signal ${signal})` : '') +
            '.',
        );
        process.exitCode = exitCode ?? 1;
        return;
      }
      console.log(`${gate.name} passed successfully!`);
    }
  } finally {
    for (const gate of allGateTests) {
      await rm(gate.out, { force: true });
    }
    if (serverProc) {
      console.log('Shutting down llama-server...');
      serverProc.kill('SIGTERM');
      await new Promise((r) => setTimeout(r, 1000));
      // .killed is true as soon as SIGTERM is sent; check whether the
      // process actually exited before escalating.
      if (serverProc.exitCode === null && serverProc.signalCode === null) {
        serverProc.kill('SIGKILL');
      }
    }
  }
}

await main();
