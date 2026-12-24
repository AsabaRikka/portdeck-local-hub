import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {
  ROOT_DIR,
  normalizePath,
  normalizeProjectInput,
} from '../server/core/store.js';
import { hasStartableCommand } from '../server/core/runtimeContext.js';
import {
  extractDistinctiveScriptTokens,
  matchProcessesToProjects,
} from '../server/services/liveDetector/matcher.js';
import {
  detectNodePackageProject,
  detectPythonWebProject,
  detectStaticHtmlProject,
} from '../server/services/scanner/strategies.js';

test('store facade exports normalizePath and normalizeProjectInput', () => {
  assert.equal(normalizePath('E:\\Demo\\App\\'), normalizePath('e:/demo/app'));

  const pDefault = normalizeProjectInput({ name: 'Demo', path: path.join(ROOT_DIR, 'demo') });
  assert.equal(pDefault.autoStart, false);
  assert.equal(pDefault.pinned, false);
  assert.equal(pDefault.version, '1.0.0');

  const pCustom = normalizeProjectInput({
    name: 'AutoApp',
    path: path.join(ROOT_DIR, 'auto-app'),
    autoStart: true,
    pinned: true,
  });
  assert.equal(pCustom.autoStart, true);
  assert.equal(pCustom.pinned, true);
});

test('hasStartableCommand excludes self hub and static-only projects', () => {
  assert.equal(
    hasStartableCommand({
      path: ROOT_DIR,
      combinedCommand: 'npm run dev',
      frontend: { command: 'vite' },
      backend: { enabled: true, command: 'node server/index.js' },
    }),
    false
  );

  assert.equal(
    hasStartableCommand({
      path: path.join(ROOT_DIR, 'static-only'),
      combinedCommand: '',
      frontend: { type: 'static-html', command: '' },
      backend: { enabled: false, command: '' },
    }),
    false
  );

  assert.equal(
    hasStartableCommand({
      path: path.join(ROOT_DIR, 'vite-app'),
      combinedCommand: '',
      frontend: { type: 'dev-server', command: 'npm run dev' },
      backend: { enabled: false, command: '' },
    }),
    true
  );

  assert.equal(
    hasStartableCommand({
      path: path.join(ROOT_DIR, 'py-api'),
      combinedCommand: '',
      frontend: { type: 'integrated', command: '' },
      backend: { enabled: true, command: 'python server.py' },
    }),
    true
  );
});

test('liveDetector matcher identifies project by path and distinctive token', () => {
  const projPath = path.join(ROOT_DIR, 'sample-web');
  const projects = [
    {
      id: 'prj_1',
      name: 'Sample Web',
      path: projPath,
      category: 'python-web',
      frontend: { type: 'integrated', command: '', port: 8501 },
      backend: { enabled: true, command: 'python launch_dashboard.py', port: 8501 },
      combinedCommand: '',
    },
  ];

  assert.deepEqual(extractDistinctiveScriptTokens(projects[0]), ['launch_dashboard.py']);

  const osProcs = [
    {
      pid: 9999,
      ppid: 100,
      name: 'python.exe',
      CommandLine: `python "${path.join(projPath, 'launch_dashboard.py')}"`,
      normCmd: `python "${path.join(projPath, 'launch_dashboard.py')}"`.replace(/\\/g, '/').toLowerCase(),
      portHosts: new Map([[8501, '127.0.0.1']]),
      ports: [8501],
    },
  ];

  const { matchesByProject, unmatchedProcesses } = matchProcessesToProjects(
    osProcs,
    projects,
    new Set(),
    ROOT_DIR
  );
  assert.equal(unmatchedProcesses.length, 0);
  assert.equal(matchesByProject.get('prj_1')?.backend?.detectedPort, 8501);
});

test('scanner strategies facade exports all strategy functions', () => {
  assert.equal(typeof detectNodePackageProject, 'function');
  assert.equal(typeof detectPythonWebProject, 'function');
  assert.equal(typeof detectStaticHtmlProject, 'function');
});
