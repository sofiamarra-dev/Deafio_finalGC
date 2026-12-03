# CLAUDE.md

Contexto para o Claude Code retomar o trabalho em qualquer computador. Leia antes de mexer no projeto.

## O projeto

Repositório do trabalho final (Deafio_finalGC). O projeto ativo é o **PythonQuest** (`pythonquest/`): plataforma
gamificada para aprender Python, com trilha de salas, exercícios corrigidos no servidor, XP, ranking, criatura,
lojinha, batalhas, Arena (duelos) e painel do professor.

- Backend: FastAPI + SQLAlchemy + Alembic + SQLite (`pythonquest/backend/`). Testes com `pytest` em `backend/`.
- Frontend: HTML/CSS/JS puro, sem build (`pythonquest/frontend/`), rotas por `#hash`, um arquivo por página em `js/paginas/`.
- Conteúdo: exercícios em YAML (`backend/conteudo/`, formato em `backend/conteudo/LEIA-ME.md`).
- IA: pasta `backend/app/ia/` com provedores plugáveis (`IA_PROVEDOR` no `.env`); hoje só gera dicas e nenhuma IA está ligada.
- Documentação: `pythonquest/README.md`, `pythonquest/O-QUE-JA-FOI-FEITO.md` e `pythonquest/COMO-RODAR.md`.
- A pasta `codequest/` (versão antiga) não é usada.

### Como rodar

`bash pythonquest/rodar/mac.sh` (Mac) ou `pythonquest/rodar/windows.bat` (Windows). O script prepara só o que falta:
`.venv`, dependências, `.env` com um código de professor aleatório, `alembic upgrade head` e importação dos exercícios.
Depois ele liga o servidor em http://127.0.0.1:8000. Sem Docker, o script usa `CORRETOR=local`.
**Depois de cada `git pull`, rode de novo** (ou `bash rodar/mac.sh --so-preparar`), porque podem existir migrações novas.

O `.env`, o `.venv` e o banco (`pythonquest.db`) não vão para o Git: cada computador tem os seus, e as contas também.

### Regras do projeto (valem para tudo o que for feito)

- O servidor decide tudo o que vale (nota, XP, recompensas, permissões); o navegador só mostra.
- Nenhuma tela mostra número inventado: sem dados, a tela diz que ainda não há dados.
- Nenhum botão sem função: só entra na tela quando a funcionalidade existe.
- Textos da interface e do código em português, simples, para iniciantes.
- Cada funcionalidade nova vem com testes no `backend/testes/`.

### Branches

- `claude/project-thread-nzmv3s`: branch principal de desenvolvimento com o Claude.
- `testepainelprofessor`: branch para a reformulação do painel do professor (abaixo). Antes de começar,
  traga o que houver de novo no `claude/project-thread-nzmv3s`.

## Em andamento: reformular o painel do professor

Status em 02/12/2026: **só ideias, nada implementado ainda.** A pessoa quer debater o desenho antes de codar.

Status em 03/12/2026: O desenho completo do painel do professor e das atividades extras está em pythonquest/PAINEL-PROFESSOR.md. Leia antes de codar e siga as fases da seção 15.

### O que já existe hoje (ponto de partida)

- `frontend/js/paginas/professor.js`: uma página só, com a lista de turmas, a criação de turma e o painel de cada turma.
- `backend/app/rotas/professor.py`: `GET/POST /api/professor/turmas` e `GET /api/professor/turmas/{id}/painel`.
- `backend/app/servicos/painel.py`: erros mais comuns, assuntos difíceis, atividade de 14 dias, exercícios em que os alunos
  travam e alunos parados. Também tem `evolucao_do_aluno` e `revisao_do_aluno`, que servem de base para a visão por aluno.
- **Atividades extras** (`servicos/extras.py`, `rotas/extras.py`, `modelos/extras.py`, `frontend/js/paginas/extras.js`):
  - o professor importa um **JSON** (tipos `material`, `multipla_escolha` e `programa`) ou um **PDF**, para uma turma;
  - o PDF vira material de leitura, e as questões de múltipla escolha no formato `1) ... a) ... Resposta: b` viram atividades;
  - as atividades ficam fora da trilha;
  - não existe edição: só importar e apagar.
- Os tipos de exercício da trilha (YAML) são `multipla_escolha`, `completar`, `montar`, `achar_erro`, `programa`
  e a lição de conceitos.

### Objetivos

1. **Layout com painel lateral (abas)** no lugar da página única:
   - **Turmas**: criar turmas novas e ver os códigos de convite.
   - **Visão da turma**: um **seletor de turma** no topo, para ver uma turma por vez, com as informações gerais.
   - **Atividades**: criar e importar atividades novas.
   - **Validação/edição**: revisar as questões geradas.
   - **Gráficos**: dados da turma, no estilo de "Minha evolução".
   - **Alunos**: visão detalhada de cada aluno.
2. **Engine de atividades por JSON**:
   - um formato de JSON único e versionado, que o professor pode mandar pronto;
   - o formato precisa aceitar todos os tipos: marcar (múltipla escolha), ordenar blocos (`montar`), escrever código (`programa`),
     encaixar blocos de código na lacuna (`completar`), achar o erro e material;
   - **deixar espaço para tipos novos**: um registro de tipos (validador, corretor e componente de frontend por tipo),
     em vez de `if/else` espalhado;
   - o ideal é reaproveitar os mesmos tipos da trilha (YAML), para as extras e a trilha usarem o mesmo motor.
3. **PDF → LLM → JSON**:
   - o professor manda só o PDF;
   - o backend extrai o texto e chama uma LLM, passando o **schema do JSON esperado**, e a LLM devolve as questões nesse formato;
   - a resposta é validada pelo mesmo validador da importação por JSON;
   - reaproveitar `backend/app/ia/` (provedores plugáveis) e criar um uso novo além das dicas;
   - sem IA configurada, continua o leitor de PDF atual.
4. **Aba de validação/edição**:
   - o que veio do JSON ou da LLM entra como **rascunho**;
   - o professor edita tudo (enunciado, alternativas, blocos, casos de teste, dicas), cria questões novas do zero
     e apaga questões;
   - só depois **publica** para a turma;
   - os alunos nunca veem rascunho.
5. **Painel de gráficos da turma**, no estilo de "Minha evolução": atividade por dia, taxa de acerto por assunto,
   erros mais comuns e progresso na trilha.
6. **Painel por aluno**: histórico de questões (tentativas, acertos, erros, tipo de erro, dicas abertas, tempo até acertar),
   progresso na trilha e nas extras. Os dados já estão no banco (`envios`, `resultados_teste`, `dicas_vistas`, `progresso_exercicio`).
7. **Recompensas e insígnias**:
   - ao criar uma atividade, o professor define a recompensa (bytes e/ou XP, com limites decididos pelo servidor);
   - o professor também cria **insígnias** (nome, ícone e descrição) e dá a alunos, por atividade ou manualmente;
   - o aluno escolhe quais insígnias mostra no perfil.

### Pontos em aberto para debater

- Recompensa em XP pode distorcer o ranking, que hoje mede só estudo. Talvez as extras deem só bytes e insígnias,
  ou o XP delas tenha um teto.
- Qual LLM usar e onde fica a chave (`.env`, nunca no Git). Limite de tamanho do PDF e de custo por chamada.
- Rascunhos: tabela nova (atividade com estado `rascunho`/`publicada`) ou um campo novo em `atividades_extras`.
- Insígnia por turma ou global do professor; ícones de uma lista fixa em pixel art ou enviados pelo professor.
- Biblioteca de gráficos: SVG feito à mão (combina com o resto, que não tem build) ou uma lib leve.
- Ordem sugerida: layout com abas e seletor → painel por aluno e gráficos (só leitura, usam dados que já existem)
  → engine de tipos e JSON → rascunho, edição e publicação → PDF com LLM → recompensas e insígnias.
