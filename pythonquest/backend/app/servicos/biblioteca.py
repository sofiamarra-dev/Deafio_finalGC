"""Biblioteca do professor: formato JSON das atividades, validador, importação (JSON e PDF sem IA) e o que o editor salva.

Formato (versão 1). Um formato só, usado pela importação de JSON, pelo editor e pela IA, sempre pelo mesmo validador:

    {"formato": 1, "titulo": "Revisão de listas", "xp_padrao": 100,
     "itens": [{"tipo": "material", "titulo": "...", "texto": "..."},
               {"tipo": "multipla_escolha", "titulo": "...", "enunciado": "...", "xp": 250,
                "alternativas": [{"texto": "...", "correta": true, "explicacao": "..."}, {"texto": "..."}]}, ...]}

Datas, prazo e recompensas NÃO vão no JSON: são escolhidos ao publicar, para o mesmo arquivo servir para várias turmas.
O XP de cada questão é opcional ("xp"); sem ele, a questão vale o "xp_padrao" da atividade.
Os campos de cada tipo estão em servicos/tipos_questao.py e seguem o YAML da trilha."""
import io
import json
import re

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modelos import Atividade, Usuario
from app.modelos.tempo import agora
from app.servicos.tipos_questao import NOME_DO_TIPO, REGISTRO, TIPOS, XP_MAXIMO_QUESTAO, inteiro_ou_nada, texto, tipo_de

FORMATO = 1
XP_PADRAO = 100
MAXIMO_ITENS = 50
TAMANHO_MAXIMO_ARQUIVO = 10 * 1024 * 1024  # 10 MB

EXEMPLO_JSON = {
    "formato": FORMATO, "titulo": "Revisão: entrada, saída e listas", "xp_padrao": 100,
    "itens": [
        {"tipo": "material", "titulo": "Resumo", "texto": "O `print` mostra um texto na tela e o `input` lê o que a pessoa digita."},
        {"tipo": "multipla_escolha", "titulo": "Mostrar na tela", "enunciado": "Qual comando mostra um texto na tela?",
         "dicas": ["É o mesmo que usamos no primeiro programa."],
         "alternativas": [{"texto": "input()", "explicacao": "input lê o que a pessoa digita."},
                          {"texto": "print()", "correta": True, "explicacao": "print mostra o texto na tela."},
                          {"texto": "len()", "explicacao": "len conta o tamanho."}]},
        {"tipo": "completar", "titulo": "Complete o print", "enunciado": "Complete para mostrar **Oi**.",
         "codigo_inicial": "___('Oi')", "blocos": ["print", "input"],
         "casos": [{"entrada": "", "saida": "Oi", "visivel": True}]},
        {"tipo": "montar", "titulo": "Monte a soma", "enunciado": "Monte um programa que lê dois números e **mostra a soma**.",
         "solucao": "a = int(input())\nb = int(input())\nprint(a + b)", "distratores": ["print(a - b)"],
         "casos": [{"entrada": "2\n3", "saida": "5", "visivel": True}, {"entrada": "10\n-4", "saida": "6"}]},
        {"tipo": "achar_erro", "titulo": "Ache o erro", "enunciado": "O programa deveria mostrar o dobro. **Conserte.**",
         "codigo_inicial": "n = int(input())\nprint(n + 2)", "explicacao": "Dobro é multiplicar por 2.",
         "casos": [{"entrada": "4", "saida": "8", "visivel": True}, {"entrada": "10", "saida": "20"}]},
        {"tipo": "programa", "titulo": "Dobro", "enunciado": "Leia um número inteiro e mostre **o dobro dele**.", "xp": 250,
         "codigo_inicial": "n = int(input())\n", "dicas": ["Multiplique por 2."], "modo_teste": "stdin",
         "casos": [{"entrada": "4", "saida": "8", "visivel": True}, {"entrada": "10", "saida": "20"}]},
    ],
}


class ImportacaoRecusada(ValueError):
    """O arquivo não pôde virar atividade. `problemas` traz cada erro numa linha, para a tela listar."""

    def __init__(self, mensagem: str, problemas: list[str] | None = None):
        super().__init__(mensagem)
        self.problemas = problemas or [mensagem]


# ---------- Documento: limpar, validar e somar XP ----------

def limpar_documento(dados) -> dict:
    """Arruma o documento sem recusar nada (o rascunho pode estar incompleto). Item de tipo desconhecido é mantido
    como veio, para o professor ver o problema e consertar no editor."""
    dados = dados if isinstance(dados, dict) else {}
    itens = dados.get("itens") if isinstance(dados.get("itens"), list) else []
    limpos = []
    for item in itens[:MAXIMO_ITENS + 10]:
        tipo = tipo_de(item)
        limpos.append(tipo.limpar(item) if tipo else {"tipo": texto(item.get("tipo"), 40) if isinstance(item, dict) else ""})
    return {"formato": FORMATO, "titulo": texto(dados.get("titulo"), 100),
            "xp_padrao": inteiro_ou_nada(dados.get("xp_padrao")) if dados.get("xp_padrao") not in (None, "") else XP_PADRAO,
            "itens": limpos}


def descricao_do_item(n: int, item: dict) -> str:
    tipo = tipo_de(item)
    return f"Item {n}" if tipo is None else (f"Material {n}" if not tipo.eh_questao else f"Questão {n}")


def problemas_do_documento(doc: dict) -> list[str]:
    """Tudo o que falta para a atividade ficar pronta. Lista vazia = pode publicar."""
    erros = []
    if not doc.get("titulo"):
        erros.append("Dê um título para a atividade.")
    xp = doc.get("xp_padrao")
    if xp is None or not 1 <= xp <= XP_MAXIMO_QUESTAO:
        erros.append(f"O XP padrão das questões precisa ficar entre 1 e {XP_MAXIMO_QUESTAO}.")
    itens = doc.get("itens") or []
    if not itens:
        erros.append("Coloque pelo menos um item (questão ou material).")
    if len(itens) > MAXIMO_ITENS:
        erros.append(f"No máximo {MAXIMO_ITENS} itens por atividade.")
    for n, item in enumerate(itens, start=1):
        tipo = tipo_de(item)
        if tipo is None:
            erros.append(f"Item {n}: o tipo \"{item.get('tipo', '')}\" não existe. Use um destes: {', '.join(TIPOS)}.")
            continue
        erros += [f"{descricao_do_item(n, item)}: {p}" for p in tipo.problemas(item)]
    return erros


def xp_da_questao(doc: dict, item: dict) -> int:
    return item.get("xp") if item.get("xp") is not None else (doc.get("xp_padrao") or 0)


def xp_total(doc: dict) -> int:
    """Soma dos valores base das questões (material não conta). Quem calcula o que vale é o servidor."""
    return sum(xp_da_questao(doc, i) for i in doc.get("itens") or [] if tipo_de(i) and tipo_de(i).eh_questao)


# ---------- Importar ----------

def ler_json(conteudo: bytes) -> dict:
    """JSON do professor → documento limpo. Recusa com mensagens legíveis se não passar no validador."""
    try:
        dados = json.loads(conteudo.decode("utf-8-sig"))
    except UnicodeDecodeError as erro:
        raise ImportacaoRecusada("O arquivo não é um texto em UTF-8. Salve o JSON como UTF-8 e tente de novo.") from erro
    except json.JSONDecodeError as erro:
        raise ImportacaoRecusada(f"O JSON tem um erro de formato na linha {erro.lineno}, coluna {erro.colno}: "
                                 "confira vírgulas, aspas e chaves.") from erro
    if not isinstance(dados, dict):
        raise ImportacaoRecusada('O JSON precisa ser um objeto { "formato": 1, "titulo": ..., "itens": [...] }.')
    if dados.get("formato", FORMATO) != FORMATO:
        raise ImportacaoRecusada(f"Este arquivo usa o formato {dados.get('formato')}, e o PythonQuest só conhece o formato {FORMATO}.")
    if not isinstance(dados.get("itens"), list):
        raise ImportacaoRecusada('Falta a lista "itens" com as questões e os materiais.')
    doc = limpar_documento(dados)
    problemas = problemas_do_documento(doc)
    if problemas:
        raise ImportacaoRecusada("O JSON tem problemas. Nada foi importado.", problemas)
    return doc


def texto_do_pdf(conteudo: bytes) -> tuple[str, int]:
    """O texto do PDF e o número de páginas."""
    from pypdf import PdfReader
    from pypdf.errors import PdfReadError
    try:
        leitor = PdfReader(io.BytesIO(conteudo))
        if leitor.is_encrypted:
            raise ImportacaoRecusada("Este PDF tem senha. Salve uma cópia sem senha e importe de novo.")
        paginas = [(pagina.extract_text() or "").strip() for pagina in leitor.pages]
    except ImportacaoRecusada:
        raise
    except (PdfReadError, ValueError, KeyError, OSError) as erro:
        raise ImportacaoRecusada("Não consegui ler este PDF. Ele está corrompido?") from erro
    return "\n\n".join(p for p in paginas if p), len(paginas)


_QUESTAO = re.compile(r"^\s*(\d{1,3})\s*[.)\-–]\s+(.+)")
_ALTERNATIVA = re.compile(r"^\s*\(?([a-fA-F])\s*[.)\-–]\s*(.+)")
_RESPOSTA = re.compile(r"^\s*(?:resposta|gabarito)(?:\s+correta)?\s*[:=\-]\s*\(?([a-fA-F])\b", re.IGNORECASE)


def questoes_do_texto(texto_pdf: str) -> list[dict]:
    """Acha questões de múltipla escolha no formato "1) pergunta / a) ... / Resposta: b"."""
    questoes, atual = [], None

    def fechar():
        if atual and atual["resposta"] is not None and 2 <= len(atual["alternativas"]) <= 6:
            letras = [letra for letra, _ in atual["alternativas"]]
            if atual["resposta"] in letras:
                questoes.append({"tipo": "multipla_escolha", "titulo": f"Questão {atual['numero']}",
                                 "enunciado": atual["pergunta"].strip()[:20_000],
                                 "alternativas": [{"texto": t.strip()[:1000], "correta": l == atual["resposta"],
                                                   "explicacao": ""} for l, t in atual["alternativas"]],
                                 "dicas": []})

    for linha in texto_pdf.splitlines():
        if not linha.strip():
            continue
        resposta, alternativa, questao = _RESPOSTA.match(linha), _ALTERNATIVA.match(linha), _QUESTAO.match(linha)
        if resposta and atual:
            atual["resposta"] = resposta.group(1).lower()
        elif alternativa and atual and atual["resposta"] is None:
            atual["alternativas"].append((alternativa.group(1).lower(), alternativa.group(2)))
        elif questao:
            fechar()
            atual = {"numero": questao.group(1), "pergunta": questao.group(2), "alternativas": [], "resposta": None}
        elif atual and atual["resposta"] is None:
            if atual["alternativas"]:  # a alternativa continua na linha de baixo
                letra, texto_alt = atual["alternativas"][-1]
                atual["alternativas"][-1] = (letra, texto_alt + " " + linha.strip())
            else:
                atual["pergunta"] += "\n" + linha.strip()
    fechar()
    return questoes[:MAXIMO_ITENS - 1]


def documento_do_pdf(texto_pdf: str, titulo: str) -> dict:
    """PDF sem IA: o texto vira um material (com o PDF original) e as questões com gabarito viram múltipla escolha."""
    itens = [{"tipo": "material", "titulo": titulo, "texto": texto_pdf[:100_000], "pdf": True}]
    itens += questoes_do_texto(texto_pdf)
    return limpar_documento({"titulo": titulo, "xp_padrao": XP_PADRAO, "itens": itens})


def importar_arquivo(sessao: Session, professor: Usuario, nome_arquivo: str, conteudo: bytes, titulo: str = "") -> Atividade:
    """JSON ou PDF → uma atividade nova em rascunho na biblioteca do professor."""
    if not conteudo:
        raise ImportacaoRecusada("O arquivo está vazio.")
    if len(conteudo) > TAMANHO_MAXIMO_ARQUIVO:
        raise ImportacaoRecusada("O arquivo passou de 10 MB.")
    nome = (nome_arquivo or "arquivo").strip()[-120:]
    if nome.lower().endswith(".json"):
        return criar(sessao, professor, ler_json(conteudo), origem="json")
    if nome.lower().endswith(".pdf") or conteudo[:5] == b"%PDF-":
        texto_pdf, _ = texto_do_pdf(conteudo)
        titulo = (titulo or re.sub(r"\.pdf$", "", nome, flags=re.IGNORECASE)).strip()[:100] or "Material"
        return criar(sessao, professor, documento_do_pdf(texto_pdf, titulo), origem="pdf", arquivo=(nome, conteudo))
    raise ImportacaoRecusada("Envie um arquivo .pdf ou .json.")


# ---------- Biblioteca ----------

def criar(sessao: Session, professor: Usuario, doc: dict | None = None, *, origem: str = "zero",
          arquivo: tuple[str, bytes] | None = None) -> Atividade:
    doc = limpar_documento(doc or {"titulo": "Nova atividade", "xp_padrao": XP_PADRAO, "itens": []})
    atividade = Atividade(professor_id=professor.id, titulo=doc["titulo"] or "Sem título", estado="rascunho",
                          origem=origem, conteudo=doc)
    if arquivo:
        atividade.arquivo_nome, atividade.arquivo = arquivo
    sessao.add(atividade)
    sessao.flush()
    return atividade


def da_biblioteca(sessao: Session, professor: Usuario, atividade_id: int) -> Atividade | None:
    """A atividade, se for da biblioteca deste professor. De outro professor ou inexistente: None (mesmo 404)."""
    atividade = sessao.get(Atividade, atividade_id)
    return atividade if atividade is not None and atividade.professor_id == professor.id else None


def salvar(sessao: Session, atividade: Atividade, dados) -> Atividade:
    """Salva o rascunho como está (pode estar incompleto). Uma atividade pronta que deixou de passar no validador
    volta a ser rascunho."""
    doc = limpar_documento(dados)
    atividade.conteudo, atividade.titulo = doc, doc["titulo"] or "Sem título"
    if atividade.estado == "pronta" and problemas_do_documento(doc):
        atividade.estado = "rascunho"
    atividade.atualizada_em = agora()
    sessao.flush()
    return atividade


def marcar_pronta(sessao: Session, atividade: Atividade) -> list[str]:
    """Passa no validador → pronta. Se não passar, devolve os problemas e não muda nada."""
    problemas = problemas_do_documento(atividade.conteudo)
    if not problemas:
        atividade.estado = "pronta"
        sessao.flush()
    return problemas


def resumo(atividade: Atividade) -> dict:
    doc = atividade.conteudo
    questoes = [i for i in doc["itens"] if tipo_de(i) and tipo_de(i).eh_questao]
    return {"id": atividade.id, "titulo": atividade.titulo, "estado": atividade.estado, "origem": atividade.origem,
            "itens": len(doc["itens"]), "questoes": len(questoes), "xp_total": xp_total(doc),
            "tipos": sorted({NOME_DO_TIPO.get(i.get("tipo"), i.get("tipo")) for i in doc["itens"]}),
            "tem_pdf": atividade.arquivo is not None,
            "atualizada_em": atividade.atualizada_em.isoformat() + "Z"}


def completa(atividade: Atividade) -> dict:
    return {**resumo(atividade), "conteudo": atividade.conteudo, "problemas": problemas_do_documento(atividade.conteudo),
            "arquivo_nome": atividade.arquivo_nome}


def biblioteca_do_professor(sessao: Session, professor: Usuario) -> list[dict]:
    atividades = sessao.scalars(select(Atividade).where(Atividade.professor_id == professor.id)
                                .order_by(Atividade.atualizada_em.desc(), Atividade.id.desc())).all()
    return [resumo(a) for a in atividades]


def tipos_para_o_editor() -> list[dict]:
    return [{"tipo": t, "nome": NOME_DO_TIPO[t], "questao": REGISTRO[t].eh_questao} for t in TIPOS]


# ---------- PDF → IA → rascunho (seção 14) ----------

MAXIMO_PAGINAS_IA = 5
MAXIMO_GERACOES_POR_DIA = 5


class IaRecusada(ValueError):
    def __init__(self, mensagem: str, status: int = 422):
        super().__init__(mensagem)
        self.status = status


def _inicio_do_dia_utc():
    from app.modelos.tempo import agora
    from app.servicos.jogador import FUSO
    local = agora() + FUSO
    return local.replace(hour=0, minute=0, second=0, microsecond=0) - FUSO


def geracoes_hoje(sessao: Session, professor: Usuario) -> int:
    from sqlalchemy import func, select
    from app.modelos import GeracaoIA
    return sessao.scalar(select(func.count()).select_from(GeracaoIA).where(
        GeracaoIA.professor_id == professor.id, GeracaoIA.criada_em >= _inicio_do_dia_utc())) or 0


def situacao_da_ia(sessao: Session, professor: Usuario) -> dict:
    from app.config import obter_configuracao
    from app.ia.provedores import obter_provedor
    config = obter_configuracao()
    ligada = bool(config.ia_gerar_atividades) and obter_provedor(config, "atividades") is not None
    return {"ligada": ligada, "maximo_paginas": MAXIMO_PAGINAS_IA, "maximo_por_dia": MAXIMO_GERACOES_POR_DIA,
            "usadas_hoje": geracoes_hoje(sessao, professor)}


def importar_com_ia(sessao: Session, professor: Usuario, nome_arquivo: str, conteudo: bytes, titulo: str = "") -> tuple[Atividade, dict]:
    """PDF → texto → IA → mesmo validador → rascunho. Os limites são do servidor. Se a IA errar, o PDF entra pelo
    leitor sem IA e a resposta da IA volta para o professor ver o que veio e os erros."""
    from app.config import obter_configuracao
    from app.ia.atividades import gerar
    from app.ia.provedores import obter_provedor
    from app.modelos import GeracaoIA
    from app.modelos.tempo import agora
    config = obter_configuracao()
    provedor = obter_provedor(config, "atividades") if config.ia_gerar_atividades else None
    if provedor is None:
        raise IaRecusada("A geração de questões por IA está desligada neste servidor. Importe o PDF sem IA.")
    nome = (nome_arquivo or "arquivo").strip()[-120:]
    if not conteudo:
        raise ImportacaoRecusada("O arquivo está vazio.")
    if len(conteudo) > TAMANHO_MAXIMO_ARQUIVO:
        raise ImportacaoRecusada("O arquivo passou de 10 MB.")
    if not (nome.lower().endswith(".pdf") or conteudo[:5] == b"%PDF-"):
        raise IaRecusada("A IA gera questões a partir de um PDF. Envie um arquivo .pdf.")
    texto_pdf, paginas = texto_do_pdf(conteudo)
    if paginas > MAXIMO_PAGINAS_IA:
        raise IaRecusada(f"O PDF tem {paginas} páginas. Para gerar com IA, use um PDF de até {MAXIMO_PAGINAS_IA} páginas "
                         "(ou importe sem IA).")
    if not texto_pdf.strip():
        raise IaRecusada("Não achei texto neste PDF (ele pode ser só imagem). A IA precisa do texto.")
    if geracoes_hoje(sessao, professor) >= MAXIMO_GERACOES_POR_DIA:
        raise IaRecusada(f"Você já fez {MAXIMO_GERACOES_POR_DIA} gerações com IA hoje. Amanhã libera de novo "
                         "(ou importe sem IA).", status=429)
    registro = GeracaoIA(professor_id=professor.id, paginas=paginas, criada_em=agora())
    sessao.add(registro)
    titulo = (titulo or re.sub(r"\.pdf$", "", nome, flags=re.IGNORECASE)).strip()[:100] or "Material"
    g = gerar(provedor, texto_pdf, titulo)
    registro.deu_certo = g.entendeu and not g.problemas
    if g.entendeu:
        atividade = criar(sessao, professor, g.documento, origem="ia", arquivo=(nome, conteudo))
    else:
        atividade = criar(sessao, professor, documento_do_pdf(texto_pdf, titulo), origem="pdf", arquivo=(nome, conteudo))
    info = {"usou_ia": True, "entendeu": g.entendeu, "problemas": g.problemas,
            "resposta_bruta": g.resposta_bruta if (g.problemas or not g.entendeu) else "",
            "usadas_hoje": geracoes_hoje(sessao, professor), "maximo_por_dia": MAXIMO_GERACOES_POR_DIA}
    return atividade, info
