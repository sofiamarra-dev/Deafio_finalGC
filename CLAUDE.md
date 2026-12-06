# CLAUDE.md

Contexto para o Claude Code retomar o trabalho em qualquer computador. Leia antes de mexer no projeto.

## O projeto

Repositório do trabalho final (Deafio_finalGC). O projeto ativo é o **PythonQuest** (`pythonquest/`): plataforma
gamificada para aprender Python, com trilha de salas, exercícios corrigidos no servidor, XP, ranking, criatura,
lojinha, batalhas, Arena (duelos) e painel do professor.

- Backend: FastAPI + SQLAlchemy + Alembic + SQLite (`pythonquest/backend/`). Testes com `pytest` em `backend/`.
- Frontend: HTML/CSS/JS puro, sem build (`pythonquest/frontend/`), rotas por `#hash`, um arquivo por página em `js/paginas/`.
- Conteúdo: exercícios em YAML (`backend/conteudo/`, formato em `backend/conteudo/LEIA-ME.md`).
- IA: pasta `backend/app/ia/` com uma IA por uso (`IA_PROVEDOR_DICAS` local, `IA_PROVEDOR_ATIVIDADES` externa; vazio = `IA_PROVEDOR`): dicas para o código do aluno e geração de questões a partir de PDF. Provedores: `lmstudio`, `ollama`, `gemini`, `openai_compativel`, `falso`.
- Conteúdo: os 6 módulos têm 16 exercícios cada (os módulos 3 a 6 entraram em 06/12/2026).
- Automações: `automacoes/n8n/` (resumo semanal, aviso de prazo, monitor, backup) e `pythonquest/rodar/backup.sh`.
- Documentação: `pythonquest/README.md`, `pythonquest/O-QUE-JA-FOI-FEITO.md`, `pythonquest/COMO-RODAR.md`,
  `pythonquest/AUDITORIA.md` (segurança), `pythonquest/PAINEL-PROFESSOR.md` e `pythonquest/PUBLICACAO.md` (plano de publicação).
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

- `noite/painel-fases`: branch onde o trabalho está acontecendo agora (painel do professor e publicação).
- `main`: branch principal (os PRs vão para ela).
- `claude/project-thread-nzmv3s` e `testepainelprofessor`: branches antigas de desenvolvimento.

## Painel do professor (feito)

O desenho está em `pythonquest/PAINEL-PROFESSOR.md`. As fases 1 a 9 da seção 15 foram implementadas
(abas e seletor, regras de turma, gráficos e alunos, biblioteca e editor, publicação, tentativas, XP da turma,
conquistas e geração por IA a partir de PDF). A fase 9 só tem o **provedor falso**: nenhuma IA de verdade está ligada.

## Em andamento: publicar na internet (decidido em 04/12/2026)

**Leia `pythonquest/PUBLICACAO.md` antes de mexer em qualquer coisa disto.** Ele tem a arquitetura, os motivos
de cada escolha e as pendências em ordem, com status.

Resumo do que foi decidido:

- ~20 alunos, não simultâneos; **pode haver menores de idade** (cuidados de LGPD obrigatórios); **n8n é exigência** do trabalho.
- Servidor no **PC de casa** (Ryzen 5800X3D, 40 GB, RX 6600 8 GB), ligado o dia todo, com tudo dentro do **WSL2**
  e **fora do OneDrive**.
- Acesso público por **Tailscale Funnel** (link fixo `*.ts.net`, HTTPS, sem domínio, sem abrir porta; os alunos não instalam nada).
  Plano B: Cloudflare quick tunnel.
- **Corretor no Docker** (Docker Engine no WSL2). O `CORRETOR=local` não é sandbox de verdade e não vai para a internet.
  A correção de código continua no servidor (corrigir no navegador permitiria fraude).
- **n8n** no mesmo PC, painel sem acesso público, lendo uma rota do app com token que só entrega dados agregados.
  Automações só para professores e administrador: resumo semanal, aviso de prazo, monitor do servidor e backup.
- **IA dividida**: dicas para o aluno com IA **local** (LM Studio/Ollama com Vulkan no Windows, porque a RX 6600 não
  tem ROCm no WSL), para o código de menores não sair de casa; geração de questões a partir de PDF com **LLM externa**
  (só material do professor). Em aberto: LLM paga sem treino com os dados ou grátis.

Ordem: etapa 1 (pendências antes da internet) → etapa 2 (hospedagem) → etapa 3 (n8n) → etapa 4 (IA).

### Situação em 04/12/2026: **no ar**, testado pelo 4G

- Etapas 1 e 2 feitas. Site público: `https://pythonquest.tailb08857.ts.net` (Tailscale Funnel → porta 8100).
- Servidor de produção: cópia do repositório **dentro do Ubuntu (WSL2)** em `~/Deafio_finalGC`, com `.env` de produção
  próprio (não vai para o Git). **Ligar é manual** (decisão do dono): no Ubuntu,
  `cd ~/Deafio_finalGC && git pull && bash pythonquest/rodar/servidor.sh` (Ctrl+C desliga).
- A pasta do OneDrive (Windows) continua sendo onde se desenvolve (`rodar/windows.bat`, porta 8000, `CORRETOR=local`).
  Fluxo: desenvolver no Windows → commit/push → `git pull` no Ubuntu → religar o servidor.
- Pelo `wsl.exe` a partir do Git Bash: use `MSYS_NO_PATHCONV=1` para caminhos `/mnt/...`, e variáveis `$X` dentro de
  `bash -lc '...'` se perdem (o comando passa por dois shells). Testes por script contra o link público: rode no Ubuntu
  (o Python do Windows tem certificados raiz antigos e recusa o certificado do Let's Encrypt).
- Testes com `CORRETOR=docker` no Ubuntu levam ~17 min (um contêiner por correção); no Windows, ~4 min.

- O Funnel fica configurado de forma permanente (`tailscale funnel --bg 8100`, sobrevive a reinício). Com o servidor
  desligado, o link responde erro 502. Para tirar o link do ar: `tailscale funnel reset` no PowerShell.
- Carregamento visível (05/12/2026): `frontend/js/componentes/carregamento.js` mostra uma barra no topo e faz o botão
  clicado girar quando um pedido passa de 250 ms. Consultas que se repetem sozinhas usam `{ silencioso: true }` no `api.js`.
- Dicas por IA (06/12/2026): ligadas no site. `POST /api/exercicios/{id}/dicas` recebe `{codigo, erro}` e devolve a dica
  fixa e, quando a IA de dicas está configurada, `texto_ia`. O servidor de produção ainda está com a IA desligada
  (falta instalar o LM Studio/Ollama no Windows e preencher `IA_*_DICAS`).
- O exemplo de JSON de atividade para o professor fica em `app/servicos/biblioteca.py` (`EXEMPLO_JSON`), servido em
  `GET /api/professor/atividades/exemplo`.

Próximos passos (ver `PUBLICACAO.md`; o código de todas as etapas está pronto, falta o que depende do dono):
SMTP no `.env` de produção (sugerido Gmail com senha de app), BitLocker, instalar o n8n e importar os fluxos de
`automacoes/n8n/`, preparar a senha do backup, instalar a IA local para as dicas e decidir a IA externa dos PDFs.
