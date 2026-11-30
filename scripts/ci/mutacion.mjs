import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const casos = [
  ['ci-scope.mjs', "if (event !== 'pull_request')", "if (event === 'pull_request')", 'solo los documentos conocidos'],
  ['imagen.mjs', "if (ref !== 'refs/heads/main')", "if (ref === 'refs/heads/main')", 'solo la integración autorizada'],
  ['imagen.mjs', "if (evento !== 'push')", "if (evento === 'push')", 'solo la integración autorizada'],
];
for (const [nombre, original, mutante, prueba] of casos) {
  const copia = mkdtempSync(join(tmpdir(), 'imagen-mutacion-'));
  try {
    for (const dir of ['scripts/ci','tests']) cpSync(dir, join(copia, dir), {recursive:true});
    const archivo = join(copia, 'scripts/ci', nombre);
    const fuente = readFileSync(archivo, 'utf8');
    if (fuente.split(original).length !== 2) throw new Error('Revisar el objetivo de mutación en ' + nombre);
    writeFileSync(archivo, fuente.replace(original, mutante));
    const resultado = spawnSync(process.execPath, ['--test','--test-reporter=tap','tests/ci.test.mjs'], {cwd:copia,encoding:'utf8'});
    if (resultado.status !== 1 || !resultado.stdout.split('\n').some(linea => /^not ok \d+ - /.test(linea) && linea.includes(prueba))) {
      throw new Error('La prueba esperada no detectó la mutación de ' + original);
    }
    console.log('Mutante detectado en ' + nombre + ' por «' + prueba + '».');
  } finally {
    rmSync(copia, {recursive:true,force:true});
  }
}
