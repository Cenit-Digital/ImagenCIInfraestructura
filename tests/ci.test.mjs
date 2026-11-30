import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { selectScope } from '../scripts/ci/ci-scope.mjs';
import { publicar } from '../scripts/ci/imagen.mjs';

const mapa = JSON.parse(readFileSync(new URL('../scripts/ci/mapa.json', import.meta.url)));
test('solo los documentos conocidos usan la vía rápida', () => {
  const modo = (paths, event = 'pull_request') => selectScope(mapa, paths, {event}).mode;
  assert.equal(modo(['README.md','AGENTS.md']), 'affected');
  for (const path of ['fuentes/a','Dockerfile','README.sh','scripts/sincronizar.sh','nueva.md','.github/workflows/imagen.yml','tests/ci.test.mjs']) {
    assert.equal(modo(['README.md',path]), 'full', path);
  }
  for (const event of ['push','schedule','workflow_dispatch']) assert.equal(modo(['README.md'], event), 'full');
});

test('solo la integración autorizada de fuentes, Dockerfile o workflow publica', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'imagen-ci-'));
  t.after(() => rmSync(cwd, {recursive:true, force:true}));
  const git = (...args) => execFileSync('git',args,{cwd,encoding:'utf8'}).trim();
  git('init','--quiet');
  git('config','user.name','CI'); git('config','user.email','ci@example.invalid');
  function commit(file, text) {
    const ruta = join(cwd,file);
    mkdirSync(dirname(ruta), {recursive:true});
    if (text === null) rmSync(ruta);
    else writeFileSync(ruta,text);
    git('add','-A'); git('commit','--quiet','-m','fixture');
    return git('rev-parse','HEAD');
  }
  const main = 'refs/heads/main';
  let previo = commit('README.md','base');
  const docs = commit('AGENTS.md','reglas');
  assert.equal(publicar('push',main,previo,docs,cwd),false);
  previo = docs;
  for (const [ruta, texto] of [['Dockerfile','FROM scratch'],['fuentes/scripts/herramienta','datos'],['.github/workflows/imagen.yml','ci'],['Dockerfile',null]]) {
    const actual = commit(ruta,texto);
    assert.equal(publicar('push',main,previo,actual,cwd),true,ruta);
    for (const evento of ['schedule','pull_request']) assert.equal(publicar(evento,main,previo,actual,cwd),false);
    assert.equal(publicar('push','refs/heads/otra',previo,actual,cwd),false);
    previo = actual;
  }
  assert.equal(publicar('workflow_dispatch',main,'','',cwd),true);
  assert.equal(publicar('workflow_dispatch','refs/heads/otra','','',cwd),false);
  assert.equal(publicar('push',main,'0'.repeat(40),previo,cwd),true);
  assert.throws(() => publicar('push',main,'no-es-un-sha',previo,cwd));
});
