# Trabalho da noite (painel do professor, fases da seção 15 do PAINEL-PROFESSOR.md)

## Resumo (ao parar)

1. Cheguei ao fim: **fases 1 a 9 feitas**, um commit por fase, no branch `noite/painel-fases` (sem push).
2. **213 testes passando** (eram 116 no começo da noite). Nenhum teste antigo foi apagado; os que mudaram estão explicados na fase deles.
3. Olhe primeiro: o **visual das conquistas (fase 8)**, que precisa da sua aprovação, e as **DÚVIDAS PARA A PESSOA** de cada fase.
4. Antes de abrir o site, rode `pythonquest/rodar/windows.bat` (ou `mac.sh`) de novo: há migrações novas (fases 2, 4, 5, 7, 8 e 9).
5. Faltou: a tela de "usar as mesmas conquistas da turma X" (a API existe) e escolher a IA de verdade (fase 9 só tem o provedor falso).

Branch: `noite/painel-fases`. Nenhum push, nenhuma troca de branch.
Base antes de começar: 116 testes passando.

Como eu conferi as telas: um Chrome sem janela, num servidor na porta 8765 com um banco separado (no scratchpad
do Claude, nunca o `pythonquest.db`), entrando com as contas de teste (`professor@teste.com` / `aluno@teste.com`,
senha `teste1234`).

---

## Fase 1: Abas e seletor

**O que foi feito**
- `frontend/js/paginas/professor.js` virou a casca do painel: abas na lateral, seletor de turma no topo e o botão Sair.
- Uma aba por arquivo em `frontend/js/paginas/professor/`: `turmas.js` (lista, criar turma, código com "Copiar"),
  `visao.js` (o painel antigo da turma: números, "precisam de atenção", gráficos, alunos) e `extras-antigas.js`
  (a importação de extras que já existia). `comum.js` tem os pedacinhos repetidos.
- URL: `#professor/turma/3/visao`, `#professor/turma/3/turmas`, `#professor/turma/3/extras`.
  `#professor` sozinho abre na última turma escolhida neste navegador (ou na primeira).
  O link antigo `#professor/turma/3` continua funcionando (abre "Visão da turma").
- Sem turma: as abas que precisam de turma mostram "Crie uma turma primeiro" com link para Turmas.
- Turma que não é do professor (ou não existe) na URL: "Turma não encontrada".
- Criar turma leva para a aba Turmas da turma nova (o seletor já mostra ela).
- CSS novo no fim de `frontend/css/conta.css` (no celular as abas viram uma faixa que rola para o lado).

**Decisões [TÉCNICO]**
- A importação antiga de extras ficou numa aba "Atividades extras" provisória, para nada da página antiga sumir
  ("tudo da página antiga está nas abas e funciona igual"). Ela some na fase 4, quando entra a aba "Atividades".
- A última turma escolhida fica no `localStorage` só para abrir nela; quem vale é a URL.

**O que ficou faltando**: nada da fase 1. (Sem mudança no backend, sem migração.)

**Como testar no navegador**
1. Entre como `professor@teste.com`. Você cai em "Visão da turma" da turma de teste.
2. Clique nas abas da lateral; a URL muda e recarregar (F5) mantém a aba e a turma.
3. Na aba Turmas, crie uma turma: ela aparece no seletor. Troque a turma no seletor e veja a Visão mudar.
4. Troque o número da turma na URL por 999: aparece "Turma não encontrada".

Testes: 116 passando (nenhum teste novo: a fase só reorganiza o frontend).

---

## Fase 2: Regras de turma

**O que foi feito**
- Um aluno numa turma só. Quem já está numa turma e tenta outro código recebe (409):
  "Você já está na turma X. Para entrar em outra, peça ao professor para te tirar dela."
- O aluno não sai mais sozinho: a rota `DELETE /api/contas/turma/{id}` e o botão "Sair da turma" do perfil foram
  removidos. No perfil aparece "Para trocar de turma, peça ao professor para te tirar desta." e o campo de código
  só aparece para quem está sem turma.
- Professor: `DELETE /api/professor/turmas/{id}/alunos/{aluno_id}` (tirar da turma) e
  `POST /api/professor/turmas/{id}/encerrar` (encerrar turma). As duas com janela de confirmação na tela.
- Turma encerrada: os alunos ficam livres, o código de convite para de funcionar (cadastro e "entrar na turma"),
  a importação de extras para ela é recusada, e o painel dela continua mostrando tudo.
- Regras num lugar só: `backend/app/servicos/turmas.py` (`turma_do_aluno`, `matricular`, `tirar_da_turma`,
  `encerrar_turma`, `turma_do_professor`). Ranking da turma, Arena, perfil, ovo da turma e extras usam a turma ativa.
- Migração `a1f2c3d4e5b6`: coluna `turmas.encerrada_em` e, para quem estava em várias turmas, fica só a matrícula
  mais recente.
- Testes novos: `backend/testes/test_turmas.py` (os de 16.2 e a migração).

**Decisões [TÉCNICO]**
- Tirar da turma apaga a matrícula. O que o aluno ganhou fica nas outras tabelas (o XP da turma, quando existir,
  guarda `turma_id` e `aluno_id`), e ele some do ranking daquela turma porque o ranking lê as matrículas.
- Encerrar turma não apaga matrículas: o aluno continua listado no painel da turma encerrada, mas a "turma do aluno"
  é só a não encerrada. Assim ele pode entrar numa nova sem perder a história da antiga.
- Turma encerrada não pode ser reaberta (o documento não fala de reabrir; escolhi o mais simples).
- No seletor de turma, a turma encerrada aparece com "(encerrada)" e vai para o fim da lista.
- O botão "Tirar da turma" ficou por enquanto na tabela de alunos da aba "Visão da turma". Na fase 3 ele vai para a
  aba Alunos, como pede o documento.
- `app/contas_teste.py` só põe o aluno de teste na turma de teste se ele estiver sem turma.

**Testes antigos que mudaram (a regra mudou)**
- `test_contas.py::test_aluno_sai_da_turma_e_entra_em_outra` virou `test_aluno_so_troca_de_turma_quando_o_professor_tira`:
  antes o aluno saía sozinho; agora o teste confere que ele é recusado na outra turma até o professor tirá-lo.
- `test_contas.py::test_sair_da_turma_precisa_estar_logado` virou `test_aluno_nao_tem_mais_rota_para_sair_da_turma`:
  a rota de sair deixou de existir (seção 4).

**DÚVIDA PARA A PESSOA**
- Turma encerrada pode ser reaberta? Hoje não pode.
- O "Professor não acessa atividade, publicação nem conquista de outro professor" (16.2) entra nos testes das fases
  4, 5 e 8, quando essas coisas existirem. Agora os testes cobrem turma e aluno.

**Como testar no navegador**
1. Rode de novo o `rodar/windows.bat` (tem migração nova).
2. Como `aluno@teste.com`: no Perfil, a turma aparece sem o botão de sair.
3. No Perfil do aluno de teste, em "Entrar em outra turma", digite o código de outra turma (crie uma como professor):
   aparece o aviso "Você já está na turma...".
4. Como `professor@teste.com`, em "Visão da turma", clique em "Tirar da turma" num aluno: ele some da lista e fica
   livre. Na aba Turmas, "Encerrar turma" marca a turma como encerrada e esconde o código.

Testes: 125 passando.

---

## Fase 3: Gráficos e alunos

**O que foi feito**
- Aba **Gráficos** (`js/paginas/professor/graficos.js`): atividade da turma em 14 dias, taxa de acerto por assunto,
  erros mais comuns e **progresso na trilha** (porcentagem da turma que concluiu cada sala). Usa as barras que já
  existem em `componentes/graficos.js`, sem biblioteca. Sem envios, diz que ainda não há dados.
- Aba **Alunos** (`js/paginas/professor/alunos.js`): a lista da turma (ordenável) e, clicando no nome,
  `#professor/turma/3/alunos/ID` com: nível, XP da trilha, salas, extras certas, envios/certos/erros/dicas, atividade de
  14 dias, assuntos fracos, erros comuns, progresso por sala e o **histórico de questões** (envios, certos, erros, em
  qual envio acertou, tipos de erro, dicas abertas e tempo até acertar). O botão "Tirar da turma" mudou para cá.
- Aba **Visão da turma** ficou como o documento pede: números, "precisam de atenção", **ranking da turma**
  (por enquanto só XP da trilha; o XP da turma entra na fase 7) e "exercícios em que a turma mais trava".
- Backend: `GET /api/professor/turmas/{id}/alunos/{aluno_id}`; o painel da turma ganhou `trilha` e `ranking`.
  Funções novas em `servicos/painel.py`: `progresso_na_trilha`, `historico_do_aluno`, `progresso_nas_extras`,
  `aluno_no_painel`, `progresso_na_trilha_do_aluno`.
- Testes novos: `backend/testes/test_painel_professor.py`.
- Correção da fase 2 que entrou neste commit: o campo "Entrar em outra turma" voltou ao perfil de quem já tem turma,
  porque o documento pede que a tela mostre o aviso "Você já está na turma X..." (sem o campo, o aviso nunca aparecia).

**Decisões [TÉCNICO]**
- "Tempo até acertar" = tempo da abertura do exercício até o envio certo (o `duracao_ms` que o servidor já grava,
  com o teto que já existia). Sem abertura registrada, mostra "–".
- "Progresso nas extras" do aluno usa as extras de hoje (antigas). Na fase 4/6 passa a usar as publicações novas.

**O que ficou faltando**: extrato do XP da turma e nº de "Verificar" por questão na aba Alunos (precisam das fases 6 e 7).

**Como testar no navegador**
1. Como `aluno@teste.com`, resolva e erre alguns exercícios na trilha.
2. Como `professor@teste.com`: aba **Gráficos** mostra a atividade, os assuntos, os erros e o progresso na trilha;
   aba **Alunos** → clique no nome do aluno para ver o histórico. "Tirar da turma" fica lá.

Testes: 129 passando.

---

## Fase 4: Biblioteca e editor

**O que foi feito**
- **Modelo novo**: tabela `atividades` (biblioteca do professor, sem turma). O conteúdo fica num documento JSON no
  **mesmo formato da importação**: `{"formato": 1, "titulo", "xp_padrao", "itens": [...]}`. Estados: `rascunho` e `pronta`.
- **Registro de tipos** em `backend/app/servicos/tipos_questao.py`: para cada tipo (material, multipla_escolha,
  completar, montar, achar_erro, programa) ficam juntos `limpar`, `problemas` (validador), `para_aluno` (sem gabarito),
  `corrigir` (usa o `corrigir` da trilha) e `CAMPOS_DA_CORRECAO` (o que muda a correção, para as versões da fase 5).
  Tipo novo = uma classe nova no `REGISTRO`.
- **Formato e validador** em `backend/app/servicos/biblioteca.py`: mensagens como
  "Questão 2: marque exatamente uma alternativa correta.". O mesmo validador serve para importar, salvar e marcar pronta.
- **Importar JSON** (recusa com a lista de problemas, nada entra) e **importar PDF sem IA** (o texto vira um material
  com o PDF original, e as questões "1) ... a) ... Resposta: b" viram múltipla escolha), tudo como **uma** atividade
  em rascunho. "Baixar JSON" exporta no mesmo formato (e reimporta igual).
- **Editor** (`js/paginas/professor/editor-itens.js` + aba **Edição** em `edicao.js`): título, XP padrão, total ao vivo,
  e cada item com os campos do tipo (alternativas com a certa, código com lacuna, sugestões, solução e peças falsas,
  casos de teste com visível, modo de teste, dicas, explicação e a **caixinha de XP** que mostra o padrão em cinza).
  Criar, apagar e reordenar itens. Salva sozinho 1,5 s depois de parar de digitar (e pelo botão "Salvar"), mostra
  "O que falta para ficar pronta" com o que o servidor disse, e "Marcar como pronta" valida.
- Aba **Atividades** (`atividades.js`): a biblioteca (rascunhos e prontas), criar do zero, importar e o exemplo de JSON.
- **Extras antigas descartadas**: tabelas `atividades_extras` e `envios_extras` apagadas (migração `b2c3d4e5f6a7`), e
  saíram `modelos/extras.py`, `servicos/extras.py`, `rotas/extras.py`, `js/paginas/extras.js` e a aba provisória da fase 1.
- O item "Extras" do menu do aluno saiu (sem função até a fase 5, quando o aluno passa a ver as publicações).
- `util.js` ganhou `trocar(elemento, ...filhos)`, que ignora `null` (o `replaceChildren` puro escrevia "null" na tela).

**Decisões [TÉCNICO]**
- Biblioteca guarda o documento inteiro num campo JSON (e não uma tabela de itens): o editor, a importação e a IA
  falam o mesmo formato, e "Baixar JSON" é o próprio conteúdo. Cada item ganha um `id` curto e estável.
- Material usa o campo `texto` (o JSON antigo usava `enunciado`; os dois são aceitos na importação). `"pdf": true`
  liga o PDF original ao material.
- "Importar" entra como rascunho mesmo quando passa no validador (o documento diz que tudo importado entra como rascunho).
  Uma atividade pronta que deixa de passar no validador volta sozinha a rascunho.
- O validador **não roda o código** da solução (diferente da trilha). Para `montar`, a solução é obrigatória
  (as peças saem dela); nos outros tipos de código ela é opcional e só aparece no gabarito.
- Diferente da trilha, as alternativas não exigem explicação e os casos de teste não exigem um escondido
  (só pelo menos um visível, que é o exemplo do aluno).
- Limites: até 50 itens, 6 alternativas, 20 casos, 5 dicas, XP de 1 a 1000 por questão.
- As abas Atividades e Edição não precisam de turma (a biblioteca não é de turma).

**Testes antigos que mudaram (a regra mudou)**
- `test_extras.py` virou `test_biblioteca.py`: as extras antigas (questão solta presa a uma turma) foram substituídas
  pela biblioteca (seção 2: "Substituir pelo modelo novo"). O teste do leitor de PDF (`questoes_do_texto`) continua igual;
  os de JSON e PDF agora conferem o rascunho na biblioteca.
- Tirei `test_turmas.py::test_turma_encerrada_nao_aceita_atividade_nova` (escrito na fase 2, usava a importação antiga
  para uma turma). Volta na fase 5, com "publicar em turma encerrada é recusado".
- Em `test_painel_professor.py` saiu a conferência do "progresso nas extras" antigas.

**DÚVIDA PARA A PESSOA**
- O validador deveria rodar a solução contra os casos de teste (como na trilha) quando o professor escreve uma? Hoje não roda.

**Como testar no navegador**
1. Rode `rodar/windows.bat` de novo (migração nova: **apaga as extras antigas**).
2. Professor → aba **Atividades** → "Ver exemplo de JSON"; salve o exemplo num arquivo `.json` e importe:
   abre o editor com 6 itens (um de cada tipo).
3. No editor: mude o XP padrão e veja as caixinhas e o total mudarem; adicione e apague itens; veja "Falta para ficar
   pronta" atualizar depois de salvar sozinho; clique em "Marcar como pronta".
4. Importe um PDF com questões no formato "1) ... a) ... Resposta: b".

Testes: 133 passando.

## Fase 5: Publicação

**O que foi feito**
- Publicar é copiar: `POST /api/professor/atividades/{id}/publicar` copia os itens da atividade (só se estiver
  **pronta**) para uma publicação na turma. Mudar a biblioteca depois não muda a publicação, e vice-versa.
- Datas: "Abre em" (vazio = agora) e "Prazo" (vazio = sem prazo), digitados no horário de Brasília e guardados em UTC.
  O status (Agendada para dd/mm às hh:mm, No ar, Encerrada, Arquivada) é calculado na hora, sem cron.
  Depois que abriu, "Abre em" trava; o prazo pode ser estendido.
- Recusas: atividade não pronta (mostra a lista do validador), turma encerrada, mesma atividade já ativa na turma
  ("Arquive a outra primeiro").
- Editar a publicação (só aquela turma): mudança que muda a correção sobe a **versão** da questão; cada "Verificar"
  guarda a versão; respostas antigas mantêm a nota. Apagar questão com respostas = esconder. Ao salvar, a tela
  pergunta "Aplicar esta correção também na biblioteca?".
- Cancelar (só sem respostas), Arquivar e, na **Área de perigo**, Excluir de vez (prévia com números reais e
  confirmação digitando o nome exato).
- Aluno: menu **Atividades** (`#extras`): lista só o que está no ar ou encerrado da turma dele, com selo **nova** até
  abrir. Dentro, materiais e questões (os mesmos componentes da trilha), cada questão com "Verificar" e dicas.
  Qualquer id escondido ou que não existe dá o mesmo 404; a tela sorteia uma das 5 frases da seção 7.2.
- Professor: aba Atividades ganhou "Publicações em <turma>" com filtro de status e "Acompanhar"; o editor da
  biblioteca mostra "Publicar numa turma" quando a atividade está pronta.
- Tabelas novas (migração `c3d4e5f6a7b8`): publicacoes, itens_publicacao, situacoes_na_publicacao,
  tentativas_extras, verificacoes, dicas_extras_vistas. As de tentativa/situação já entram aqui para a fase 6 não
  precisar de outra migração.

**Decisões [TÉCNICO]**
- O item publicado guarda o `id` do item da biblioteca como `chave` e ganha um id numérico próprio (o aluno usa esse).
- "Excluir de vez" usa um registro de ganchos (`servicos/publicacoes_apagar.py`) para as fases 7 e 8 apagarem XP e
  conquistas da publicação sem mexer no código da fase 5.
- Na tela do aluno, as teclas 1–9 da múltipla escolha ficam desligadas (várias questões na mesma tela marcariam todas).
  Mudança pequena e opcional em `exercicios/multipla-escolha.js`; a trilha continua igual.
- O relógio de teste também vale para publicações (`relogio_das_extras` no conftest), para testar agendamento e prazo
  sem esperar.
- Até a fase 6, o "Verificar" não tem limite de tentativas e a explicação só aparece quando acerta.

**Testes antigos que mudaram**
- Nenhum. O teste "turma encerrada não aceita atividade nova" (tirado na fase 4) voltou em `test_publicacoes.py`
  como `test_turma_encerrada_nao_aceita_publicacao_nova`.

**DÚVIDA PARA A PESSOA**
- Valores padrão das regras ao publicar (o documento não fixa todos): sem limite de tentativas, "tentar de novo na hora"
  ligado, não aceita entrega atrasada, atraso vale 40%, bônus 10%, redução por erro 10%, dicas não tiram XP.
  A tela de configuração (com "?") vem na fase 7; até lá todo mundo publica com esses padrões.

**Como testar no navegador**
1. Rode `rodar/windows.bat` de novo (migração nova).
2. Professor → Atividades → abra uma atividade, "Marcar como pronta" → aparece "Publicar numa turma" no fim do editor.
   Publique agora (ou preencha "Abre em" para agendar).
3. Você vai para a tela da publicação: status, datas, editor do conteúdo desta turma, Arquivar/Cancelar e Área de perigo.
4. Entre como aluno (outra janela anônima): menu **Atividades** → a atividade com selo NOVA → responda e clique em Verificar.
5. Como aluno, abra `#extras/999`: aparece uma frase sorteada.
6. Como professor, mude a alternativa certa e salve: a tela lista "versão 2" e quantos alunos já tinham respondido.
7. Área de perigo → "Excluir de vez…": mostra quantos alunos perdem respostas; o botão só libera com o nome exato.

Testes: 146 passando.

## Fase 6: Tentativas

**O que foi feito**
- "Verificar" por questão com as regras da seção 8: número de tentativas (ou sem limite), "tentar de novo na hora"
  (sim/não) e limite de "Verificar" por questão em cada tentativa.
- Questão certa fica certa e fechada (não verifica de novo). Na tentativa nova, só as erradas abrem.
- A tentativa termina sozinha quando todas as questões ficam fechadas, ou pelo botão "Terminar tentativa".
  Aparece o **resumo** (certas, "Verificar" de cada questão) e, se sobrar tentativa, o botão **Tentar de novo**.
- **Gabarito**: só aparece quando o aluno não pode mais tentar (sem tentativas, prazo fechado sem atraso, trancado ou
  "Ver gabarito"). "Ver gabarito" pede confirmação com a frase da seção 8.4 e tranca.
- Prazo: depois do prazo, se a publicação não aceita atrasadas, o "Verificar" é recusado (o aluno vê o gabarito).
- A tentativa em andamento fica no servidor (fechar a página e voltar continua de onde parou). O código digitado e
  ainda não verificado fica no navegador (`localStorage`), só nas questões de escrever código.
- Professor: na tela da publicação, tabela **Respostas dos alunos** (certas, tentativas, nº de "Verificar" por questão,
  situação, Trancar/Destrancar). Na aba **Alunos**, cada aluno ganhou "Atividades da turma" com o mesmo.
  Destrancar dá exatamente 1 tentativa a mais (avisa se o aluno viu o gabarito).
- Depois de mudar a correção de uma questão que já tinha respostas, a tela oferece
  **Liberar nova tentativa para quem já respondeu** (+1 tentativa para quem respondeu aquelas questões).

**Decisões [TÉCNICO]**
- A primeira tentativa começa sozinha no primeiro "Verificar"; as seguintes, só pelo "Tentar de novo"
  (é assim que "a nova só começa depois do resumo" fica garantido no servidor).
- "Ver gabarito" e "Trancar" terminam a tentativa em andamento. Trancar não paga bônus (gancho de fim de tentativa
  não roda); "Ver gabarito" e "Terminar tentativa" rodam.
- Ganchos `AO_ACERTAR` e `AO_TERMINAR` em `servicos/tentativas.py`, para as fases 7 (XP) e 8 (conquistas).
- Sem migração nova (as tabelas entraram na fase 5).

**Testes antigos que mudaram (a regra mudou)**
- `test_publicacoes.py::test_trocar_o_gabarito_sobe_a_versao...` (escrito na fase 5): a mesma aluna verificava de novo
  uma questão que já tinha acertado. Na fase 6, questão certa fica fechada (seção 8.2: "as certas continuam certas").
  Agora quem responde depois da troca do gabarito são outros dois alunos. O que o teste confere não mudou.

**Corrigido de fase anterior**
- A tela de um aluno (aba Alunos) ainda lia o "progresso nas extras" antigas, que saiu na fase 4: a tela quebrava.
  Agora o número é "questões certas nas atividades".

**DÚVIDA PARA A PESSOA**
- "Destrancar" depois de "Ver gabarito" libera o aluno a responder de novo, mas mantive a marca "viu o gabarito"
  (na fase 7, ela vai impedir XP nessa publicação, como diz a seção 8.4). Confirme se é isso.
- Uma questão já certa não pode ser verificada de novo (nem para treinar). Parece o que a seção 8.2 quer.

**Como testar no navegador**
A tela de regras ao publicar chega na fase 7. Até lá, publique pela tela normal (sem limite de tentativas) ou,
para testar limites, no console do navegador logado como professor:
`fetch('/api/professor/atividades/ID/publicar',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({turma_id:TURMA,regras:{tentativas:2,tentar_na_hora:false}})})`
1. Aluno → Atividades → abra a atividade. Erre uma, acerte outra: aparece o resumo e "Tentar de novo".
2. Tentar de novo: só a errada abre. Clique em "Ver gabarito" → confirme → aparecem as respostas certas.
3. Professor → a publicação → "Respostas dos alunos": veja os "Verificar" e clique em Destrancar.
4. Professor → Alunos → o aluno → "Atividades da turma".

Testes: 160 passando.

## Fase 7: XP da turma

**O que foi feito**
- **Conta do XP** (seção 9.1): +50% de primeira, -redução por erro (escolhida ao publicar), -15% por dica só se
  "dicas tiram XP", mínimo 40%, depois do prazo × % de atraso, arredonda para baixo só no fim. Paga no primeiro acerto.
- **Bônus** (9.2): % da soma dos valores base, no fim de uma tentativa com todas certas (com "tentar na hora" ligado,
  só se cada uma saiu certa no 1º "Verificar" daquela tentativa). Atraso vale pela hora do último acerto da tentativa.
- **Extrato** separado (`extrato_xp_turma`, migração `d4e5f6a7b8c9`), com chave única por publicação+aluno+questão/bônus:
  o banco impede pagar duas vezes.
- **Ranking da turma** = XP da trilha + XP da turma (aluno vê "trilha X + turma Y"; o professor também, na Visão da turma).
  Ranking geral, da semana, nível, bytes e `envios.xp_ganho` não leem o extrato.
- **Travas** (6.4): o XP de uma questão que já pagou não muda (o editor bloqueia o campo e o servidor recusa); o XP
  padrão trava se alguma questão que usa o padrão já pagou; o bônus trava (valor e %) no primeiro pagamento.
- **Painel de configuração ao publicar** (seção 10): tentativas, tentar na hora + limite, bônus, redução por erro,
  dicas tiram XP, aceita depois do prazo + % (escondidos sem prazo). Cada um com "?" (explicação e exemplo) e, ao lado,
  a prévia **"Como o aluno vai ver"**, montada pelo servidor a cada mudança, com o total ("385 XP, até 560").
- Na tela da publicação: seção **XP e tentativas** para mudar as regras depois (vale daqui para a frente).
- Aluno: **"Como funciona o XP desta atividade"** no topo (montado pelo servidor), "+N XP da turma" depois de cada
  acerto, o XP em cada questão certa, o total no resumo e **"Seu XP da turma"** com o extrato na lista de atividades.
- Professor: extrato do XP da turma de cada aluno na aba Alunos. "Excluir de vez" mostra "N alunos perdem X XP da turma"
  e apaga o extrato daquela publicação.
- "Ver gabarito": depois dele, a publicação não paga mais XP nem bônus para aquele aluno (mesmo se destrancado).

**Decisões [TÉCNICO]**
- `jogador.fator_de_xp_pct` é a regra comum em porcentagem inteira (para os números do documento baterem exatos).
  A trilha continua com a conta em float de sempre: trocar mudaria o XP de 84 combinações em 1 ponto por arredondamento.
  Um teste compara as duas regras (mesmos constantes).
- O valor do bônus fica guardado em `regras.bonus_xp_travado` no primeiro pagamento.
- O "Verificar" grava a hora do servidor de forma explícita (`criado_em=agora()`), e é ela que decide "no prazo".
- Rota do extrato do aluno: `/api/extras-xp` (não `/api/extras/xp`, para não colidir com `/api/extras/{id}`).

**Testes**
- `test_xp_turma.py`: tabela de 9.1 (150, 90, 80, 75, 40, 36), 250 → 90, exemplos 9.2 (730) e 9.3 (562) pela API, bônus,
  pagar uma vez só, atraso 0%, estender prazo, gabarito, travas, limites, separação da trilha, ranking, arquivada,
  descritivo e prévia, excluir de vez, extrato do professor.
- O teste de "dois pedidos ao mesmo tempo" chama o pagamento duas vezes direto e confere que o banco recusa uma linha
  repetida (o servidor já trava "Verificar" por aluno com `trava_do_aluno`). Não fiz teste com duas threads de verdade.
- Nenhum teste antigo mudou.

**DÚVIDA PARA A PESSOA**
- O descritivo diz "Vale só se cada uma sair certa no 1º Verificar" quando "tentar na hora" está ligado (regra de 9.2).
  O exemplo da seção 7.3 não tem essa frase; achei melhor o aluno saber.
- Material não tem XP. Questões escondidas (apagadas depois de respostas) não contam para o bônus.

**Como testar no navegador**
1. Rode `rodar/windows.bat` de novo (migração nova).
2. Professor → abra uma atividade pronta → "Publicar numa turma": mude as opções, clique nos "?" e veja a prévia mudar.
3. Aluno → Atividades → responda: aparece "+150 XP da turma"; acertando todas, o bônus.
4. Aluno → Ranking → aba da turma: "trilha X + turma Y". Lista de atividades → "Seu XP da turma".
5. Professor → a publicação → "XP e tentativas": tente mudar o bônus depois que alguém ganhou (fica travado);
   no editor, o XP da questão já paga fica bloqueado.

Testes: 187 passando.

## Fase 8: Conquistas do professor

> **⚠ O VISUAL DAS CONQUISTAS PRECISA DA SUA APROVAÇÃO** (seção 11.4). Fotos de como ficou:
> aba Conquistas, Visão da turma (ativas), perfil do aluno ("Conquistas da turma") e o aviso "Você ganhou a conquista".
> A imagem aparece em 64×64 (48 no aviso, 32 na lista da turma), com `image-rendering: pixelated` e borda;
> sem imagem, aparece o troféu dourado do sistema de ícones. Tudo isso está em `css/conta.css` ("Fase 8") e
> `componentes/conquista-professor.js`.

**O que foi feito**
- Aba **Conquistas** (biblioteca do professor, vale para todas as turmas): criar, editar (muda para quem já tem),
  excluir (vira **arquivada** se alguém ganhou; apaga de verdade se ninguém ganhou), "Ver arquivadas" e Restaurar.
- **Imagem**: PNG, JPG, GIF ou WebP, até 256 KB, conferida pelos primeiros bytes do arquivo (não pela extensão).
  SVG é recusado. O servidor guarda com nome gerado por ele e serve com o tipo certo, `nosniff` e CSP fechada.
- **Visão da turma**: "Conquistas ativas nesta turma" (caixinhas). Desativar não tira de quem ganhou; se alguma
  atividade da turma dá aquela conquista, o servidor avisa e pede confirmação.
- **Ao publicar**: "Conquista da atividade" (só as ativas na turma) e "Só para quem completar no prazo?"
  (aparece se tiver prazo e conquista). O descritivo do aluno ganha a linha da conquista.
- **Automática**: quem completa todas as questões ganha (uma vez só). "Só no prazo": quem completa atrasado ganha o
  XP reduzido e vê a frase de que a conquista era só no prazo.
- **Manual**: aba Alunos → o aluno → "Dar conquista" (só ativas na turma, só aluno da turma).
- **Perfil do aluno**: parte própria "Conquistas da turma", fora do "x de 7". O aluno marca até 3 para mostrar;
  os colegas veem só essas.
- Criar turma aceita `copiar_conquistas_de` ("usar as mesmas conquistas da turma X") na API.
  **Faltou** colocar essa opção na tela da aba Turmas (ver abaixo).
- "Excluir de vez" de uma publicação apaga as conquistas dadas automaticamente por ela e mostra na prévia
  ("1 aluno perde a conquista X").

**Decisões [TÉCNICO]**
- Tabelas `conquistas_professor`, `conquistas_na_turma`, `conquistas_dadas` (migração `e5f6a7b8c9d0`).
  `conquistas_dadas` tem chave única (conquista, aluno) e guarda `publicacao_id` quando foi automática.
- A imagem fica no banco (como o PDF das atividades), servida por `/api/conquistas/{id}/imagem`.
  Qualquer aluno logado pode ver a imagem (ela aparece no perfil dos colegas); professores, só as suas.
- Quem viu o gabarito não ganha a conquista automática daquela atividade (igual ao XP).
- O teste prometido no NOITE da fase 7 ("um teste compara as duas regras") faltava: entrou neste commit
  (`test_a_regra_da_trilha_e_a_das_atividades_sao_a_mesma`).

**DÚVIDA PARA A PESSOA**
- Insígnia por turma ou global: segui o documento (biblioteca do professor, ativa por turma).
- Os ícones são enviados pelo professor (não há lista fixa de pixel art). Se quiser uma lista fixa, dá para somar depois.
- Aluno que **saiu** da turma continua com a conquista (nada é tirado).

**O que ficou faltando**
- A opção "usar as mesmas conquistas da turma X" na tela de criar turma (a API já aceita).

**Como testar no navegador**
1. Rode `rodar/windows.bat` de novo (migração nova).
2. Professor → **Conquistas** → crie uma com imagem (um PNG pequeno de pixel art) e outra sem imagem.
3. **Visão da turma** → marque a conquista em "Conquistas ativas nesta turma".
4. Abra uma atividade pronta → "Publicar numa turma" → escolha a conquista → publique.
5. Aluno → responda tudo certo → "Você ganhou a conquista…". **Perfil** → "Conquistas da turma" → marque para mostrar.
6. Professor → Alunos → o aluno → "Dar conquista" com a outra.
7. Tente criar uma conquista com um `.svg` ou com um `.txt` renomeado para `.png`: é recusado.

Testes: 202 passando.

---

## Fase 9: IA (só o provedor falso)

**O que foi feito**
- O professor manda um PDF na aba **Atividades → Importar JSON ou PDF**, marca **"Gerar questões com IA"** e o resultado
  entra como **rascunho** na biblioteca (origem "ia"), com o PDF guardado junto. A caixa só aparece com a IA ligada e
  mostra quantas gerações ele já usou hoje.
- O servidor extrai o texto (pypdf, como antes) e manda à IA pela interface que já existia (`responder(instrucoes, pedido)`),
  com o formato JSON e um exemplo. A resposta passa pelo **mesmo validador** da importação de JSON.
- Limites do servidor: PDF de até **5 páginas** e **5 gerações por dia por professor**. Passou, a tela explica
  ("O PDF tem 6 páginas…", "Você já fez as 5 gerações de hoje…").
- Resposta ruim não quebra:
  - JSON com erros → entra como rascunho com os erros, e a tela mostra os erros e o que a IA mandou, com link para o editor;
  - não é JSON, ou a IA não respondeu → o PDF entra pelo leitor sem IA, e a tela mostra o motivo e o que veio.
- A IA liga **separado** para cada uso: `IA_GERAR_ATIVIDADES` (padrão desligado) e `IA_DICAS` (padrão ligado, para não
  mudar nada do que existia). Os dois só valem com um `IA_PROVEDOR`.
- **Nenhuma IA de verdade foi ligada e nenhuma chave foi colocada.** Só existe o provedor `falso` (JSON fixo).
- `.env.exemplo` e `backend/app/ia/LEIA-ME.md` explicam as chaves novas. O `.env` não foi tocado.

**Decisões [TÉCNICO]**
- O provedor falso fica registrado como `IA_PROVEDOR=falso` (em `app/ia/falso.py`), para dar para ver a tela sem IA de verdade.
  Ele só responde ao pedido de gerar atividade; para dicas, devolve vazio (as dicas fixas continuam).
- Cada geração fica anotada numa tabela nova `geracoes_ia` (migração `f6a7b8c9d0e1`), para **apagar a atividade não devolver
  a cota** do dia. O dia é o de Brasília, como no resto do projeto.
- O texto do PDF mandado à IA é cortado em 30.000 letras, e a resposta mostrada ao professor em 5.000.
- A geração conta na cota mesmo quando a IA falha (cada chamada pode custar).
- Sem IA ligada, pedir a geração pela API dá 422 ("A geração por IA está desligada"); a importação normal de PDF não mudou.

**DÚVIDA PARA A PESSOA**
- Qual IA e qual modelo usar (**[ABERTO]** no documento; candidato: Gemini). Para ligar, é escrever um provedor em
  `app/ia/provedores.py` (passo a passo no LEIA-ME da pasta).
- `IA_DICAS` ficou com padrão `true` só para não mudar o comportamento de antes (o site ainda nem chama as dicas por IA).
  Se preferir, troque para `false`.
- Falha da IA também gasta uma das 5 gerações do dia. Se preferir que só as que deram certo contem, é uma linha.

**O que ficou faltando**
- O provedor real (depende da escolha acima).

**Como testar no navegador**
1. Rode `rodar/windows.bat` de novo (migração nova).
2. Sem mexer no `.env`: aba **Atividades** → "Importar JSON ou PDF" **não** mostra a caixa de IA (está desligada).
3. Para ver ligada **sem IA de verdade**: no **seu** `.env`, ponha `IA_PROVEDOR=falso` e `IA_GERAR_ATIVIDADES=true`,
   reinicie o servidor. Agora aparece "Gerar questões com IA (só PDF, até 5 páginas; 0 de 5 usadas hoje)".
4. Escolha um PDF pequeno, marque a caixa e clique em Importar: abre o editor com um rascunho de 3 itens (material,
   múltipla escolha e programa), que é o JSON fixo do provedor falso.
5. Repita até a 6ª vez: aparece a mensagem do limite do dia. Um PDF com 6 páginas também é recusado.
6. Volte o `.env` para `IA_PROVEDOR=nenhuma` depois.

Testes: 213 passando.
