"""Relógio de mentira para a batalha do treinador: os testes andam o tempo em vez de esperar a contagem."""
from datetime import timedelta

from app.modelos.tempo import agora


class Relogio:
    def __init__(self):
        self.agora = agora()

    def __call__(self):
        return self.agora

    def andar(self, segundos):
        self.agora += timedelta(seconds=segundos)


atual = Relogio()
