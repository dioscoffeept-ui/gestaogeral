// Escala: a app não abre canais em tempo real (pesam na base de dados e nas 200 ligações do plano Free)
// e a vigia avisa acima de 1 s.
import fs from 'node:fs';
let ok = 0, mal = 0;
const testar = (n, c) => { if (c) { ok++; console.log('✓ ' + n); } else { mal++; console.log('✗ ' + n); } };
const linhas = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8').split('\n');
const fora = linhas.filter(l => l.length < 20000 && /postgres_changes|\.channel\(/.test(l));   // a biblioteca minificada é uma linha enorme
testar('nenhum canal em tempo real no código da app', fora.length === 0);
testar('pedidos de acesso continuam a ser vistos a cada 15 s pelo dono', linhas.some(l => /currentRole === 'dono'\) paVer\(\); \}, 15000\)/.test(l)));
const vigia = fs.readFileSync(new URL('../scripts/vigia.mjs', import.meta.url), 'utf8');
testar('vigia: limite de 1 s', /VIGIA_LIMITE_MS \|\| 1000/.test(vigia));
testar('vigia: falha com código de saída (o GitHub avisa por e-mail)', /process\.exit\(1\)/.test(vigia));
const carga = fs.readFileSync(new URL('../scripts/carga.mjs', import.meta.url), 'utf8');
testar('carga: nunca cria reservas (só simular)', !/rpc\('reserva_site',/.test(carga) && /reserva_site_simular/.test(carga));
console.log(`\n${ok} certos, ${mal} errados`);
process.exit(mal ? 1 : 0);
