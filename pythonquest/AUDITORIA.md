# Auditoria do PythonQuest: segurança, banco de dados e Arena

Data: 03/12/2026.

**Resultado:** 236 testes do backend e 6 do frontend passando. A Arena também foi testada num navegador de verdade,
com dois alunos duelando ao vivo.

Este documento registra o que foi auditado, os problemas encontrados, a causa de cada um, a correção feita e
como ela foi validada. No fim estão as pendências, com o motivo de cada uma.

---

## 1. O que foi auditado

- **Contas**: login, cadastro, sessões, cookies e limites de tentativas.
- **Permissões**: aluno e professor, troca de IDs na URL, XP e bytes.
- **API**: validação, tamanho dos pedidos, cabeçalhos de segurança e configuração de produção.
- **Corretor**: o código do aluno, com Docker e sem Docker (`CORRETOR=local`).
- **Banco de dados**: integridade, migrações, índices e backup.
- **Arena**: o fim do combate e a interferência em outras telas (o bug principal), além de cliques ao mesmo tempo,
  convites vencidos, desistência e abandono.
- **Frontend**: o roteador, as consultas repetidas, os temporizadores e os eventos de cada página.

---

## 2. Problemas encontrados e correções

### 2.1 A Arena puxava o aluno de volta para o duelo (bug principal)

**Sintoma:** o aluno saía do duelo para a loja ou para a trilha e, segundos depois, voltava sozinho para a tela do
duelo. Contagens, golpes e sons do combate também continuavam tocando em outras telas.

**Causa:** o roteador trocava o conteúdo da tela, mas não encerrava a página anterior. A consulta da Arena
(feita a cada segundo), os temporizadores da contagem e as animações continuavam rodando. Quando a resposta do
servidor chegava, o código da página velha mandava o navegador para `#arena/<duelo>` de novo.

**Correção:** cada página ganhou um **ciclo de vida** (`frontend/js/ciclo.js`):

- o roteador cria um ciclo novo para cada página e encerra o da anterior;
- o ciclo encerrado:
  - cancela as consultas ao servidor que ainda estavam no meio (AbortController);
  - para os temporizadores e as repetições;
  - remove os eventos de teclado e os observadores registrados;
  - impede a página velha de navegar;
- a Arena, a batalha, os golpes, o modal, o tour, o cenário, o avatar e a trilha passaram a usar o ciclo;
- no fim do duelo, as consultas param na hora;
- se uma página falha ao abrir, a tela explica o que houve e oferece "Tentar de novo", em vez de ficar em branco.

**Arquivos:**

- `frontend/js/ciclo.js` (novo);
- `roteador.js`;
- `api.js`;
- `paginas/arena.js`;
- `paginas/batalha.js`;
- `paginas/trilha.js`;
- `componentes/golpe.js`, `modal.js`, `tour.js`, `cenario.js` e `avatar-trilha.js`;
- `exercicios/multipla-escolha.js`;
- `css/base.css`.

### 2.2 Duelos ficavam "em andamento" para sempre

**Sintoma:** quando um aluno fechava a aba no meio do duelo, o duelo nunca terminava. Os dois ficavam marcados
como "ocupados" no saguão, e o saguão mandava o outro aluno para um duelo morto.

**Causa:** o servidor só fechava uma rodada quando alguém respondia ou quando o tempo acabava. Nenhuma regra
encerrava um duelo em que alguém tinha sumido.

**Correção:** regra de **abandono**:

- quem some por 3 rodadas seguidas perde o duelo, e o outro vê "seu colega saiu";
- se os dois somem, o duelo termina sozinho e vence quem tinha mais vida;
- antes de mostrar quem está ocupado, o saguão faz avançar os duelos parados.

**Arquivos:**

- `backend/app/servicos/duelo.py`;
- `frontend/js/paginas/arena.js`, com os textos do abandono.

### 2.3 Cliques ao mesmo tempo na Arena

**Problema:** dois aceites do mesmo convite, ou duas respostas ou desistências chegando juntas, podiam ser
processados duas vezes.

**Correção:**

- as ações que mudam um duelo passam uma de cada vez (`TRAVA_ARENA`) e já saem gravadas;
- a desistência usa uma atualização condicional (só muda se o duelo ainda estiver em andamento);
- depois que o duelo acaba, nada mais muda nele.

**Arquivos:** `backend/app/rotas/arena.py` e `backend/app/servicos/duelo.py`.

### 2.4 Chaves estrangeiras desligadas no banco

**Problema:**

- o SQLite vem com as chaves estrangeiras **desligadas**, então os `ON DELETE CASCADE` das tabelas não valiam nada;
- também não havia modo WAL nem espera quando duas gravações chegavam juntas ("database is locked").

**Correção:**

- `PRAGMA foreign_keys=ON`, `journal_mode=WAL`, `synchronous=NORMAL` e `busy_timeout` em toda conexão do servidor;
- as **migrações** continuam com as chaves desligadas, e isso é de propósito. Para alterar uma tabela no SQLite,
  o Alembic recria a tabela e apaga a antiga. Com as chaves ligadas, esse apagar levaria junto, em cascata,
  as linhas das tabelas filhas.

**Arquivos:** `backend/app/db.py` e `backend/migracoes/env.py`.

### 2.5 Corretor sem Docker conseguia mexer no servidor

**Problema:** com `CORRETOR=local`, o código do aluno rodava como um Python comum. Ele conseguia:

- ler o `.env` e o banco;
- gravar arquivos;
- abrir conexões de rede;
- criar processos;
- ver as variáveis de ambiente.

Além disso, processos filhos sobreviviam ao tempo limite.

**Correção:**

- um **guarda** (audit hook do Python) bloqueia:
  - leitura fora da pasta do caso e da instalação do Python;
  - gravação;
  - rede;
  - subprocessos;
  - `ctypes` e `gc`;
  - alteração de variáveis de ambiente;
- o guarda fica fechado dentro de uma função, e o código do aluno não alcança o estado dele;
- o código roda sem as variáveis de ambiente do servidor;
- o processo e todos os filhos são encerrados no fim (grupo de processos no Mac e Linux; `taskkill /T` no Windows);
- a saída vai para arquivos e é cortada em 64 KB;
- a entrada e a saída usam UTF-8, para os acentos saírem certos no Windows.

**Brecha achada depois (03/12/2026) e corrigida:** o guarda conferia o caminho com funções que o próprio aluno
conseguia trocar. Com duas linhas (`os.path.realpath = ...` ou `builtins.isinstance = ...`), o aluno lia qualquer
arquivo do servidor, inclusive o `.env` e o banco. Agora:

- o guarda recusa **toda** abertura de arquivo; os módulos comuns (math, random, collections, json, re, datetime,
  statistics...) são carregados antes de o código do aluno rodar;
- quando é chamado, o guarda não usa nenhuma função de módulo nem builtin: só compara textos e usa valores
  guardados na hora de instalar;
- também bloqueia montar código à mão (`code.replace`, `marshal`);
- testes: `test_sandbox_nao_e_enganado_trocando_funcoes_que_a_guarda_usaria` e os seguintes, em `test_corretor.py`.

Mesmo assim, não é um isolamento perfeito: quem domina os detalhes internos do Python ainda pode achar brechas.
Serve para testes com pessoas conhecidas; aberto ao público, use o Docker.

No Docker, o contêiner ganhou nome, limite de arquivos abertos e de tamanho de arquivo, e é removido com
`docker rm -f` quando estoura o tempo.

**Arquivos:** `backend/app/correcao/executor.py` e `backend/app/correcao/sandbox.py`.

### 2.6 Contas: limites fáceis de contornar

**Problema:**

- o limite de tentativas de login era só por e-mail: trocando o e-mail, dava para tentar sem parar;
- não havia limite de cadastros;
- o login respondia mais rápido quando o e-mail não existia, então dava para descobrir e-mails pelo tempo;
- as sessões vencidas nunca eram apagadas;
- dois cadastros iguais ao mesmo tempo davam erro 500.

**Correção:**

- limite de 30 falhas de login a cada 15 minutos **por computador**, além do limite por e-mail;
- limite de 20 contas novas por hora por computador;
- o login confere uma senha falsa quando a conta não existe, para gastar o mesmo tempo;
- as sessões vencidas são apagadas a cada login;
- o cadastro repetido devolve 409 ("e-mail já cadastrado").

Em desenvolvimento, a mensagem de erro do login continua dizendo se o e-mail não existe ou se a senha está errada.
Isso é de propósito, para ajudar nos testes. Em produção, a mensagem é a mesma nos dois casos.

**Arquivos:**

- `backend/app/servicos/autenticacao.py`;
- `backend/app/servicos/senhas.py`;
- `backend/app/rotas/contas.py`.

### 2.7 Servidor sem cabeçalhos de segurança

**Problema:**

- não havia cabeçalhos de segurança nem limite de tamanho para os pedidos;
- a documentação da API ficava aberta em produção.

**Correção:**

- todas as respostas levam os cabeçalhos:
  - `Content-Security-Policy`;
  - `X-Content-Type-Options: nosniff`;
  - `X-Frame-Options: DENY`;
  - `Referrer-Policy`;
  - `Permissions-Policy`;
- em produção, também vai o `Strict-Transport-Security`;
- pedidos acima de 16 MB são recusados (413) antes de o corpo ser lido;
- `/api/docs` fica desligado em produção.

**Arquivo:** `backend/app/main.py`.

### 2.8 Índices faltando

**Problema:** a Arena consulta `duelos.estado` a cada segundo, e todo login consulta `sessoes.expira_em`.
Nenhuma das duas colunas tinha índice.

**Correção:** a migração `a7c9e1b3d5f2_indices_e_integridade.py` cria `ix_duelos_estado` e `ix_sessoes_expira_em`.

---

## 3. Banco de dados: como a migração foi aplicada

1. A migração foi testada primeiro numa **cópia** do banco: upgrade, downgrade e upgrade de novo.
2. Depois, num banco criado do zero, com as 18 migrações.
3. Antes de mexer no banco de verdade, foi feito um backup com a função de backup do SQLite, que é segura com o
   modo WAL. O arquivo ficou em `backend/backups/`, que não vai para o Git.
4. Conferências feitas depois de aplicar a migração:
   - a quantidade de linhas das 32 tabelas ficou igual: **nenhum dado perdido**;
   - `PRAGMA foreign_key_check`: nenhuma violação;
   - `PRAGMA integrity_check`: ok.

As instruções de backup estão no `COMO-RODAR.md`, na seção 9.

---

## 4. Como tudo foi validado

### Testes automáticos

- **Backend**: 236 testes passando. Antes da auditoria eram 215.
- **Testes novos:**
  - `testes/test_seguranca.py`:
    - cabeçalhos de segurança;
    - pedido grande demais;
    - mensagem igual no login em produção;
    - limite por computador;
    - limite de cadastros;
    - cookie protegido;
    - sessões vencidas;
    - chaves estrangeiras ligadas;
    - cascata ao apagar;
    - índices;
  - `testes/test_corretor.py`:
    - tentativas de ler o `.env`, o banco e o `config.py`;
    - tentativa de listar pastas;
    - tentativas de gravar, abrir rede, criar processos, usar `os.system`, `ctypes` e `gc`;
    - tentativa de ver as variáveis de ambiente;
    - Python comum, com acentos, continua funcionando;
    - corte da saída em 64 KB;
  - `testes/test_duelo.py`:
    - abandono por 3 rodadas;
    - duelo esquecido pelos dois;
    - nada muda depois do fim;
    - dois aceites ao mesmo tempo abrem só um duelo.
- **Frontend**: 6 testes passando, e todos os arquivos JS alterados passam no `node --check`.

### Teste no navegador

Foi feito com dois alunos, num duelo ao vivo, sobre uma cópia do banco. Todos estes casos passaram:

- o saguão leva os dois alunos ao duelo;
- saindo para a loja no meio do duelo:
  - não sai mais nenhum pedido da Arena;
  - o aluno continua na loja;
  - nada do duelo fica na tela;
- recarregando a página no meio do duelo, o duelo volta;
- quando o rival desiste:
  - a tela final aparece;
  - as consultas param;
  - "Voltar para a Arena" não puxa para o duelo encerrado;
- saindo do saguão, as consultas param;
- saindo de uma batalha contra o treinador durante a contagem, tudo para, e voltando ela continua de onde parou;
- nenhum erro no console;
- todas as páginas (visitante, aluno e professor) abrem sem erro de console nem de CSP.

---

## 5. Pendências

| Pendência | Por que ficou | O que fazer |
|---|---|---|
| `CORRETOR=local` é mais fraco que o Docker | Um guarda dentro do próprio processo é uma barreira, não um isolamento de verdade | Em produção, usar sempre o Docker |
| No Windows, sem Docker, um processo "neto" órfão pode sobrar depois de uma saída normal | O Windows não tem grupo de processos como o Mac e o Linux | Já está mitigado: o guarda bloqueia criar processos |
| Os limites de tentativas e a trava da Arena ficam na memória | Só valem com **um** processo do servidor, que é como o projeto roda hoje | Com vários workers, levar para o banco ou para o Redis |
| Pedido enviado em partes (*chunked*, sem `Content-Length`) escapa do limite de 16 MB | O limite é conferido pelo cabeçalho, antes de ler o corpo | Limitar também no proxy (nginx) em produção |
| `duelos.vencedor_id` não tem `ondelete` | Hoje não existe como apagar um usuário | Ajustar se isso for criado |
| A CSP precisa de `'unsafe-eval'` | O Skulpt (o Python que roda no navegador) depende disso | Nada a fazer enquanto o Skulpt for usado |
| O corretor com Docker não foi rodado nesta auditoria | O Docker não está instalado no computador da auditoria | Rodar `pytest` com `CORRETOR=docker` num computador com Docker |

---

## 6. Como rodar e testar

```bash
bash pythonquest/rodar/mac.sh        # Mac (no Windows: pythonquest\rodar\windows.bat)
```

O script aplica as migrações novas sozinho. Rode de novo depois de cada `git pull`.

```bash
cd pythonquest/backend && .venv/Scripts/python -m pytest -q   # backend (no Mac: .venv/bin/python)
node --test pythonquest/frontend/testes/                       # frontend, na raiz do repositório
```
