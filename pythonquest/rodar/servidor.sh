#!/bin/bash
# Liga o PythonQuest de verdade (para os alunos, pela internet). Roda no Ubuntu (WSL2), não no Windows.
# Uso (na pasta pythonquest):  bash rodar/servidor.sh            prepara o que faltar e liga
#                              bash rodar/servidor.sh --so-preparar
# Diferente do mac.sh (que é para desenvolver): exige AMBIENTE=producao e CORRETOR=docker, não cria contas de teste,
# não usa --reload, e guarda uma cópia do banco antes de atualizar. Detalhes em PUBLICACAO.md.
set -e

SO_PREPARAR=0
[ "$1" = "--so-preparar" ] && SO_PREPARAR=1
PORTA=8100  # não é a 8000 de propósito: assim o Funnel nunca entrega o servidor de desenvolvimento do Windows

VERDE=$'\033[32m'; AMARELO=$'\033[33m'; VERMELHO=$'\033[31m'; CIANO=$'\033[36m'; FIM=$'\033[0m'
passo() { echo; echo "${VERDE}==> $1${FIM}"; }
parar() { echo; echo "${VERMELHO}ERRO: $1${FIM}"; exit 1; }
valor() { grep -E "^$1=" .env | head -1 | cut -d= -f2- | tr -d '[:space:]'; }

BACKEND="$(cd "$(dirname "$0")/.." && pwd)/backend"
cd "$BACKEND"

case "$BACKEND" in /mnt/*) parar 'O projeto está numa pasta do Windows (/mnt/...). Use a cópia de dentro do Ubuntu (~/Deafio_finalGC).';; esac

# 1. Configurações: este script só liga em modo de produção
[ -f .env ] || parar 'Falta o arquivo .env (veja a etapa 2 do PUBLICACAO.md).'
[ "$(valor AMBIENTE)" = "producao" ] || parar 'O .env precisa de AMBIENTE=producao. Para desenvolver, use rodar/mac.sh.'
[ "$(valor CORRETOR)" = "docker" ] || parar 'O .env precisa de CORRETOR=docker: sem ele, o código dos alunos roda solto neste PC.'
[ -n "$(valor CODIGO_PROFESSOR)" ] || echo "${AMARELO}    CODIGO_PROFESSOR vazio: professores só entram pelo comando app.criar_professor.${FIM}"

# 2. Docker e a imagem do corretor
passo 'Conferindo o Docker'
docker info >/dev/null 2>&1 || parar 'O Docker não está respondendo. Rode: sudo systemctl start docker'
IMAGEM="$(valor SANDBOX_IMAGEM)"; IMAGEM="${IMAGEM:-python:3.12-alpine}"
docker image inspect "$IMAGEM" >/dev/null 2>&1 || docker pull "$IMAGEM"

# 3. Ambiente virtual e dependências
VPY="$BACKEND/.venv/bin/python"
[ -x "$VPY" ] || python3 -m venv .venv || parar 'Não consegui criar o .venv (sudo apt install python3-venv).'
passo 'Instalando as dependências (rápido quando já estão instaladas)'
"$VPY" -m pip install -q --disable-pip-version-check -r requirements.txt || parar 'Falhou a instalação das dependências.'

# 4. Cópia do banco antes de mexer (as 10 últimas ficam em backend/backups/)
if [ -f pythonquest.db ]; then
  passo 'Guardando uma cópia do banco'
  mkdir -p backups && chmod 700 backups
  COPIA="backups/antes-de-ligar-$(date +%Y%m%d-%H%M%S).db"
  "$VPY" -c 'import sqlite3, sys; o = sqlite3.connect(sys.argv[1]); d = sqlite3.connect(sys.argv[2]); o.backup(d); d.close(); o.close()' \
    pythonquest.db "$COPIA"
  chmod 600 "$COPIA"
  ls -1t backups/antes-de-ligar-*.db | tail -n +11 | xargs -r rm --
  echo "    $COPIA"
fi

# 5. Banco e exercícios
passo 'Atualizando o banco de dados'
"$VPY" -m alembic upgrade head || parar 'Falhou a atualização do banco (alembic).'
passo 'Carregando os módulos e exercícios'
"$VPY" -m app.conteudo.importar || parar 'Falhou a importação dos exercícios.'

if [ "$SO_PREPARAR" -eq 1 ]; then passo 'Tudo pronto.'; exit 0; fi

# 6. Ligar (só para este PC: quem entrega para a internet é o Tailscale Funnel)
if ss -ltn "sport = :$PORTA" 2>/dev/null | grep -q LISTEN; then
  parar "A porta $PORTA já está em uso: o servidor já está ligado em outra janela?"
fi
passo "Ligando o servidor em http://127.0.0.1:$PORTA  (para desligar: Ctrl+C)"
echo "${CIANO}    Para os alunos: $(valor URL_SITE)  (o Funnel precisa estar ligado no Windows)${FIM}"
exec "$VPY" -m uvicorn app.main:app --host 127.0.0.1 --port "$PORTA" --no-server-header
