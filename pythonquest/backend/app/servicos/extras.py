"""Atividades extras: o professor importa um PDF ou um JSON no painel e elas aparecem só para a turma escolhida.

- PDF: vira um MATERIAL (o aluno lê o texto e pode abrir o PDF original). Se o PDF tiver questões de múltipla escolha
  no formato abaixo, cada uma vira também uma atividade que o aluno responde e a plataforma corrige:

      1) Qual comando mostra um texto na tela?
      a) input
      b) print
      c) len
      Resposta: b

- JSON: lista de atividades (veja EXEMPLO_JSON), de três tipos:
  material (texto para ler), multipla_escolha (com alternativas) e programa (código corrigido pelos casos de teste).

As extras ficam fora da trilha: não abrem salas nem chocam o ovo. O aluno só vê se fez ou não."""
import io
import json
import re
from types import SimpleNamespace

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.correcao.corretor import corrigir
from app.modelos import Matricula, Turma, Usuario
from app.modelos.extras import TIPOS_EXTRA, AtividadeExtra, EnvioExtra

TAMANHO_MAXIMO = 10 * 1024 * 1024  # 10 MB
MAXIMO_POR_ARQUIVO = 50
EXEMPLO_JSON = {"atividades": [
    {"tipo": "material", "titulo": "O que é uma variável", "texto": "Uma variável guarda um valor com um nome..."},
    {"tipo": "multipla_escolha", "titulo": "Mostrar na tela", "enunciado": "Qual comando mostra um texto na tela?",
     "alternativas": [{"texto": "input()"}, {"texto": "print()", "correta": True, "explicacao": "print mostra o texto."},
                      {"texto": "len()"}]},
    {"tipo": "programa", "titulo": "Dobro", "enunciado": "Leia um número inteiro e mostre o dobro dele.",
     "codigo_inicial": "n = int(input())\n", "dicas": ["Multiplique por 2."],
     "casos": [{"entrada": "4", "saida": "8", "visivel": True}, {"entrada": "10", "saida": "20"}]},
]}


class ImportacaoRecusada(ValueError):
    pass


# ---------- Importar ----------

def _turma_do_professor(sessao: Session, professor: Usuario, turma_id: int) -> Turma:
    turma = sessao.get(Turma, turma_id)
    if turma is None or turma.professor_id != professor.id:
        raise ImportacaoRecusada("Turma não encontrada.")
    return turma


def _texto(valor, campo: str, maximo: int, obrigatorio: bool = True) -> str:
    texto = str(valor or "").strip() if not isinstance(valor, (dict, list)) else ""
    if obrigatorio and not texto:
        raise ImportacaoRecusada(f"Falta o campo \"{campo}\".")
    if len(texto) > maximo:
        raise ImportacaoRecusada(f"O campo \"{campo}\" passou de {maximo} caracteres.")
    return texto


def _atividade_do_json(item, n: int) -> dict:
    if not isinstance(item, dict):
        raise ImportacaoRecusada(f"Atividade {n}: cada atividade é um objeto {{...}}.")
    try:
        tipo = str(item.get("tipo", "")).strip()
        if tipo not in TIPOS_EXTRA:
            raise ImportacaoRecusada(f"o tipo precisa ser {', '.join(TIPOS_EXTRA)}.")
        dados = {"tipo": tipo, "titulo": _texto(item.get("titulo"), "titulo", 100)}
        if tipo == "material":
            dados["enunciado"] = _texto(item.get("texto") or item.get("enunciado"), "texto", 100_000)
            return dados
        dados["enunciado"] = _texto(item.get("enunciado"), "enunciado", 20_000)
        dicas = item.get("dicas") or []
        if not isinstance(dicas, list):
            raise ImportacaoRecusada("\"dicas\" precisa ser uma lista de textos.")
        dados["dicas"] = [_texto(d, "dicas", 2000) for d in dicas][:5]
        if tipo == "multipla_escolha":
            alternativas = item.get("alternativas")
            if not isinstance(alternativas, list) or not 2 <= len(alternativas) <= 6:
                raise ImportacaoRecusada("precisa de 2 a 6 alternativas.")
            dados["alternativas"] = [{"texto": _texto(a.get("texto") if isinstance(a, dict) else a, "alternativas", 1000),
                                      "correta": bool(isinstance(a, dict) and a.get("correta")),
                                      "explicacao": _texto(a.get("explicacao") if isinstance(a, dict) else "", "explicacao",
                                                           2000, False)} for a in alternativas]
            if sum(a["correta"] for a in dados["alternativas"]) != 1:
                raise ImportacaoRecusada("marque exatamente uma alternativa com \"correta\": true.")
        else:  # programa
            casos = item.get("casos")
            if not isinstance(casos, list) or not 1 <= len(casos) <= 20:
                raise ImportacaoRecusada("precisa de 1 a 20 casos de teste (entrada e saida).")
            dados["casos"] = []
            for caso in casos:
                if not isinstance(caso, dict) or "saida" not in caso:
                    raise ImportacaoRecusada("cada caso precisa de \"saida\" (e \"entrada\", se o programa lê algo).")
                dados["casos"].append({"entrada": str(caso.get("entrada", "")), "saida": str(caso["saida"]),
                                       "visivel": bool(caso.get("visivel"))})
            if not any(c["visivel"] for c in dados["casos"]):
                dados["casos"][0]["visivel"] = True  # o aluno precisa ver pelo menos um exemplo
            dados["codigo_inicial"] = _texto(item.get("codigo_inicial"), "codigo_inicial", 5000, False)
        return dados
    except ImportacaoRecusada as erro:
        raise ImportacaoRecusada(f"Atividade {n}: {erro}") from erro


def ler_json(conteudo: bytes) -> list[dict]:
    try:
        dados = json.loads(conteudo.decode("utf-8-sig"))
    except (UnicodeDecodeError, json.JSONDecodeError) as erro:
        raise ImportacaoRecusada(f"O arquivo JSON tem um erro de formato ({erro}).") from erro
    itens = dados.get("atividades") if isinstance(dados, dict) else dados
    if isinstance(dados, dict) and itens is None and "tipo" in dados:
        itens = [dados]  # uma atividade só, sem a lista
    if not isinstance(itens, list) or not itens:
        raise ImportacaoRecusada('O JSON precisa ter uma lista "atividades" com pelo menos uma atividade.')
    if len(itens) > MAXIMO_POR_ARQUIVO:
        raise ImportacaoRecusada(f"No máximo {MAXIMO_POR_ARQUIVO} atividades por arquivo.")
    return [_atividade_do_json(item, n) for n, item in enumerate(itens, start=1)]


def texto_do_pdf(conteudo: bytes) -> str:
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
    return "\n\n".join(p for p in paginas if p)


_QUESTAO = re.compile(r"^\s*(\d{1,3})\s*[.)\-–]\s+(.+)")
_ALTERNATIVA = re.compile(r"^\s*\(?([a-fA-F])\s*[.)\-–]\s*(.+)")
_RESPOSTA = re.compile(r"^\s*(?:resposta|gabarito)(?:\s+correta)?\s*[:=\-]\s*\(?([a-fA-F])\b", re.IGNORECASE)


def questoes_do_texto(texto: str) -> list[dict]:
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

    for linha in texto.splitlines():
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
    return questoes[:MAXIMO_POR_ARQUIVO]


def importar_arquivo(sessao: Session, professor: Usuario, turma_id: int, nome_arquivo: str, conteudo: bytes,
                     titulo: str = "") -> list[AtividadeExtra]:
    turma = _turma_do_professor(sessao, professor, turma_id)
    if turma.encerrada_em is not None:
        raise ImportacaoRecusada("Essa turma foi encerrada: não dá para mandar atividades novas para ela.")
    if not conteudo:
        raise ImportacaoRecusada("O arquivo está vazio.")
    if len(conteudo) > TAMANHO_MAXIMO:
        raise ImportacaoRecusada("O arquivo passou de 10 MB.")
    nome = (nome_arquivo or "arquivo").strip()[-120:]
    if nome.lower().endswith(".json"):
        atividades = ler_json(conteudo)
    elif nome.lower().endswith(".pdf") or conteudo[:5] == b"%PDF-":
        texto = texto_do_pdf(conteudo)
        titulo_material = (titulo or re.sub(r"\.pdf$", "", nome, flags=re.IGNORECASE)).strip()[:100] or "Material"
        atividades = [{"tipo": "material", "titulo": titulo_material, "enunciado": texto[:100_000],
                       "arquivo_nome": nome, "arquivo": conteudo}]
        atividades += questoes_do_texto(texto)
    else:
        raise ImportacaoRecusada("Envie um arquivo .pdf ou .json.")
    criadas = []
    for dados in atividades:
        padrao = {"codigo_inicial": "", "alternativas": [], "casos": [], "dicas": []}
        atividade = AtividadeExtra(turma_id=turma.id, professor_id=professor.id, **{**padrao, **dados})
        sessao.add(atividade)
        criadas.append(atividade)
    sessao.flush()
    return criadas


# ---------- Professor ----------

def resumo_para_professor(sessao: Session, atividade: AtividadeExtra) -> dict:
    envios = list(sessao.scalars(select(EnvioExtra).where(EnvioExtra.atividade_id == atividade.id)))
    return {"id": atividade.id, "tipo": atividade.tipo, "titulo": atividade.titulo, "turma_id": atividade.turma_id,
            "tem_pdf": atividade.arquivo is not None, "criado_em": atividade.criado_em.isoformat(),
            "alunos_que_fizeram": len({e.aluno_id for e in envios if e.correto})}


def extras_do_professor(sessao: Session, professor: Usuario) -> list[dict]:
    atividades = sessao.scalars(select(AtividadeExtra).where(AtividadeExtra.professor_id == professor.id)
                                .order_by(AtividadeExtra.id.desc()))
    return [resumo_para_professor(sessao, a) for a in atividades]


def apagar(sessao: Session, professor: Usuario, atividade_id: int) -> None:
    atividade = sessao.get(AtividadeExtra, atividade_id)
    if atividade is None or atividade.professor_id != professor.id:
        raise ImportacaoRecusada("Atividade não encontrada.")
    sessao.delete(atividade)


# ---------- Aluno ----------

def atividade_do_aluno(sessao: Session, aluno: Usuario, atividade_id: int) -> AtividadeExtra | None:
    """Só abre extras das turmas em que o aluno está."""
    atividade = sessao.get(AtividadeExtra, atividade_id)
    if atividade is None:
        return None
    from app.servicos.turmas import ids_da_turma_do_aluno
    return atividade if atividade.turma_id in ids_da_turma_do_aluno(sessao, aluno.id) else None


def _feitas(sessao: Session, aluno_id: int) -> set[int]:
    return set(sessao.scalars(select(EnvioExtra.atividade_id).where(EnvioExtra.aluno_id == aluno_id, EnvioExtra.correto)))


def extras_do_aluno(sessao: Session, aluno: Usuario) -> list[dict]:
    from app.servicos.turmas import ids_da_turma_do_aluno
    turmas = ids_da_turma_do_aluno(sessao, aluno.id)
    feitas = _feitas(sessao, aluno.id)
    atividades = sessao.scalars(select(AtividadeExtra).where(AtividadeExtra.turma_id.in_(turmas))
                                .order_by(AtividadeExtra.id.desc()))
    return [{"id": a.id, "tipo": a.tipo, "titulo": a.titulo, "tem_pdf": a.arquivo is not None, "feita": a.id in feitas}
            for a in atividades]


def abrir_para_aluno(sessao: Session, aluno: Usuario, atividade: AtividadeExtra) -> dict:
    """Sem a resposta certa e sem os casos escondidos."""
    return {"id": atividade.id, "tipo": atividade.tipo, "titulo": atividade.titulo, "enunciado": atividade.enunciado,
            "codigo_inicial": atividade.codigo_inicial, "dicas": atividade.dicas, "tem_pdf": atividade.arquivo is not None,
            "alternativas": [{"id": str(i), "texto": a["texto"]} for i, a in enumerate(atividade.alternativas)],
            "exemplos": [{"entrada": c["entrada"], "saida": c["saida"]} for c in atividade.casos if c.get("visivel")],
            "casos_escondidos": sum(not c.get("visivel") for c in atividade.casos),
            "feita": atividade.id in _feitas(sessao, aluno.id)}


def responder(sessao: Session, aluno: Usuario, atividade: AtividadeExtra, resposta: str) -> dict:
    if atividade.tipo == "material":
        correto, retorno = True, {"mensagem": "Marcado como feito."}
    elif atividade.tipo == "multipla_escolha":
        alternativas = [SimpleNamespace(id=str(i), correta=bool(a.get("correta")), explicacao=a.get("explicacao", ""))
                        for i, a in enumerate(atividade.alternativas)]
        resultado = corrigir(SimpleNamespace(tipo="multipla_escolha"), [], alternativas, resposta)
        correto, retorno = resultado.correto, {"explicacao": resultado.alternativa_explicacao}
    else:
        exercicio = SimpleNamespace(tipo="programa", modo_teste="stdin", codigo_inicial=atividade.codigo_inicial,
                                    blocos=[], funcao=None, variavel=None)
        casos = [SimpleNamespace(ordem=i, entrada=c["entrada"], saida_esperada=c["saida"], visivel=bool(c.get("visivel")))
                 for i, c in enumerate(atividade.casos, start=1)]
        resultado = corrigir(exercicio, casos, [], resposta)
        correto = resultado.correto
        retorno = {"passados": resultado.passados, "total": resultado.total, "mensagem": resultado.mensagem,
                   "aviso": resultado.aviso, "casos": [c.__dict__ for c in resultado.casos if c.visivel]}
    sessao.add(EnvioExtra(atividade_id=atividade.id, aluno_id=aluno.id, resposta=resposta[:20_000], correto=correto))
    return {"correto": correto, **retorno}
