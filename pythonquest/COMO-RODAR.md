# Como rodar o PythonQuest em outro computador

Passo a passo para Windows (por exemplo, no PC da faculdade). Leva uns 10 minutos na primeira vez.
**Vai usar um Mac?** Veja logo abaixo; o resto do documento (configurações, primeiro uso, problemas) vale para os dois.

---

## No Mac

1. **Instale o Python 3.12 ou mais novo:** https://www.python.org/downloads/macos/ (o `python3` que já vem no Mac
   é antigo e não serve). Confira no Terminal: `python3.12 --version`.
2. **Docker Desktop** é opcional (https://www.docker.com/products/docker-desktop/). Sem ele, o projeto usa o corretor local.
3. **Baixe o projeto** igual ao passo 2 abaixo (no Mac, o Git já vem com as "ferramentas de linha de comando":
   se o Terminal pedir para instalá-las, aceite).
4. **Rode** com o clique duplo no `rodar/mac.command` (passo a passo logo abaixo). Ele faz tudo o que o `rodar/windows.bat`
   faz no Windows (ambiente virtual, dependências, `.env` com código de professor, banco, exercícios)
   e abre **http://127.0.0.1:8000** no navegador.

### Como dar o clique duplo (pelo Finder)

> **Atenção:** o clique duplo tem que ser no **Finder** (o programa de pastas do Mac), não na lista de arquivos do
> VS Code. No VS Code o clique duplo só abre o arquivo para editar, e o servidor não liga.

1. Clique no **ícone do Finder** no Dock (a barra de ícones no pé da tela): é a carinha azul e branca, geralmente
   a primeira à esquerda.
2. Vá até a pasta **Deafio_finalGC → pythonquest → rodar**. Se não achar, aperte **Cmd+Shift+G**, cole
   `~/Deafio_finalGC/pythonquest/rodar` e aperte Enter.
   *Atalho pelo VS Code:* clique com o botão direito em `rodar/mac.command` na lista de arquivos → **Revelar no Finder**.
3. Dê **dois cliques rápidos** em **mac.command**.
4. Abre uma janela preta do Terminal. Espere uns segundos: o site abre sozinho no navegador
   (se não abrir, digite **http://127.0.0.1:8000**).
5. **Deixe a janela do Terminal aberta** enquanto usa o site: se fechar, o site cai.
6. **Para desligar:** feche a janela do Terminal (ou aperte **Ctrl+C** nela).

**Se o Mac mostrar um aviso** de que não pode abrir o arquivo (desenvolvedor não identificado): clique com o
**botão direito** em `rodar/mac.command` → **Abrir** → **Abrir** de novo. Só na primeira vez.
Se disser que **não tem permissão**, rode pelo Terminal (jeito abaixo).

**Se aparecer "a porta 8000 já está em uso":** o servidor já está ligado em outra janela do Terminal. Use essa
janela (o site já está no ar), ou feche-a e dê os dois cliques de novo.

### Testar com amigos (Arena) na mesma rede Wi-Fi

A Arena só junta alunos **da mesma turma, no mesmo servidor**. Não adianta cada um rodar no próprio computador
(cada computador tem o seu banco). **Um** computador é o servidor e os outros entram pelo navegador:

1. No computador que vai ser o servidor, dê **dois cliques em `rodar/mac-rede.command`** (ou `bash rodar/mac.sh --rede`).
2. A janela do Terminal mostra o endereço para os amigos, algo como **`http://10.41.59.233:8000`**.
   Se o Mac perguntar se o Python pode **aceitar conexões**, clique em **Permitir**.
3. Os amigos precisam estar **no mesmo Wi-Fi** e abrir esse endereço no navegador (não precisam instalar nada).
4. Você cria a conta de **professor** (com o `CODIGO_PROFESSOR` do seu `.env`), cria uma turma e passa o
   **código da turma**. Cada amigo cria uma conta de **aluno** com esse código.
5. Para duelar, os dois precisam ter feito pelo menos um exercício em comum (a pergunta do duelo sai deles)
   e estar com a página da Arena aberta.

**Cuidados:** com `CORRETOR=local`, o código que os amigos enviam roda no **seu** computador: use só com gente de
confiança (com o Docker Desktop aberto e `CORRETOR=docker` é seguro). Redes de faculdade às vezes bloqueiam um
computador de falar com outro: se os amigos não conseguirem abrir o endereço, use o roteador do celular de alguém
como Wi-Fi para todos.

### Sem o Finder: pelo Terminal (ou pelo terminal do VS Code)

No VS Code: menu **Terminal → Novo Terminal**, e digite:

```bash
cd pythonquest
bash rodar/mac.sh
```

Opções: `--porta 8080` (outra porta), `--sem-navegador` (não abre o navegador), `--so-preparar` (prepara sem ligar o servidor).

### Jeito manual, comando por comando

```bash
cd pythonquest/backend
python3.12 -m venv .venv                 # só na primeira vez
source .venv/bin/activate                # toda vez que abrir um terminal novo
pip install -r requirements.txt          # só na primeira vez (e quando mudar o requirements.txt)
cp .env.exemplo .env                     # só na primeira vez; depois edite o .env (passo 5)
python -m alembic upgrade head           # cria/atualiza o banco
python -m app.conteudo.importar          # carrega os módulos e exercícios
python -m app.contas_teste               # contas de teste (aluno@teste.com e professor@teste.com, senha teste1234)
python -m uvicorn app.main:app --reload  # liga o servidor
```

No Mac, os caminhos usam `/` em vez de `\` (por exemplo, `backend/.env`), e o Simple Browser do VS Code abre com **Cmd+Shift+P**.

---

## 1. Instale o que precisa

| Programa | Precisa? | Onde baixar |
|---|---|---|
| **Python 3.12 ou mais novo** | Sim | https://www.python.org/downloads/ (na instalação, marque **"Add python.exe to PATH"**) |
| **Git** | Para baixar pelo terminal | https://git-scm.com/download/win (ou baixe o ZIP, veja o passo 2) |
| **VS Code** | Recomendado | https://code.visualstudio.com/ |
| **Docker Desktop** | Opcional | https://www.docker.com/products/docker-desktop/ (sem ele, o projeto usa o corretor local, veja o passo 5) |

Se o computador já tem o Python instalado, confira a versão no terminal: `python --version`.

---

## 2. Baixe o projeto

O código mais novo está na branch **`claude/project-thread-nzmv3s`** (ainda não foi para a `main`).

**Com Git** (no terminal):

```powershell
git clone -b claude/project-thread-nzmv3s https://github.com/sofiamarra-dev/Deafio_finalGC.git
cd Deafio_finalGC
```

**Sem Git:** abra https://github.com/sofiamarra-dev/Deafio_finalGC, troque a branch para `claude/project-thread-nzmv3s`
no botão de branches (canto superior esquerdo da lista de arquivos), clique em **Code → Download ZIP** e extraia o ZIP.

---

## 3. Rode (jeito fácil)

Abra a pasta `pythonquest\rodar` e dê **dois cliques em `windows.bat`**.

Na primeira vez ele faz tudo sozinho:

1. procura o Python;
2. cria o ambiente virtual (`backend\.venv`) e instala as dependências;
3. cria o arquivo de configuração `backend\.env`, com um **código de professor** novo, que aparece na tela (anote);
4. cria o banco de dados, carrega os exercícios e prepara as **contas de teste** (veja o passo 6);
5. liga o servidor e abre o site no navegador: **http://127.0.0.1:8000**.

Nas outras vezes ele só confere e liga o servidor. Para **desligar**, aperte **Ctrl+C** na janela (ou feche a janela:
se sobrar um servidor antigo escondido segurando a porta, o `windows.bat` desliga ele sozinho na próxima vez).

Pelo terminal do VS Code, o mesmo script é:

```powershell
cd pythonquest
powershell -ExecutionPolicy Bypass -File rodar\windows.ps1
```

Opções: `-Porta 8080` (outra porta), `-SemNavegador` (não abre o navegador), `-SoPreparar` (prepara sem ligar o servidor).

---

## 4. Rode (jeito manual, comando por comando)

Se preferir fazer na mão, no terminal do VS Code (**Terminal → Novo Terminal**):

```powershell
cd pythonquest\backend
python -m venv .venv                     # só na primeira vez
.venv\Scripts\Activate.ps1               # toda vez que abrir um terminal novo
pip install -r requirements.txt          # só na primeira vez (e quando mudar o requirements.txt)
copy .env.exemplo .env                   # só na primeira vez; depois edite o .env (passo 5)
python -m alembic upgrade head           # cria/atualiza o banco
python -m app.conteudo.importar          # carrega os módulos e exercícios
python -m app.contas_teste               # contas de teste (aluno@teste.com e professor@teste.com, senha teste1234)
python -m uvicorn app.main:app --reload  # liga o servidor
```

Abra **http://127.0.0.1:8000**. Para desligar: **Ctrl+C** no terminal.

Se o PowerShell disser que **a execução de scripts está desabilitada**, rode uma vez:
`Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` e responda `S`.

---

## 5. Configurações (arquivo `backend\.env`)

O `.env` não vai para o GitHub: cada computador tem o seu. O `rodar/windows.bat` cria um pronto; para mudar algo, abra no VS Code.

| Configuração | O que é |
|---|---|
| `CODIGO_PROFESSOR` | Código que o professor digita em **Criar conta → Sou professor**. Vazio = cadastro de professor desligado. |
| `CORRETOR` | `docker` (seguro, precisa do Docker Desktop aberto) ou `local` (roda o código dos alunos no próprio computador; serve para desenvolver e apresentar, não para alunos de verdade). O `rodar/windows.bat` escolhe `local` se o Docker não estiver aberto. |
| `SMTP_HOST`, `SMTP_USUARIO`, `SMTP_SENHA` | E-mail que manda os links de **"Esqueci minha senha"**. Sem isso, o link aparece no terminal do servidor. O `.env.exemplo` explica como usar o Gmail. |
| `URL_SITE` | Endereço que vai no link do e-mail. Troque quando o site estiver na internet. |

Depois de mudar o `.env`, desligue e ligue o servidor de novo.

Com `CORRETOR=docker`, baixe uma vez a imagem do corretor: `docker pull python:3.12-alpine` (o `rodar/windows.bat` faz isso sozinho).

---

## 6. Primeiro uso

Cada computador tem o **seu banco**: as contas criadas num PC não existem no outro.

**Para testar, use as contas de teste.** Na tela **Entrar** aparecem os botões **Entrar como aluno** e
**Entrar como professor** (só em desenvolvimento). Não precisa lembrar senha nenhuma:

| Conta | E-mail | Senha |
|---|---|---|
| Aluno de teste | `aluno@teste.com` | `teste1234` |
| Professor de teste | `professor@teste.com` | `teste1234` |

Os dois já estão na **Turma de teste** (código `TESTE2`). Toda vez que o `windows.bat` roda, as contas de teste são
conferidas: se alguém trocou a senha delas, volta a ser `teste1234`.

Contas de verdade:

- **Aluno:** clique em **Começar agora** e crie uma conta.
- **Professor:** em **Criar conta**, escolha **Sou professor** e use o `CODIGO_PROFESSOR` do `.env`. Depois crie uma turma e passe o código dela para os alunos.

### Esqueceu a senha de uma conta?

- **Pelo site:** **Entrar → Esqueci minha senha**. Sem e-mail configurado, o link aparece no terminal do servidor (a janela do `windows.bat`).
- **Pelo terminal** (na pasta `pythonquest\backend`, com o ambiente ativado):
  ```powershell
  python -m app.trocar_senha                     # lista as contas que existem neste banco
  python -m app.trocar_senha aluna@escola.br     # troca a senha dessa conta
  ```

Em desenvolvimento, a tela de Entrar diz exatamente o que deu errado: **"Não existe conta com esse e-mail neste servidor"**
(a conta foi criada em outro computador ou com outro e-mail) ou **"Senha errada"**. O botão **Mostrar** no campo de
senha ajuda a conferir o que o navegador preencheu sozinho. Em produção a mensagem é sempre "E-mail ou senha incorretos",
para ninguém descobrir pelo site quais e-mails têm conta.

Para levar as contas de um computador para outro, copie o arquivo `backend\pythonquest.db` (com o servidor desligado).

---

## 7. Abrir o site dentro do VS Code

1. **Ctrl+Shift+P** (ou menu **Exibir → Paleta de Comandos**).
2. Digite **Simple Browser** e escolha **Simple Browser: Show**.
3. Digite `http://127.0.0.1:8000`.

Depois de salvar uma mudança no código, clique na setinha de recarregar da aba.

---

## 8. Atualizar com as mudanças novas do GitHub

```powershell
git pull
```

e rode o `rodar/windows.bat` de novo (ele atualiza as dependências e o banco). Pelo jeito manual: `pip install -r requirements.txt`,
`python -m alembic upgrade head` e `python -m app.conteudo.importar`.

---

## 9. Testes

```powershell
cd pythonquest\backend
.venv\Scripts\Activate.ps1
pytest
```

Testes do frontend (precisa do Node.js, https://nodejs.org/): na pasta do projeto, `node --test pythonquest/frontend/testes/`.

### Backup do banco antes de mexer nele

Antes de rodar uma migração num banco com dados que importam, faça uma cópia (com o servidor parado):

```powershell
cd pythonquestackend
mkdir backups -Force
copy pythonquest.db backups\pythonquest-AAAAMMDD.db
```

A pasta `backups` não vai para o Git (arquivos `.db` são ignorados). Para voltar, pare o servidor e copie o arquivo
de volta para `pythonquest.db`.

---

## 10. Problemas comuns

| Problema | Solução |
|---|---|
| "Não achei o Python 3.12" | Instale o Python (passo 1) marcando **Add python.exe to PATH**, feche e abra o terminal. |
| "Address already in use" / porta em uso | Já tem um servidor ligado. Rode o `rodar\windows.bat` (ele desliga o servidor antigo deste projeto sozinho), feche o outro terminal (ou Ctrl+C nele), ou use outra porta: `rodar\windows.ps1 -Porta 8080`. |
| Não consigo entrar com a minha senha | Leia a mensagem: "Não existe conta" = a conta é de outro computador/banco; "Senha errada" = use **Esqueci minha senha** ou `python -m app.trocar_senha <e-mail>`. Para testar, use os botões das **contas de teste**. |
| "Muitas senhas erradas: este e-mail ficou bloqueado" | Depois de 8 senhas erradas o e-mail fica bloqueado por 15 minutos. Para liberar já, desligue e ligue o servidor. |
| O terminal avisa que o banco está desatualizado | Rode `python -m alembic upgrade head` (ou o `rodar/windows.bat` de novo). |
| "Não há exercícios no banco" | Rode `python -m app.conteudo.importar`. |
| "Verificar" diz que o corretor está fora do ar | Abra o Docker Desktop, ou use `CORRETOR=local` no `.env`. |
| A página não mostra uma mudança | Recarregue a página (⟳). O servidor já força o navegador a pegar a versão nova. |
| "Sem conexão com o servidor" no site | O servidor está desligado: rode o `rodar/windows.bat` (Windows) ou `rodar/mac.command` (Mac) de novo. |
| Mac: "Não achei o Python 3.12" | Instale pelo python.org (seção **No Mac**), feche e abra o Terminal. |
