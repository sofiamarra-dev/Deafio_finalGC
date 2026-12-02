# Prepara o PythonQuest (só o que faltar) e liga o servidor.
# Jeito fácil: clique duplo em rodar\windows.bat. Pelo terminal (na pasta pythonquest): powershell -ExecutionPolicy Bypass -File rodar\windows.ps1
# Pode rodar quantas vezes quiser: o que já está pronto não é refeito.
param(
  [int]$Porta = 8000,
  [switch]$SemNavegador,   # não abre o navegador sozinho
  [switch]$SoPreparar      # prepara tudo, mas não liga o servidor
)
$ErrorActionPreference = 'Stop'
$backend = Join-Path (Split-Path $PSScriptRoot -Parent) 'backend'
Set-Location $backend

function Passo($texto) { Write-Host "`n==> $texto" -ForegroundColor Green }
function Aviso($texto) { Write-Host "    $texto" -ForegroundColor Yellow }
function Parar($texto) { Write-Host "`nERRO: $texto" -ForegroundColor Red; exit 1 }
# Roda um programa externo só para saber se deu certo (sem mostrar nada e sem o PowerShell tratar avisos como erro)
function Deu-Certo([scriptblock]$bloco) { $ErrorActionPreference = 'Continue'; & $bloco *> $null; return ($LASTEXITCODE -eq 0) }
function Gravar-Texto($caminho, $texto) { [IO.File]::WriteAllText($caminho, $texto, (New-Object Text.UTF8Encoding($false))) }

# 1. Python 3.12 ou mais novo
Passo 'Procurando o Python (3.12 ou mais novo)'
$python = $null
foreach ($candidato in @(@('py', '-3'), @('python'))) {
  if (-not (Get-Command $candidato[0] -ErrorAction SilentlyContinue)) { continue }
  $extras = @($candidato | Select-Object -Skip 1)
  $ErrorActionPreference = 'Continue'
  $versao = & $candidato[0] @extras -c "import sys; print('%d.%d' % sys.version_info[:2])" 2>$null
  $ErrorActionPreference = 'Stop'
  if ($LASTEXITCODE -eq 0 -and $versao -match '^(\d+)\.(\d+)$' -and ([int]$Matches[1] -gt 3 -or ([int]$Matches[1] -eq 3 -and [int]$Matches[2] -ge 12))) {
    $python = $candidato; Write-Host "    Python $versao encontrado."; break
  }
}
if (-not $python) { Parar 'Não achei o Python 3.12 ou mais novo. Instale em https://www.python.org/downloads/ (marque "Add python.exe to PATH") e rode de novo.' }

# 2. Ambiente virtual e dependências
$vpy = Join-Path $backend '.venv\Scripts\python.exe'
if (-not (Test-Path $vpy)) {
  Passo 'Criando o ambiente virtual (.venv), só na primeira vez'
  $extras = @($python | Select-Object -Skip 1)
  & $python[0] @extras -m venv .venv
  if ($LASTEXITCODE -ne 0) { Parar 'Não consegui criar o ambiente virtual.' }
}
Passo 'Instalando as dependências (rápido quando já estão instaladas)'
& $vpy -m pip install -q --disable-pip-version-check -r requirements.txt
if ($LASTEXITCODE -ne 0) { Parar 'Falhou a instalação das dependências. Confira a internet e rode de novo.' }

# 3. Docker (o corretor seguro); sem ele, o corretor roda no próprio computador
$temDocker = $false
if (Get-Command docker -ErrorAction SilentlyContinue) {
  $temDocker = Deu-Certo { docker info }
}

# 4. Arquivo .env (configurações)
$env_ = Join-Path $backend '.env'
if (-not (Test-Path $env_)) {
  Passo 'Criando o arquivo .env, só na primeira vez'
  $texto = [IO.File]::ReadAllText((Join-Path $backend '.env.exemplo'))
  $codigo = -join ((48..57) + (65..90) | Get-Random -Count 8 | ForEach-Object { [char]$_ })
  $texto = $texto -replace '(?m)^CODIGO_PROFESSOR=.*$', "CODIGO_PROFESSOR=$codigo"
  if (-not $temDocker) {
    $texto = $texto -replace '(?m)^CORRETOR=.*$', 'CORRETOR=local'
    Aviso 'Docker não está aberto: usei CORRETOR=local (o "Verificar" roda o código neste computador).'
  }
  Gravar-Texto $env_ $texto
  Write-Host "    Código de professor criado: $codigo  (está no .env, em CODIGO_PROFESSOR)" -ForegroundColor Cyan
}
$corretor = (Select-String -Path $env_ -Pattern '^CORRETOR=(.*)$' | Select-Object -First 1).Matches.Groups[1].Value.Trim()
if ($corretor -eq 'docker') {
  if (-not $temDocker) {
    Aviso 'O .env usa CORRETOR=docker, mas o Docker Desktop não está aberto: o botão "Verificar" vai falhar.'
    Aviso 'Abra o Docker Desktop, ou troque para CORRETOR=local no .env.'
  } else {
    if (-not (Deu-Certo { docker image inspect python:3.12-alpine })) { Passo 'Baixando a imagem do corretor (só na primeira vez)'; docker pull python:3.12-alpine }
  }
}

# 5. Banco de dados e exercícios
Passo 'Atualizando o banco de dados'
& $vpy -m alembic upgrade head
if ($LASTEXITCODE -ne 0) { Parar 'Falhou a atualização do banco (alembic).' }
Passo 'Carregando os módulos e exercícios'
& $vpy -m app.conteudo.importar
if ($LASTEXITCODE -ne 0) { Parar 'Falhou a importação dos exercícios.' }

if ($SoPreparar) { Passo 'Tudo pronto.'; exit 0 }

# 6. Ligar o servidor
$endereco = "http://127.0.0.1:$Porta"
Passo "Ligando o servidor em $endereco  (para desligar: Ctrl+C)"
if (-not $SemNavegador) {
  Start-Process powershell -WindowStyle Hidden -ArgumentList '-NoProfile', '-Command', "Start-Sleep 4; Start-Process '$endereco'"
}
& $vpy -m uvicorn app.main:app --reload --port $Porta
