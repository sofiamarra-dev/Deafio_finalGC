# IA: dicas e geração de atividades

Dois usos, ligados **separadamente** no `.env`:

- **Dicas** (`IA_DICAS`, padrão `true`): explicado abaixo. O site ainda não chama.
- **Gerar questões de um PDF** (`IA_GERAR_ATIVIDADES`, padrão `false`): o professor manda um PDF na aba Atividades,
  marca "Gerar questões com IA" e o resultado entra como rascunho na biblioteca. Detalhes na seção
  "Gerar atividades" no fim deste arquivo.

Os dois só funcionam com um `IA_PROVEDOR` de verdade. **Nenhum está ligado no projeto.**

## Dicas por IA

Pasta preparada para o PythonQuest dar dicas geradas por uma IA, olhando o código que o aluno escreveu.
**Ainda nenhuma IA está ligada**: com `IA_PROVEDOR=nenhuma` no `.env` (o padrão), tudo funciona como antes,
com as dicas fixas de cada exercício.

## Como funciona

```
aluno pede dica ──► gerar_dica(exercicio, codigo_do_aluno, erro)
                         │
                         ├─ IA desligada, sem chave, fora do ar, demorou,
                         │  resposta vazia ou entregou a solução  ──► None ──► site mostra a dica fixa
                         │
                         └─ deu certo ──► texto curto da dica
```

`gerar_dica` **nunca levanta erro**: qualquer problema vira `None`, e quem chamou usa a dica fixa.
O motivo da falha aparece no terminal do servidor.

## Arquivos

| Arquivo | O que tem |
|---|---|
| `__init__.py` | Exporta `gerar_dica`, a única coisa que o resto do projeto usa. |
| `dicas.py` | `gerar_dica`: escolhe a IA, manda o pedido e confere a resposta (barra resposta vazia ou com uma linha inteira da solução, e corta dica longa demais). |
| `pedido.py` | O texto para a IA: `INSTRUCOES` (fixas: como uma boa dica deve ser) e `montar_pedido` (exercício, código do aluno, erro e a solução de referência, marcada para não mostrar). |
| `provedores.py` | As IAs. Cada uma é uma classe com `responder(instrucoes, pedido) -> str`, registrada em `PROVEDORES`. Hoje a lista está vazia. |

## Configuração (`backend/.env`)

| Configuração | O que é |
|---|---|
| `IA_PROVEDOR` | Qual IA usar. `nenhuma` = desligado. |
| `IA_MODELO` | Qual modelo daquela IA (vazio = o padrão dela). |
| `IA_CHAVE` | Chave de acesso, para IA que cobra pelo uso. Fica só no `.env`, que não vai para o GitHub. |
| `IA_URL` | Endereço, para IA que roda num servidor próprio (ex.: Ollama em `http://127.0.0.1:11434`). |
| `IA_TEMPO_LIMITE_S` | Quantos segundos esperar a resposta antes de usar a dica fixa (padrão 8). |

Depois de mudar o `.env`, desligue e ligue o servidor.

## Como adicionar uma IA

1. Em `provedores.py`, escreva uma classe com `responder(self, instrucoes, pedido) -> str`.
   `instrucoes` vai como instrução do sistema e `pedido` como mensagem do usuário; use `config.ia_modelo`,
   `config.ia_chave`, `config.ia_url` e `config.ia_tempo_limite_s`.
2. Registre: `PROVEDORES["nome"] = lambda config: MinhaClasse(config)`.
3. Se precisar de pacote novo, coloque no `requirements.txt`.
4. No `.env`: `IA_PROVEDOR=nome` (e a chave ou o endereço, se a IA pedir). Atualize também o `.env.exemplo`.

Opções que estão em discussão:

- **Ollama**: roda no próprio computador, sem chave e sem custo (precisa do programa Ollama aberto e de um
  modelo baixado). Bom para testar; as dicas dependem do modelo escolhido.
- **Claude** (Anthropic): roda na nuvem, precisa de chave (`IA_CHAVE`) e cobra por uso. Usa o pacote oficial
  `anthropic`; o modelo padrão recomendado hoje é `claude-opus-5-5`.

## O que falta para o aluno ver as dicas da IA

A pasta está pronta, mas o site ainda não chama `gerar_dica`. Quando a IA for escolhida:

1. **Servidor** (`app/rotas/exercicios.py`, rota de dicas): receber o código que está no editor e o último erro,
   chamar `gerar_dica(...)` e, se vier `None`, seguir com a dica fixa como hoje. Continuar contando a dica vista
   (ela já tira um pouco de XP) e manter um limite de pedidos por minuto, porque cada pedido à IA pode custar.
2. **Site** (`frontend/js/paginas/exercicio.js`): mandar o código do editor junto com o pedido de dica.
3. **Testes**: usar um provedor falso (como em `testes/test_ia.py`), para os testes nunca chamarem uma IA de verdade.

## Gerar atividades (PDF → rascunho)

```
professor manda PDF + "Gerar com IA" ──► servicos/biblioteca.importar_com_ia
    │  recusa (a tela explica): IA desligada, não é PDF, mais de 5 páginas, PDF sem texto, 6ª geração do dia
    ▼
ia/atividades.gerar(provedor, texto, titulo)  ── manda INSTRUCOES (com o formato JSON) + o texto do PDF
    │
    ├─ a IA não respondeu ou não mandou JSON ──► o PDF entra pelo leitor sem IA (origem "pdf")
    └─ veio JSON ──► mesmo validador da importação ──► rascunho (origem "ia"), com os problemas, se houver
```

- `atividades.py`: `INSTRUCOES`, `montar_pedido` (corta o texto em 30.000 letras) e `gerar` (nunca levanta erro).
- `falso.py`: o **provedor falso** (`IA_PROVEDOR=falso`), que devolve um JSON fixo. Serve para os testes e para ver
  a tela sem chamar uma IA de verdade. Ele não dá dicas: com ele, as dicas continuam as fixas.
- Limites (constantes em `servicos/biblioteca.py`): `MAXIMO_PAGINAS_IA = 5`, `MAXIMO_GERACOES_POR_DIA = 5` por professor
  (dia de Brasília). Cada geração fica anotada na tabela `geracoes_ia`: apagar a atividade não devolve a cota.
- Quando a resposta tem problemas, a tela mostra os erros e o que a IA mandou, com um link para o editor.
