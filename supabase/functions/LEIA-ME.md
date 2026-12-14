# Edge Functions guardadas para revisão

Estas funções **não são publicadas automaticamente** a partir daqui. São publicadas à mão, no projeto Supabase `brisrzuvvxkkzhmhsgro`, só depois de aprovadas pelo dono.

- `stripe-webhook`: versão 16, a publicar antes de ligar o live.
  - O plano vem dos metadados `plano`/`periodo` dos links e das subscrições; o valor pago só serve de recurso.
  - Os eventos de teste nunca ativam planos quando a chave é live.
- `stripe-planos`: cria na Stripe (live) os 3 produtos, os 6 preços e os 6 links (5/50 €, 15/149 €, 32/320 €).
  - Pode ser repetida sem duplicar nada.
  - Só grava os links na `app_config` com `{"gravar": true}`.
