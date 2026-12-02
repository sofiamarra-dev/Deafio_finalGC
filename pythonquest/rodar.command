#!/bin/bash
# Mac: clique duplo para preparar (na primeira vez) e ligar o PythonQuest.
cd "$(dirname "$0")"
bash ./rodar.sh "$@"
echo
read -n 1 -s -r -p "Aperte qualquer tecla para fechar..."
