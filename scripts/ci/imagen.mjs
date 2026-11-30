import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { run } from './ci-scope.mjs';

export function publicar(evento, ref, base, head, cwd = process.cwd()) {
  if (ref !== 'refs/heads/main') return false;
  if (evento === 'workflow_dispatch') return true;
  if (evento !== 'push') return false;
  if (![base, head].every(sha => typeof sha === 'string' && /^[a-f0-9]{40}$/.test(sha))) {
    throw new Error('Faltan los SHA del push de integración');
  }
  const args = base === '0'.repeat(40)
    ? ['ls-tree', '-r', '--name-only', '-z', head]
    : ['diff', '--no-renames', '--name-only', '-z', base, head, '--'];
  const rutas = execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }).split('\0');
  return rutas.some(ruta => ruta === 'Dockerfile' || ruta.startsWith('fuentes/') || ruta === '.github/workflows/imagen.yml');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { GITHUB_EVENT_NAME: evento, BASE_SHA: base, HEAD_SHA: head, BEFORE, GITHUB_SHA, GITHUB_REF, GITHUB_OUTPUT } = process.env;
  const alcance = run(['--event', evento, '--base', base || 'none', '--head', head || 'none', '--config', 'scripts/ci/mapa.json']);
  const publica = publicar(evento, GITHUB_REF, BEFORE, GITHUB_SHA);
  console.log(JSON.stringify({ ...alcance, publicar: publica }));
  appendFileSync(GITHUB_OUTPUT, 'modo=' + alcance.mode + '\npublicar=' + publica + '\n');
}
