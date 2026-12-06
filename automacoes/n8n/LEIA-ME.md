# Automações do PythonQuest (n8n)

Fluxos prontos para importar no n8n. São **só para professores e para o administrador**: nada daqui vai para aluno.

| Arquivo | Quando roda | O que faz | Precisa de |
|---|---|---|---|
| `resumo-semanal.json` | toda segunda, 8h | **um e-mail por professor**, com todas as turmas dele (quem está parado, erros comuns, exercícios difíceis, progresso nas salas) e as atividades que fecham nos próximos 7 dias | token + SMTP |
| `aviso-de-prazo.json` | a cada 6 h | avisa o professor quando uma atividade fecha em até 48 h e ainda falta aluno (cada atividade é avisada uma vez; várias juntas vão num e-mail só) | token + SMTP |
| `monitor-do-servidor.json` | a cada 5 min | consulta `/api/saude`; depois de 2 falhas seguidas avisa o administrador, e avisa de novo quando o site volta | SMTP |
| `backup-diario.json` | todo dia, 3h | roda `pythonquest/rodar/backup.sh` (cópia criptografada do banco + retenção) e avisa se falhar | n8n no mesmo PC + SMTP |
| `relatorio-da-turma.json` | dias úteis, 18h | versão antiga do relatório: entra no site com login de professor (veja o fim deste arquivo) | login de professor + Gmail |

Os quatro primeiros usam as rotas `/api/integracao` (detalhes em `pythonquest/INTEGRACAO-E-METRICAS.md`), que entregam
**só dados agregados**: nome e números, sem código e sem e-mail de aluno.

## 1. Preparar o PythonQuest

1. No `.env` do servidor de produção (Ubuntu, `~/Deafio_finalGC/pythonquest/backend/.env`), preencha `INTEGRACAO_TOKEN`
   com um texto longo (32 caracteres ou mais em produção):
   ```
   python3 -c "import secrets; print(secrets.token_urlsafe(32))"
   ```
2. Religue o servidor (`bash pythonquest/rodar/servidor.sh`).

## 2. Credenciais no n8n (criadas uma vez, usadas por todos os fluxos)

- **Header Auth** (para os nós "Listar turmas", "Resumo de cada turma" e "Atividades perto do prazo"):
  nome `Authorization`, valor `Bearer <o token>`. O token fica só aqui e no `.env`: nunca em print, commit ou mensagem.
- **SMTP** (nós "Enviar e-mail"): por exemplo, Gmail com senha de app (`smtp.gmail.com`, porta 465, SSL).
  Troque também o campo "From Email" (`SEU_GMAIL@gmail.com`).

## 3. Importar e ajustar

Para cada arquivo: **Workflows → Import from File**, escolha as credenciais nos nós que pedem e ajuste o nó **Configuração**:

- `base_url`: o endereço do site (hoje `https://pythonquest.tailb08857.ts.net`). Com o n8n no mesmo PC, pode usar
  `http://127.0.0.1:8100` (não passa pela internet).
- `email_teste`: se preenchido, **todos** os e-mails vão para ele, em vez de irem aos professores. Use para testar e
  depois deixe vazio.
- `email_admin` (monitor e backup): quem recebe os avisos do servidor.

Clique em **Test workflow** (gatilho "Testar agora") e confira o e-mail. Depois, **ative** o fluxo.
O aviso de prazo e o monitor lembram o que já avisaram só quando o fluxo está ativo (nos testes manuais, avisam toda vez).

Para testar o aviso de prazo, publique uma atividade com prazo para daqui a 1 dia numa turma que tenha alunos.
Para testar sem alunos de verdade, use a turma simulada (`python -m app.turma_simulada`, só em desenvolvimento).

## 4. Backup diário

O `rodar/backup.sh` roda no Ubuntu, onde está o servidor. Ele:

1. copia o banco com a função de backup do SQLite (funciona com o servidor ligado) e confere a cópia;
2. compacta e **criptografa** (gpg, AES256): o arquivo sem criptografia nunca fica no disco;
3. guarda em `backend/backups/diario/` e, se `BACKUP_DESTINO` estiver no `.env`, copia também para lá;
4. apaga os backups com mais de `BACKUP_DIAS` dias (padrão 14);
5. roda a retenção (turmas encerradas há mais de 6 meses perdem os dados dos alunos).

Preparar, uma vez, no Ubuntu:

```bash
sudo apt install gnupg
python3 -c "import secrets; print(secrets.token_urlsafe(32))" > ~/.pythonquest-backup-senha
chmod 600 ~/.pythonquest-backup-senha
# no backend/.env:
#   BACKUP_SENHA_ARQUIVO=~/.pythonquest-backup-senha
#   BACKUP_DESTINO=/mnt/d/backups-pythonquest     (opcional; os arquivos já saem criptografados)
bash ~/Deafio_finalGC/pythonquest/rodar/backup.sh   # deve terminar com "BACKUP OK: ..."
```

**Guarde a senha também fora deste PC** (num gerenciador de senhas): sem ela, nenhum backup abre.

O fluxo `backup-diario.json` usa o nó **Execute Command**, que só existe no n8n instalado no próprio PC (não no
n8n Cloud). Nas versões novas do n8n ele vem desligado: para ligar, inicie o n8n com `NODES_EXCLUDE="[]"`.
Se o n8n rodar em Docker, o comando roda dentro do contêiner, então prefira o n8n instalado direto no Ubuntu
(`npm install -g n8n`) ou use o cron:

```bash
crontab -e
# todo dia às 3h (só roda com o Ubuntu ligado, o que já é o caso quando o servidor está no ar):
0 3 * * * bash ~/Deafio_finalGC/pythonquest/rodar/backup.sh >> ~/backup-pythonquest.log 2>&1
```

Para restaurar (com o servidor **desligado**, e guardando o `pythonquest.db` de antes):

```bash
gpg --decrypt --pinentry-mode loopback --passphrase-file ~/.pythonquest-backup-senha \
    backups/diario/<arquivo>.db.gz.gpg | gunzip > pythonquest.db
```

## n8n Cloud ou no mesmo PC?

- O resumo semanal, o aviso de prazo e o monitor funcionam nos dois. No **Cloud**, eles chegam no site pelo link
  público (o Funnel) e o servidor precisa estar ligado.
- O backup só funciona com o n8n **no mesmo PC** (ou pelo cron).
- O plano (`pythonquest/PUBLICACAO.md`, etapa 3) é o n8n no mesmo PC, **com o painel sem acesso público**.

## Relatório antigo (`relatorio-da-turma.json`)

Entra no site como professor (credencial **Custom Auth** com `{ "body": { "email": "...", "senha": "..." } }`), lê o
painel de cada turma e manda um e-mail. Continua funcionando, mas o `resumo-semanal.json` faz o mesmo pelo token,
sem guardar a senha de um professor no n8n.
