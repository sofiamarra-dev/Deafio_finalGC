#!/bin/bash
# Backup diário do PythonQuest (servidor de produção, no Ubuntu/WSL2). Chamado pelo n8n (automacoes/n8n/backup-diario.json)
# ou pelo cron. Faz, nesta ordem:
#   1. uma cópia segura do banco (a função de backup do SQLite, que funciona com o servidor ligado e o modo WAL);
#   2. compacta e CRIPTOGRAFA a cópia com gpg (senha em BACKUP_SENHA_ARQUIVO; sem ela, o backup é recusado);
#   3. guarda em backend/backups/diario/ e, se BACKUP_DESTINO estiver no .env, copia também para lá (ex.: um HD externo);
#   4. apaga os backups diários com mais de BACKUP_DIAS dias (padrão 14);
#   5. roda a retenção (turmas encerradas há mais de 6 meses perdem os dados dos alunos).
# A última linha da saída é um resumo; se algo falhar, sai com código diferente de 0 (o n8n avisa o administrador).
set -euo pipefail

BACKEND="$(cd "$(dirname "$0")/.." && pwd)/backend"
cd "$BACKEND"
valor() { { grep -E "^$1=" .env 2>/dev/null || true; } | head -1 | cut -d= -f2- | tr -d '[:space:]'; }
falhar() { echo "BACKUP FALHOU: $1"; exit 1; }

[ -f .env ] || falhar "falta o backend/.env"
[ -f pythonquest.db ] || falhar "não achei o pythonquest.db em $BACKEND"
VPY="$BACKEND/.venv/bin/python"
[ -x "$VPY" ] || falhar "falta o .venv (rode rodar/servidor.sh --so-preparar)"
command -v gpg >/dev/null || falhar "falta o gpg (sudo apt install gnupg)"

SENHA_ARQUIVO="$(valor BACKUP_SENHA_ARQUIVO)"
SENHA_ARQUIVO="${SENHA_ARQUIVO/#\~/$HOME}"
[ -n "$SENHA_ARQUIVO" ] && [ -s "$SENHA_ARQUIVO" ] || \
  falhar "defina BACKUP_SENHA_ARQUIVO no .env apontando para um arquivo com a senha (veja automacoes/n8n/LEIA-ME.md)"
DIAS="$(valor BACKUP_DIAS)"; DIAS="${DIAS:-14}"
DESTINO="$(valor BACKUP_DESTINO)"

PASTA="backups/diario"
mkdir -p "$PASTA" && chmod 700 backups "$PASTA"
NOME="pythonquest-$(date +%Y%m%d-%H%M%S).db"
TEMP="$(mktemp -d)"
trap 'rm -rf "$TEMP"' EXIT

# 1. cópia segura, conferida
"$VPY" - pythonquest.db "$TEMP/$NOME" <<'PY'
import sqlite3, sys
origem, destino = sqlite3.connect(sys.argv[1]), sqlite3.connect(sys.argv[2])
origem.backup(destino)
ok = destino.execute("PRAGMA integrity_check").fetchone()[0]
destino.close(); origem.close()
if ok != "ok":
    sys.exit(f"a cópia não passou no integrity_check: {ok}")
PY

# 2. compacta e criptografa (AES256); o arquivo sem criptografia nunca sai da pasta temporária
gzip -9 "$TEMP/$NOME"
gpg --batch --yes --quiet --pinentry-mode loopback --passphrase-file "$SENHA_ARQUIVO" \
    --symmetric --cipher-algo AES256 -o "$PASTA/$NOME.gz.gpg" "$TEMP/$NOME.gz"
chmod 600 "$PASTA/$NOME.gz.gpg"

# 3. cópia extra
if [ -n "$DESTINO" ]; then
  mkdir -p "$DESTINO" && cp "$PASTA/$NOME.gz.gpg" "$DESTINO/" || falhar "não consegui copiar para BACKUP_DESTINO=$DESTINO"
fi

# 4. limpa os antigos
find "$PASTA" -name 'pythonquest-*.db.gz.gpg' -mtime +"$DIAS" -delete
[ -n "$DESTINO" ] && find "$DESTINO" -name 'pythonquest-*.db.gz.gpg' -mtime +"$DIAS" -delete

# 5. retenção
"$VPY" -m app.servicos.retencao >/dev/null || falhar "o backup foi feito, mas a retenção falhou"

TAMANHO="$(du -h "$PASTA/$NOME.gz.gpg" | cut -f1)"
QUANTOS="$(find "$PASTA" -name 'pythonquest-*.db.gz.gpg' | wc -l)"
echo "BACKUP OK: $PASTA/$NOME.gz.gpg ($TAMANHO, $QUANTOS guardados${DESTINO:+, cópia em $DESTINO})"

# Para restaurar:
#   gpg --decrypt --pinentry-mode loopback --passphrase-file <arquivo da senha> backups/diario/<arquivo>.gz.gpg | gunzip > pythonquest.db
#   (com o servidor DESLIGADO, e guarde o pythonquest.db de antes)
