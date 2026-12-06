"""A função que o resto do projeto chama: gerar_dica.

Ela NUNCA levanta erro e NUNCA deixa o aluno sem dica: quando não dá para usar a IA (desligada no .env,
sem chave, fora do ar, demorou demais, resposta vazia ou que entrega a solução), devolve None, e quem chamou
mostra a dica fixa do exercício (a lista "dicas" do YAML), como o site sempre fez."""
import logging

from app.config import obter_configuracao
from app.ia.pedido import INSTRUCOES, montar_pedido
from app.ia.provedores import obter_provedor

log = logging.getLogger("uvicorn.error")

TAMANHO_MAXIMO_DICA = 600  # caracteres; dica é um empurrão, não uma aula


def gerar_dica(exercicio, codigo_do_aluno: str, erro: str = "") -> str | None:
    """Uma dica curta para o aluno, olhando o código dele e o erro que apareceu.

    exercicio: o modelo Exercicio (título, enunciado, solução...).
    codigo_do_aluno: o que está no editor agora (pode estar vazio).
    erro: a mensagem que o corretor mostrou (ex.: "Linha 2: faltou fechar o parêntese"), ou "".
    Devolve o texto da dica, ou None para usar a dica fixa."""
    config = obter_configuracao()
    if not config.ia_dicas:
        return None
    provedor = obter_provedor(config, "dicas")
    if provedor is None:
        return None
    try:
        texto = provedor.responder(INSTRUCOES, montar_pedido(exercicio, codigo_do_aluno, erro))
    except Exception:  # noqa: BLE001 - qualquer falha da IA cai na dica fixa; o motivo vai para o terminal
        log.warning("A IA não respondeu a dica (exercício %s); usando a dica fixa.", exercicio.id, exc_info=True)
        return None
    return _conferir(texto, exercicio)


def _conferir(texto: str | None, exercicio) -> str | None:
    """Barra respostas que não servem como dica."""
    texto = (texto or "").strip()
    if not texto:
        return None
    if _entrega_a_solucao(texto, exercicio.solucao or ""):
        log.warning("A IA entregou a solução do exercício %s; usando a dica fixa.", exercicio.id)
        return None
    if len(texto) > TAMANHO_MAXIMO_DICA:
        texto = texto[:TAMANHO_MAXIMO_DICA].rsplit(" ", 1)[0] + "…"
    return texto


def _entrega_a_solucao(texto: str, solucao: str) -> bool:
    """Alguma linha de verdade da solução (não um simples "else:") aparece inteira na dica."""
    normal = " ".join(texto.split())
    linhas = [" ".join(l.split()) for l in solucao.splitlines()]
    return any(len(l) >= 15 and l in normal for l in linhas)
