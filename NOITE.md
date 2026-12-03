# Trabalho da noite (painel do professor, fases da seção 15 do PAINEL-PROFESSOR.md)

<!-- RESUMO: preenchido ao parar -->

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
