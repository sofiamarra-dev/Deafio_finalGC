#!/bin/bash
# Prepara o PythonQuest (só o que faltar) e liga o servidor. Versão para Mac (e Linux).
# Jeito fácil: clique duplo em rodar/mac.command. Pelo terminal (na pasta pythonquest): bash rodar/mac.sh
# Pode rodar quantas vezes quiser: o que já está pronto não é refeito.
# Opções: --porta 8080   --sem-navegador   --so-preparar
#         --rede   deixa outros computadores da mesma rede Wi-Fi entrarem (para testar a Arena com amigos)
set -e

PORTA=8000
SEM_NAVEGADOR=0
SO_PREPARAR=0
REDE=0
while [ $# -gt 0 ]; do
  case "$1" in
    --porta) PORTA="$2"; shift 2 ;;
    --sem-navegador) SEM_NAVEGADOR=1; shift ;;
    --so-preparar) SO_PREPARAR=1; shift ;;
    --rede) REDE=1; shift ;;
    *) echo "Opção desconhecida: $1"; exit 1 ;;
  esac
done

VERDE=$'\033[32m'; AMARELO=$'\033[33m'; VERMELHO=$'\033[31m'; CIANO=$'\033[36m'; FIM=$'\033[0m'
passo() { echo; echo "${VERDE}==> $1${FIM}"; }
aviso() { echo "${AMARELO}    $1${FIM}"; }
parar() { echo; echo "${VERMELHO}ERRO: $1${FIM}"; exit 1; }

BACKEND="$(cd "$(dirname "$0")/.." && pwd)/backend"
cd "$BACKEND"

# 1. Python 3.12 ou mais novo (o python3 que vem no Mac costuma ser antigo, por isso procura os outros também)
passo 'Procurando o Python (3.12 ou mais novo)'
PYTHON=""
for candidato in python3.14 python3.13 python3.12 python3 \
                 /opt/homebrew/bin/python3 /usr/local/bin/python3 \
                 /Library/Frameworks/Python.framework/Versions/Current/bin/python3; do
  command -v "$candidato" >/dev/null 2>&1 || continue
  if "$candidato" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 12) else 1)' 2>/dev/null; then
    PYTHON="$candidato"
    echo "    Python $("$PYTHON" -c 'import sys; print("%d.%d" % sys.version_info[:2])') encontrado."
    break
  fi
done
[ -n "$PYTHON" ] || parar 'Não achei o Python 3.12 ou mais novo. Instale em https://www.python.org/downloads/macos/ e rode de novo.'

# 2. Ambiente virtual e dependências
VPY="$BACKEND/.venv/bin/python"
if [ ! -x "$VPY" ]; then
  passo 'Criando o ambiente virtual (.venv), só na primeira vez'
  "$PYTHON" -m venv .venv || parar 'Não consegui criar o ambiente virtual.'
fi
passo 'Instalando as dependências (rápido quando já estão instaladas)'
"$VPY" -m pip install -q --disable-pip-version-check -r requirements.txt \
  || parar 'Falhou a instalação das dependências. Confira a internet e rode de novo.'

# 3. Docker (o corretor seguro); sem ele, o corretor roda no próprio computador
TEM_DOCKER=0
if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then TEM_DOCKER=1; fi

# 4. Arquivo .env (configurações)
if [ ! -f .env ]; then
  passo 'Criando o arquivo .env, só na primeira vez'
  CODIGO="$(LC_ALL=C tr -dc 'A-Z0-9' < /dev/urandom | head -c 8)"
  sed "s/^CODIGO_PROFESSOR=.*/CODIGO_PROFESSOR=$CODIGO/" .env.exemplo > .env
  if [ "$TEM_DOCKER" -eq 0 ]; then
    sed -i '' 's/^CORRETOR=.*/CORRETOR=local/' .env 2>/dev/null || sed -i 's/^CORRETOR=.*/CORRETOR=local/' .env
    aviso 'Docker não está aberto: usei CORRETOR=local (o "Verificar" roda o código neste computador).'
  fi
  echo "${CIANO}    Código de professor criado: $CODIGO  (está no .env, em CODIGO_PROFESSOR)${FIM}"
fi
CORRETOR="$(grep -E '^CORRETOR=' .env | head -1 | cut -d= -f2- | tr -d '[:space:]')"
if [ "$CORRETOR" = "docker" ]; then
  if [ "$TEM_DOCKER" -eq 0 ]; then
    aviso 'O .env usa CORRETOR=docker, mas o Docker Desktop não está aberto: o botão "Verificar" vai falhar.'
    aviso 'Abra o Docker Desktop, ou troque para CORRETOR=local no .env.'
  elif ! docker image inspect python:3.12-alpine >/dev/null 2>&1; then
    passo 'Baixando a imagem do corretor (só na primeira vez)'
    docker pull python:3.12-alpine
  fi
fi

# 5. Banco de dados e exercícios
passo 'Atualizando o banco de dados'
"$VPY" -m alembic upgrade head || parar 'Falhou a atualização do banco (alembic).'
passo 'Carregando os módulos e exercícios'
"$VPY" -m app.conteudo.importar || parar 'Falhou a importação dos exercícios.'
passo 'Preparando as contas de teste (aluno@teste.com e professor@teste.com, senha teste1234)'
"$VPY" -m app.contas_teste || aviso 'Não criei as contas de teste (só existem com AMBIENTE=desenvolvimento).'

if [ "$SO_PREPARAR" -eq 1 ]; then passo 'Tudo pronto.'; exit 0; fi

# 6. Ligar o servidor
if lsof -iTCP:"$PORTA" -sTCP:LISTEN >/dev/null 2>&1; then
  parar "A porta $PORTA já está em uso (talvez o servidor já esteja ligado em outra janela). Feche a outra ou use: bash rodar/mac.sh --porta 8080"
fi
ENDERECO="http://127.0.0.1:$PORTA"
HOST=127.0.0.1
if [ "$REDE" -eq 1 ]; then
  HOST=0.0.0.0
  IP="$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || hostname -I 2>/dev/null | awk '{print $1}')"
  passo 'Modo rede: outros computadores da mesma rede Wi-Fi podem entrar'
  if [ -n "$IP" ]; then
    echo "${CIANO}    Seus amigos abrem no navegador:  http://$IP:$PORTA${FIM}"
  else
    aviso 'Não achei o IP deste computador na rede. Veja em Ajustes do Sistema → Wi-Fi → Detalhes.'
  fi
  aviso 'Se o Mac perguntar se o Python pode aceitar conexões, clique em "Permitir".'
  if [ "$CORRETOR" = "local" ]; then
    aviso 'Atenção: com CORRETOR=local, o código que os amigos enviam roda NESTE computador. Só use com gente de confiança.'
  fi
fi
passo "Ligando o servidor em $ENDERECO  (para desligar: Ctrl+C)"
if [ "$SEM_NAVEGADOR" -eq 0 ] && command -v open >/dev/null 2>&1; then
  (sleep 4; open "$ENDERECO") &
fi
exec "$VPY" -m uvicorn app.main:app --reload --host "$HOST" --port "$PORTA"
