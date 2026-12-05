# Integração com o n8n e dados para a análise das métricas

Guia para quem vai montar as automações no n8n e para quem vai fazer a análise exploratória (EDA) das métricas da
turma. Nenhum dos dois precisa mexer no código do PythonQuest: o n8n conversa com o site por rotas HTTP, e a análise
recebe arquivos CSV.

## 1. Preparar o PythonQuest no seu computador

1. Clone o repositório e rode `pythonquest/rodar/windows.bat` (Windows) ou `bash pythonquest/rodar/mac.sh` (Mac).
   O script prepara tudo e liga o site em http://127.0.0.1:8000. Desligue com Ctrl+C.
2. Crie a turma de exemplo, com 20 alunos simulados e 4 semanas de estudo. Na pasta `pythonquest/backend`:

   ```
   .venv\Scripts\python -m app.turma_simulada          (Windows)
   .venv/bin/python -m app.turma_simulada              (Mac/Linux)
   ```

   Os dados são **inventados**. Servem para montar as automações e a análise antes de existirem alunos de verdade.
   Para recriar a turma com outra semente: `--refazer --semente 7`. Para ver as outras opções: `--help`.
3. Para ver a turma no site, entre como `professor@teste.com` (senha `teste1234`) e escolha "Turma simulada".

## 2. Para o n8n: as rotas de integração

### Ligar

No arquivo `pythonquest/backend/.env`, preencha `INTEGRACAO_TOKEN` com um texto longo e secreto. Para gerar um:

```
python -c "import secrets; print(secrets.token_urlsafe(32))"
```

Religue o site depois de mudar o `.env`. Sem token, as rotas respondem `503` (desligadas).

### Chamar

Em todo pedido, mande o cabeçalho `Authorization: Bearer <o token>`. No n8n, use o nó **HTTP Request** com
"Authentication: Generic Credential Type → Header Auth" (nome `Authorization`, valor `Bearer <o token>`).

| Rota | Para quê |
|---|---|
| `GET /api/saude` | Monitor do servidor (não pede token). Responde `{"servidor": "ok", "banco": "ok", ...}`. Se não responder, o site caiu. |
| `GET /api/integracao/turmas` | As turmas ativas, quantos alunos têm e o professor (nome e e-mail). É o ponto de partida dos e-mails. |
| `GET /api/integracao/turmas/{id}/resumo?dias=7` | O resumo semanal de uma turma (detalhes abaixo). `dias` vai de 1 a 60; o padrão é 7. |
| `GET /api/integracao/prazos?horas=48` | Atividades no ar que fecham nas próximas `horas` (padrão: 48), com quem ainda não respondeu nada. |

Respostas de erro: `401` = token errado ou faltando; `503` = integração desligada; `404` = turma não existe.

### Exemplo: `GET /api/integracao/turmas`

```json
[{"id": 2, "nome": "Turma simulada", "alunos": 20,
  "professor": {"nome": "Professor Teste", "email": "professor@teste.com"}}]
```

### Exemplo: `GET /api/integracao/turmas/2/resumo` (cortado)

```json
{
  "turma": {"id": 2, "nome": "Turma simulada"},
  "professor": {"nome": "Professor Teste", "email": "professor@teste.com"},
  "periodo": {"dias": 7, "de": "2026-11-28T19:38:30Z", "ate": "2026-12-05T19:38:30Z"},
  "alunos": 20, "ativos_no_periodo": 12, "envios_no_periodo": 147, "taxa_acerto_no_periodo": 55,
  "parados": [
    {"nome": "Ana Souza", "dias_sem_estudar": 21, "situacao": "sem estudar há 21 dias"}
  ],
  "erros_comuns_no_periodo": [
    {"tipo": "SyntaxError", "nome": "Erro de sintaxe (dois-pontos, parênteses, aspas)", "vezes": 20}
  ],
  "exercicios_dificeis": [
    {"id": "...", "titulo": "...", "tentaram": 18, "concluiram": 15, "travados": 3, "erros": 25, "media_tentativas": 2.1}
  ],
  "salas": [
    {"ordem": 1, "titulo": "Fundamentos de Python", "concluiram": 17, "alunos": 20,
     "concluiram_no_periodo": ["Carla Dias", "Felipe Alves"]}
  ]
}
```

- **`parados`:** quem não enviou nada no período. `dias_sem_estudar: null` quer dizer que o aluno ainda não começou.
- **Datas:** em UTC, com `Z` no fim. Para mostrar no e-mail, converta para o horário de Brasília (UTC-3).

### Exemplo: `GET /api/integracao/prazos`

```json
[{"publicacao_id": 5, "titulo": "Lista 1", "fecha_em": "2026-12-06T23:59:00Z", "horas_restantes": 20.5,
  "turma": {"id": 2, "nome": "Turma simulada"},
  "professor": {"nome": "Professor Teste", "email": "professor@teste.com"},
  "alunos": 20, "responderam": 14, "faltam": ["Ana Souza", "Bruno Lima"]}]
```

A turma simulada não tem atividades com prazo, então essa rota responde `[]`. Para testar, entre como professor no
site, publique uma atividade para a "Turma simulada" com prazo para daqui a 1 dia, e chame a rota de novo.

### As automações planejadas

Estão descritas na etapa 3 do [PUBLICACAO.md](PUBLICACAO.md):

1. **Resumo semanal:** toda segunda, `turmas` → para cada turma, `resumo` → e-mail para `professor.email`.
2. **Aviso de prazo:** a cada poucas horas, `prazos` → e-mail para o professor de cada atividade da lista.
3. **Monitor:** a cada 5 minutos, `GET /api/saude`. Se falhar duas vezes seguidas, avisa o administrador.
4. **Backup diário:** isso não passa por rota HTTP. O n8n roda no mesmo computador do site, então usa o nó
   **Execute Command**: copia o arquivo do banco (`pythonquest.db`) e, na mesma rotina, roda
   `python -m app.servicos.retencao`.

### Regras

- **Só para professores e administrador:** o que sai dessas rotas nunca vai para aluno.
- **Sem dado sensível:** as rotas não entregam o código que o aluno enviou nem o e-mail de aluno. Não tente
  conseguir isso por outro caminho. Pode haver menores de idade (LGPD).
- **Token fora do Git:** o token fica só no `.env` e nas credenciais do n8n. Nunca em print, commit ou mensagem.
- **Painel do n8n fechado:** ele não fica aberto para a internet.

## 3. Para a análise das métricas: os arquivos CSV

Peça a quem cuida do servidor (ou gere você mesmo, depois do passo 1):

```
.venv\Scripts\python -m app.exportar_metricas --turma 2 --saida C:\caminho\da\pasta
```

Sem `--turma`, saem todas as turmas. Sem `--saida`, os arquivos vão para `pythonquest/backend/exportacao-metricas/`,
que fica fora do Git.

| Arquivo | Uma linha por |
|---|---|
| `envios.csv` | resposta enviada: acerto ou erro, tipo de erro, tentativa, tempo, dicas, XP. **É a tabela principal.** |
| `alunos.csv` | aluno: XP, nível, exercícios e salas concluídos, último acesso |
| `exercicios.csv` | exercício: sala, tipo, dificuldade, assuntos |
| `progresso.csv` | aluno × exercício: tentativas e em qual delas acertou |
| `salas.csv`, `dicas.csv`, `aberturas.csv`, `batalhas.csv` | sala concluída, dica aberta, exercício aberto, batalha contra o treinador |

O significado de cada coluna está no `DICIONARIO.md`, que sai junto com os arquivos.

- **Alunos anônimos:** cada aluno é um código (`A01`, `A02`...), sorteado de novo a cada exportação. Não há nome,
  e-mail nem o código enviado.
- **Horários:** no horário de Brasília.
- **Ideias de perguntas para a análise:** em que exercícios e salas a turma mais trava; quais erros aparecem mais em
  cada sala; se quem pede dica acerta mais na tentativa seguinte; em que horário e dia da semana a turma estuda;
  quanto tempo leva até alguém parar de estudar; se acertar de primeira no começo prevê terminar a sala.
- **Dados de agora são inventados:** com a turma simulada, a análise serve para preparar os gráficos e o código, não
  para tirar conclusões. Quando houver alunos de verdade, é só gerar os arquivos de novo: o formato é o mesmo.
