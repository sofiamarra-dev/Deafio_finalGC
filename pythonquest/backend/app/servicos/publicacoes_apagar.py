"""Quem guarda coisas presas a uma publicação se registra aqui, para "Excluir de vez" apagar tudo e mostrar a prévia.
Cada fase que cria uma tabela nova ligada à publicação (extrato do XP da turma, conquistas automáticas) acrescenta:
- em ANTES: uma função (sessao, publicacao) que apaga o que é dela;
- em PREVIA: uma função (sessao, publicacao) -> dict com os números que vão sumir. Frases prontas para a tela
  ("12 alunos perdem 340 XP da turma") vão na chave "avisos" (lista), que a área de perigo mostra uma por linha."""
ANTES: list = []
PREVIA: list = []
