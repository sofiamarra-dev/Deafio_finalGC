"""Registro dos tipos de item das atividades (biblioteca do professor, publicações e, no futuro, a IA).

Cada tipo diz, num lugar só:
- `limpar(item)`: arruma o que veio (do editor, do JSON ou da IA) sem recusar nada: tira espaços, corta tamanhos e
  descarta campos que não são do tipo. Serve para salvar rascunho incompleto.
- `problemas(item)`: o que falta para o item valer (lista vazia = pronto). Mensagens para o professor ler.
- `para_aluno(item)`: o que o aluno pode ver, sem gabarito e sem os casos escondidos.
- `corrigir(item, resposta)`: corrige uma resposta com o `corrigir` da trilha (correcao/corretor.py). Nada de motor paralelo.
- `CAMPOS_DA_CORRECAO`: os campos que, se mudarem, mudam a correção (usado nas versões da publicação).

Os nomes dos campos seguem o YAML da trilha (backend/conteudo/LEIA-ME.md). Tipo novo = uma classe nova no REGISTRO."""
import random
import secrets
from types import SimpleNamespace

from app.correcao.corretor import LACUNA, Resultado, corrigir
from app.modelos.conteudo import MODOS_TESTE

XP_MAXIMO_QUESTAO = 1000
MAXIMO_DICAS = 5
MAXIMO_ALTERNATIVAS = 6
MAXIMO_CASOS = 20
NOME_DO_TIPO = {"material": "Material", "multipla_escolha": "Múltipla escolha", "completar": "Completar código",
                "montar": "Montar o programa", "achar_erro": "Encontrar o erro", "programa": "Escrever programa"}


def texto(valor, maximo: int, *, codigo: bool = False) -> str:
    """Qualquer coisa vira texto (lista e objeto viram vazio). Código guarda o recuo; o resto perde as bordas."""
    if valor is None or isinstance(valor, (dict, list, bool)):
        return ""
    t = str(valor).replace("\r\n", "\n")
    t = t.rstrip() if codigo else t.strip()
    return t[:maximo]


def lista_de_textos(valor, maximo_itens: int, maximo: int, *, codigo: bool = False) -> list[str]:
    if not isinstance(valor, list):
        return []
    return [t for t in (texto(v, maximo, codigo=codigo) for v in valor[:maximo_itens]) if t]


def inteiro_ou_nada(valor) -> int | None:
    if valor is None or valor == "" or isinstance(valor, bool):
        return None
    try:
        return int(valor)
    except (TypeError, ValueError):
        return None


def novo_id() -> str:
    return "i" + secrets.token_hex(4)


class TipoBase:
    nome = ""
    eh_questao = True
    CAMPOS_DA_CORRECAO: tuple[str, ...] = ()

    def limpar(self, item: dict) -> dict:
        limpo = {"id": texto(item.get("id"), 20) or novo_id(), "tipo": self.nome,
                 "titulo": texto(item.get("titulo"), 100), "enunciado": texto(item.get("enunciado"), 20_000),
                 "dicas": lista_de_textos(item.get("dicas"), MAXIMO_DICAS, 2000),
                 "explicacao": texto(item.get("explicacao"), 5000), "xp": inteiro_ou_nada(item.get("xp"))}
        limpo.update(self.limpar_campos(item))
        return limpo

    def limpar_campos(self, item: dict) -> dict:
        return {}

    def problemas(self, item: dict) -> list[str]:
        erros = []
        if not item.get("titulo"):
            erros.append("dê um título.")
        if not item.get("enunciado"):
            erros.append("escreva o enunciado.")
        if item.get("enunciado", "").count("**") % 2:
            erros.append('o enunciado tem um destaque "**" sem fechar.')
        xp = item.get("xp")
        if xp is not None and not 1 <= xp <= XP_MAXIMO_QUESTAO:
            erros.append(f"o XP da questão precisa ficar entre 1 e {XP_MAXIMO_QUESTAO}.")
        return erros + self.problemas_do_tipo(item)

    def problemas_do_tipo(self, item: dict) -> list[str]:
        return []

    def para_aluno(self, item: dict) -> dict:
        return {"id": item["id"], "tipo": self.nome, "titulo": item["titulo"], "enunciado": item["enunciado"],
                "total_dicas": len(item.get("dicas") or [])}

    def corrigir(self, item: dict, resposta: str) -> Resultado:
        raise NotImplementedError


class Material(TipoBase):
    nome = "material"
    eh_questao = False

    def limpar(self, item: dict) -> dict:
        return {"id": texto(item.get("id"), 20) or novo_id(), "tipo": "material", "titulo": texto(item.get("titulo"), 100),
                # "texto" é o nome do campo; "enunciado" também é aceito (era o nome nas extras antigas)
                "texto": texto(item.get("texto") or item.get("enunciado"), 100_000), "pdf": bool(item.get("pdf"))}

    def problemas(self, item: dict) -> list[str]:
        erros = []
        if not item.get("titulo"):
            erros.append("dê um título.")
        if not item.get("texto") and not item.get("pdf"):
            erros.append("escreva o texto do material.")
        return erros

    def para_aluno(self, item: dict) -> dict:
        return {"id": item["id"], "tipo": "material", "titulo": item["titulo"], "texto": item["texto"], "pdf": item["pdf"]}


class MultiplaEscolha(TipoBase):
    nome = "multipla_escolha"
    CAMPOS_DA_CORRECAO = ("alternativas",)

    def limpar_campos(self, item: dict) -> dict:
        alternativas = item.get("alternativas") if isinstance(item.get("alternativas"), list) else []
        limpas = []
        for a in alternativas[:MAXIMO_ALTERNATIVAS + 4]:
            a = a if isinstance(a, dict) else {"texto": a}
            limpas.append({"texto": texto(a.get("texto"), 1000), "correta": bool(a.get("correta")),
                           "explicacao": texto(a.get("explicacao"), 2000)})
        return {"alternativas": limpas}

    def problemas_do_tipo(self, item: dict) -> list[str]:
        alternativas = item["alternativas"]
        erros = []
        if not 2 <= len(alternativas) <= MAXIMO_ALTERNATIVAS:
            erros.append(f"coloque de 2 a {MAXIMO_ALTERNATIVAS} alternativas.")
        if any(not a["texto"] for a in alternativas):
            erros.append("toda alternativa precisa de texto.")
        if sum(a["correta"] for a in alternativas) != 1:
            erros.append("marque exatamente uma alternativa correta.")
        return erros

    def para_aluno(self, item: dict) -> dict:
        return {**super().para_aluno(item),
                "alternativas": [{"id": str(i), "texto": a["texto"]} for i, a in enumerate(item["alternativas"])]}

    def corrigir(self, item: dict, resposta: str) -> Resultado:
        alternativas = [SimpleNamespace(id=str(i), correta=a["correta"], explicacao=a.get("explicacao", ""))
                        for i, a in enumerate(item["alternativas"])]
        return corrigir(SimpleNamespace(tipo="multipla_escolha"), [], alternativas, resposta)

    def gabarito(self, item: dict) -> dict:
        certa = next((i for i, a in enumerate(item["alternativas"]) if a["correta"]), None)
        return {"alternativa": str(certa) if certa is not None else None,
                "explicacoes": [a.get("explicacao", "") for a in item["alternativas"]]}


class DeCodigo(TipoBase):
    """Tipos corrigidos rodando o programa nos casos de teste (como na trilha)."""
    CAMPOS_DA_CORRECAO = ("casos", "modo_teste", "funcao", "variavel", "codigo_inicial")

    def limpar_campos(self, item: dict) -> dict:
        casos = item.get("casos") if isinstance(item.get("casos"), list) else []
        modo = texto(item.get("modo_teste"), 20) or "stdin"
        return {
            "codigo_inicial": texto(item.get("codigo_inicial"), 5000, codigo=True),
            "solucao": texto(item.get("solucao"), 5000, codigo=True),
            "modo_teste": modo, "funcao": texto(item.get("funcao"), 60), "variavel": texto(item.get("variavel"), 60),
            "casos": [{"entrada": texto(c.get("entrada"), 5000, codigo=True), "saida": texto(c.get("saida"), 5000, codigo=True),
                       "visivel": bool(c.get("visivel"))}
                      for c in casos[:MAXIMO_CASOS + 5] if isinstance(c, dict)],
        }

    def problemas_do_tipo(self, item: dict) -> list[str]:
        erros = []
        casos = item["casos"]
        if not 1 <= len(casos) <= MAXIMO_CASOS:
            erros.append(f"coloque de 1 a {MAXIMO_CASOS} casos de teste.")
        elif not any(c["visivel"] for c in casos):
            erros.append("marque pelo menos um caso de teste como visível (é o exemplo que o aluno vê).")
        if any(c["saida"] == "" for c in casos):
            erros.append("todo caso de teste precisa da saída esperada.")
        if item["modo_teste"] not in MODOS_TESTE:
            erros.append("o modo de teste precisa ser stdin, funcao ou variavel.")
        if item["modo_teste"] == "funcao" and not item["funcao"]:
            erros.append("no modo funcao, diga o nome da função.")
        if item["modo_teste"] == "variavel" and not item["variavel"]:
            erros.append("no modo variavel, diga o nome da variável.")
        return erros

    def _exercicio(self, item: dict) -> SimpleNamespace:
        return SimpleNamespace(tipo=self.nome, codigo_inicial=item.get("codigo_inicial", ""), blocos=self.pecas(item),
                               modo_teste=item.get("modo_teste") or "stdin", funcao=item.get("funcao") or None,
                               variavel=item.get("variavel") or None)

    def pecas(self, item: dict) -> list[str]:
        return []

    def para_aluno(self, item: dict) -> dict:
        return {**super().para_aluno(item), "codigo_inicial": item["codigo_inicial"], "modo_teste": item["modo_teste"],
                "funcao": item["funcao"] or None, "variavel": item["variavel"] or None,
                "exemplos": [{"entrada": c["entrada"], "saida": c["saida"]} for c in item["casos"] if c["visivel"]],
                "casos_escondidos": sum(not c["visivel"] for c in item["casos"]), "blocos": self.blocos_para_aluno(item)}

    def blocos_para_aluno(self, item: dict) -> list[str]:
        return []

    def corrigir(self, item: dict, resposta: str) -> Resultado:
        casos = [SimpleNamespace(ordem=i, entrada=c["entrada"], saida_esperada=c["saida"], visivel=c["visivel"])
                 for i, c in enumerate(item["casos"], start=1)]
        return corrigir(self._exercicio(item), casos, [], resposta)

    def gabarito(self, item: dict) -> dict:
        return {"solucao": item.get("solucao", "")}


class Programa(DeCodigo):
    nome = "programa"


class AcharErro(DeCodigo):
    nome = "achar_erro"

    def problemas_do_tipo(self, item: dict) -> list[str]:
        erros = super().problemas_do_tipo(item)
        if not item["codigo_inicial"]:
            erros.insert(0, "coloque o código com o erro (o aluno começa por ele).")
        return erros


class Completar(DeCodigo):
    nome = "completar"

    def limpar_campos(self, item: dict) -> dict:
        return {**super().limpar_campos(item), "blocos": lista_de_textos(item.get("blocos"), 10, 500, codigo=True)}

    def problemas_do_tipo(self, item: dict) -> list[str]:
        erros = super().problemas_do_tipo(item)
        if item["codigo_inicial"].count(LACUNA) != 1:
            erros.insert(0, f"o código precisa ter exatamente uma lacuna {LACUNA}.")
        return erros

    def blocos_para_aluno(self, item: dict) -> list[str]:
        return list(item.get("blocos") or [])


class Montar(DeCodigo):
    nome = "montar"
    CAMPOS_DA_CORRECAO = DeCodigo.CAMPOS_DA_CORRECAO + ("solucao", "distratores")

    def limpar_campos(self, item: dict) -> dict:
        return {**super().limpar_campos(item), "distratores": lista_de_textos(item.get("distratores"), 10, 500, codigo=True)}

    def linhas(self, item: dict) -> list[str]:
        return [l.rstrip() for l in (item.get("solucao") or "").splitlines() if l.strip()]

    def pecas(self, item: dict) -> list[str]:
        return self.linhas(item) + list(item.get("distratores") or [])

    def problemas_do_tipo(self, item: dict) -> list[str]:
        erros = super().problemas_do_tipo(item)
        if len(self.linhas(item)) < 3:
            erros.insert(0, "escreva a solução com pelo menos 3 linhas (as peças saem dela).")
        if set(item["distratores"]) & set(self.linhas(item)):
            erros.append("uma peça falsa não pode ser igual a uma linha da solução.")
        return erros

    def blocos_para_aluno(self, item: dict) -> list[str]:
        pecas = self.pecas(item)
        embaralhadas = list(pecas)
        for _ in range(10):
            random.shuffle(embaralhadas)
            if embaralhadas != pecas:
                break
        return embaralhadas


REGISTRO: dict[str, TipoBase] = {t.nome: t for t in (Material(), MultiplaEscolha(), Completar(), Montar(), AcharErro(), Programa())}
TIPOS = tuple(REGISTRO)


def tipo_de(item: dict) -> TipoBase | None:
    return REGISTRO.get(item.get("tipo")) if isinstance(item, dict) else None


def muda_a_correcao(antes: dict, depois: dict) -> bool:
    """Uma edição muda a correção se trocou o tipo ou algum campo que o corretor usa."""
    if antes.get("tipo") != depois.get("tipo"):
        return True
    tipo = tipo_de(depois)
    return any(antes.get(c) != depois.get(c) for c in tipo.CAMPOS_DA_CORRECAO)
