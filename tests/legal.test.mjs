// Links legais (18/12/2026): cada link para termos/privacidade/ajuda aponta para um ficheiro e uma secção que existem.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = [...fs.readdirSync(raiz).filter(f => f.endsWith('.html')), ...fs.readdirSync(raiz, { withFileTypes: true }).filter(d => d.isDirectory() && !/^(node_modules|tests|vendor|supabase|\.)/.test(d.name)).flatMap(d => fs.readdirSync(path.join(raiz, d.name)).filter(f => f.endsWith('.html')).map(f => d.name + '/' + f))];
const ids = f => new Set([...fs.readFileSync(path.join(raiz, f), 'utf8').matchAll(/id="([^"]+)"/g)].map(m => m[1]));
let ok = 0, mal = [];
for (const f of html) {
    const s = fs.readFileSync(path.join(raiz, f), 'utf8');
    for (const m of s.matchAll(/href="((?:\.\.\/)?(?:termos|privacidade|ajuda)\.html)(#[^"$]*)?"/g)) {
        const alvo = path.normalize(path.join(path.dirname(f), m[1])), sec = (m[2] || '').slice(1);
        if (!fs.existsSync(path.join(raiz, alvo))) mal.push(f + ' → ' + m[0] + ' (sem ficheiro)');
        else if (sec && !ids(alvo).has(sec)) mal.push(f + ' → ' + m[0] + ' (sem secção)');
        else ok++;
    }
}
const priv = fs.existsSync(path.join(raiz, 'privacidade.html')) && /termos\.html#privacidade/.test(fs.readFileSync(path.join(raiz, 'privacidade.html'), 'utf8'));
console.log(mal.length ? '✗ links partidos: ' + mal.join('; ') : '✓ ' + ok + ' links legais apontam para ficheiro e secção que existem');
console.log(priv ? '✓ /privacidade.html leva à secção Privacidade dos termos' : '✗ falta /privacidade.html');
const errados = mal.length + (priv ? 0 : 1);
console.log(`\n${2 - (mal.length ? 1 : 0) - (priv ? 0 : 1)} certos, ${errados ? (mal.length ? 1 : 0) + (priv ? 0 : 1) : 0} errados`);
process.exit(errados ? 1 : 0);
