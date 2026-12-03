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
