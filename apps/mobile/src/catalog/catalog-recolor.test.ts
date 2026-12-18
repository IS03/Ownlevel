/**
 * F4.1 PR 4 · Recolor D5 (b) sobre imágenes sintéticas generadas en el test (nunca del proveedor). Corre los tests de
 * `scripts/catalog/test_recolor.py`: con el entorno de Pillow fijado si existe (`~/Developer/OWNLEVEL-local/
 * catalog-venv`, u OWNLEVEL_CATALOG_PYTHON); si no, con python3 del sistema, donde los casos con archivos se saltean
 * y quedan los del algoritmo puro.
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from '@jest/globals';

const scripts = join(__dirname, '..', '..', 'scripts', 'catalog');
const venv = process.env.OWNLEVEL_CATALOG_PYTHON ?? join(homedir(), 'Developer', 'OWNLEVEL-local', 'catalog-venv', 'bin', 'python');
const python = existsSync(venv) ? venv : 'python3';
const available = spawnSync(python, ['--version']).status === 0;

describe('recolor.py', () => {
  (available ? it : it.skip)('pasa sus tests sobre imágenes sintéticas', () => {
    const result = spawnSync(python, ['-B', '-m', 'unittest', 'discover', '-s', scripts, '-p', 'test_*.py'], {
      cwd: scripts,
      encoding: 'utf8',
      env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' },
      timeout: 60_000,
    });
    expect(`${result.stderr}`).toMatch(/\nOK/);
    expect(result.status).toBe(0);
  });
});
