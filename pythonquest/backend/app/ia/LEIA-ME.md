# IA: dicas e geração de atividades

Dois usos, ligados **separadamente** no `.env`, cada um com a **sua** IA:

- **Dicas** (`IA_DICAS`, padrão `true`): quando o aluno pede uma dica num exercício de código, o site manda o código do
  editor e o último erro; a IA devolve uma dica para aquele código, que aparece **junto** com a dica fixa.
  Como olha o código do aluno (pode ser menor de idade), use uma **IA local** (`IA_PROVEDOR_DICAS=lmstudio` ou `ollama`).
- **Gerar questões de um PDF** (`IA_GERAR_ATIVIDADES`, padrão `false`): o professor manda um PDF na aba Atividades,
  marca "Gerar questões com IA" e o resultado entra como rascunho. Só o material do professor sai daqui, então pode ser
  uma **IA externa** (`IA_PROVEDOR_ATIVIDADES=gemini`, por exemplo). Detalhes em "Gerar atividades", no fim.

Sem provedor configurado (o padrão), tudo funciona como antes, com as dicas fixas.

## Configuração (`backend/.env`)

| Configuração | O que é |
|---|---|
| `IA_PROVEDOR_DICAS` / `IA_PROVEDOR_ATIVIDADES` | Qual IA em cada uso. Vazio = usa o `IA_PROVEDOR` geral. `nenhuma` = desligado. |
| `IA_MODELO_*`, `IA_URL_*`, `IA_CHAVE_*` | Modelo, endereço e chave de cada uso (vazio = o `IA_MODELO`, `IA_URL`, `IA_CHAVE` gerais). A chave fica só no `.env`. |
| `IA_TEMPO_LIMITE_S_DICAS` | Segundos de espera pela dica (0 = `IA_TEMPO_LIMITE_S`, padrão 8). Passou disso, o aluno fica só com a dica fixa. |
| `IA_TEMPO_LIMITE_S_ATIVIDADES` | Segundos de espera pela geração de um PDF (padrão 120). |
| `IA_DICAS_POR_MINUTO` | Quantas dicas da IA cada aluno pode pedir por minuto (padrão 6). Passou, vem só a dica fixa. |

Depois de mudar o `.env`, desligue e ligue o servidor.

### Provedores prontos

| Nome | Para quê | Endereço padrão |
|---|---|---|
| `lmstudio` | IA local no LM Studio (servidor ligado na aba Developer) | `http://127.0.0.1:1234/v1` |
| `ollama` | IA local no Ollama | `http://127.0.0.1:11434/v1` |
| `gemini` | Google Gemini (pede `IA_CHAVE_*`) | `https://generativelanguage.googleapis.com/v1beta/openai` |
| `openai_compativel` | Qualquer IA no formato `/v1/chat/completions` (Groq, OpenRouter...): preencha `IA_URL_*` | – |
| `falso` | Testes e demonstração: devolve um JSON fixo de atividade e não dá dicas | – |

Todos pedem o `IA_MODELO_*` (o nome do modelo carregado). Os quatro primeiros usam a mesma classe,
`ProvedorCompativelOpenAI`, que só depende do `httpx` (nenhum pacote novo).

**Servidor no WSL e IA no Windows** (o plano do `PUBLICACAO.md`): de dentro do Ubuntu, o Windows não é `127.0.0.1`.
Use o IP do Windows (`ip route show default | awk '{print $3}'` no Ubuntu) em `IA_URL_DICAS`, e no LM Studio ligue
"Serve on Local Network". Modelos de 7–8B (ex.: Qwen 2.5 Coder 7B) cabem nos 8 GB da RX 6600 (com Vulkan).

## Como a dica funciona

```
aluno clica em "Dica" ──► POST /api/exercicios/{id}/dicas  {codigo, erro}
     │  conta UMA dica vista (o desconto de XP é o mesmo de sempre) e devolve a dica fixa
     └─► gerar_dica(exercicio, codigo, erro)   só em exercício de código, com código escrito e dentro do limite por minuto
              ├─ IA desligada, fora do ar, demorou, resposta vazia ou que entrega a solução ──► texto_ia = null
              └─ deu certo ──► texto_ia: aparece embaixo da dica fixa ("Olhando o seu código: ...")
```

`gerar_dica` **nunca levanta erro**: qualquer problema vira `None`. O motivo aparece no terminal do servidor.
A dica fixa é a que fica guardada e volta quando o aluno reabre o exercício; a da IA aparece só na hora.

## Arquivos

| Arquivo | O que tem |
|---|---|
| `__init__.py` | Exporta `gerar_dica`. |
| `dicas.py` | `gerar_dica`: escolhe a IA de dicas, manda o pedido e confere a resposta (barra resposta vazia ou com uma linha inteira da solução, e corta dica longa demais). |
| `pedido.py` | O texto para a IA: `INSTRUCOES` (fixas) e `montar_pedido` (exercício, código do aluno, erro e a solução de referência, marcada para não mostrar). |
| `provedores.py` | `ajustes_da_ia` (os ajustes de cada uso), `ProvedorCompativelOpenAI`, o registro `PROVEDORES` e `obter_provedor(config, uso)`. |
| `atividades.py`, `falso.py` | Geração de atividades (abaixo) e o provedor falso. |

## Como adicionar outra IA

1. Em `provedores.py`, escreva uma classe com `responder(self, instrucoes, pedido) -> str`. Ela recebe os ajustes do
   uso (`ajustes.ia_modelo`, `ia_chave`, `ia_url`, `ia_tempo_limite_s`).
2. Registre: `PROVEDORES["nome"] = lambda ajustes: MinhaClasse(ajustes)`.
3. Se precisar de pacote novo, coloque no `requirements.txt`. Atualize o `.env.exemplo`.
4. Testes: use um provedor falso (como em `testes/test_ia.py`), para os testes nunca chamarem uma IA de verdade.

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
