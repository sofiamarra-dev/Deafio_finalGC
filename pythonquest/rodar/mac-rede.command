#!/bin/bash
# Mac: clique duplo para ligar o PythonQuest aberto para a rede Wi-Fi (amigos entram pelo navegador, ex.: para testar a Arena).
cd "$(dirname "$0")"
bash ./mac.sh --rede "$@"
echo
read -n 1 -s -r -p "Aperte qualquer tecla para fechar..."
