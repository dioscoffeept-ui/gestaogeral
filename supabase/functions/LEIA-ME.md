# Edge Functions guardadas para revisão

Estas funções **não são publicadas automaticamente** a partir daqui. São publicadas à mão, no projeto Supabase `brisrzuvvxkkzhmhsgro`, só depois de aprovadas pelo dono.

- `stripe-webhook`: versão 16, a publicar antes de ligar o live.
  - O plano vem dos metadados `plano`/`periodo` dos links e das subscrições; o valor pago só serve de recurso.
  - Os eventos de teste nunca ativam planos quando a chave é live.
- `stripe-planos`: desativada a 28/12/2026 (responde 410; já não cria produtos nem guarda preços antigos). Pode ser apagada no painel do Supabase. O plano único paga-se por MB WAY ou transferência.
  - Pode ser repetida sem duplicar nada.
  - Só grava os links na `app_config` com `{"gravar": true}`.

## Domínios próprios dos clientes (sites por modelo)

O cliente liga o domínio na app (Site → Usar o meu domínio): cria no fornecedor dele os 4 registos A do "@"
(185.199.108-111.153) e o CNAME do "www" para `dioscoffeept-ui.github.io`. Estes registos não mexem no e-mail
(MX, SPF, DMARC). O Dio'Stock nunca altera o DNS do cliente.

Para pôr o site no ar no domínio, o passo `scripts/dominios.mjs` (no fluxo "Páginas dos cartões", de 5 em 5 minutos)
cria um repositório público `s-<endereço>` com o CNAME e liga o GitHub Pages com HTTPS. Precisa do segredo
`SITES_TOKEN` neste repositório (Settings → Secrets and variables → Actions), criado pelo dono do Dio'Stock:
um token do GitHub (fine-grained) com acesso a todos os repositórios da conta `dioscoffeept-ui` e permissões
Administration, Contents e Pages em "Read and write". Sem o segredo, nada acontece e os domínios ficam "à espera".
Quando o domínio responde com HTTPS, `scripts/sites.mjs` faz `diostock.pt/s/<endereço>/` levar para o domínio.
