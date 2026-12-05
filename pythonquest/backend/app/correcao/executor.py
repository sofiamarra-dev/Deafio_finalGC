"""Roda DENTRO do sandbox. Só usa a biblioteca padrão e não conhece as respostas esperadas.

Recebe pela entrada padrão um JSON:
  {"tempo_caso": 2, "casos": [{"codigo": "...", "modo": "stdin" | "funcao", "entrada": "...", "funcao": "nome"}]}
Devolve pela saída padrão um JSON com a saída de cada caso. Cada caso roda num processo Python separado,
com tempo máximo; o código do aluno nunca escreve direto na saída deste programa.

Proteções (valem no Docker e no corretor local; no local, são as únicas):
- GUARDA: um "audit hook" do Python, instalado antes do código do aluno, recusa abrir qualquer arquivo (os módulos
  comuns já vêm carregados), usar rede, criar processos, carregar código nativo (ctypes) e montar código à mão.
  Um audit hook não pode ser removido depois de instalado. Não é uma barreira perfeita (quem domina os detalhes
  internos do Python pode achar brechas): para uso aberto ao público, use o corretor em Docker.
- A saída vai para arquivos (não para um "cano"): um processo filho do aluno que ficasse vivo segurando o cano
  travava a leitura para sempre.
- Cada caso roda num grupo de processos próprio, e o grupo inteiro é encerrado no fim (inclusive os netos).
"""
import json
import os
import subprocess
import sys
import tempfile

LIMITE_SAIDA = 64 * 1024

# Instalada no começo do processo do aluno (antes de rodar o código dele). Veja o comentário do topo.
# Cuidado: o código do aluno roda no MESMO Python da guarda e pode trocar qualquer coisa de módulos e de builtins
# (ex.: os.path.realpath = ..., builtins.isinstance = ...). Por isso a guarda NÃO usa nenhuma função de módulo nem
# builtin quando é chamada: só compara textos (métodos de str não podem ser trocados) e usa valores guardados na hora
# de instalar. E, em vez de conferir caminhos (o que exigiria funções trocáveis), ela recusa TODA abertura de arquivo:
# os módulos comuns são carregados antes, enquanto ainda pode.
GUARDA = r"""
def _instalar_guarda():
    import sys
    sys.dont_write_bytecode = True
    for nome in ("math", "random", "string", "collections", "itertools", "functools", "operator", "json", "re",
                 "datetime", "time", "calendar", "statistics", "fractions", "decimal", "copy", "heapq", "bisect",
                 "textwrap", "unicodedata", "array", "typing", "dataclasses", "enum", "abc", "numbers",
                 "traceback", "linecache", "tokenize", "_colorize"):
        try:
            __import__(nome)
        except ImportError:   # _colorize só existe do Python 3.13 em diante
            pass
    # A mensagem de erro mostra a linha do código: deixa o texto do programa já guardado (depois não dá para abrir).
    import linecache
    with open(sys.argv[1], encoding="utf-8") as arquivo:
        linhas = arquivo.read().splitlines(True)
    linecache.cache["programa.py"] = (sum(len(l) for l in linhas), None, linhas, "programa.py")
    # Até o Python 3.12 o erro é escrito por código em C, que tenta ABRIR o arquivo para mostrar a linha (e a guarda
    # recusa). O módulo traceback usa o texto guardado acima: assim o aluno vê a linha em qualquer versão.
    import traceback
    sys.excepthook = traceback.print_exception

    def guarda(evento, argumentos, _erro=PermissionError,
               _arquivos=("open", "os.listdir", "os.scandir", "glob.glob", "shutil.", "os.remove", "os.rename",
                          "os.rmdir", "os.mkdir", "os.chmod", "os.chown", "os.symlink", "os.link", "os.truncate",
                          "os.chdir", "os.startfile"),
               _outros=("socket.", "subprocess.", "ctypes.", "winreg.", "_winapi.", "msvcrt.", "os.system", "os.exec",
                        "os.spawn", "os.posix_spawn", "os.fork", "os.forkpty", "os.kill", "os.killpg", "os.putenv",
                        "os.unsetenv", "urllib.", "http.", "ftplib.", "smtplib.", "webbrowser.", "pty.",
                        "resource.setrlimit", "signal.", "gc.", "sys._current_frames", "sys.settrace",
                        "sys.setprofile", "code.__new__", "marshal.", "sys.remote_exec", "sqlite3.")):
        if evento.startswith(_arquivos):
            raise _erro("O corretor não deixa o programa abrir arquivos nem importar módulos fora dos básicos.")
        if evento.startswith(_outros):
            raise _erro("O corretor não deixa o programa usar isso: " + evento)

    sys.addaudithook(guarda)


_instalar_guarda()
del _instalar_guarda
"""

# Usado no modo "funcao": roda o código do aluno com o print desviado e imprime só o valor devolvido.
CHAMADOR = r'''
import ast, contextlib, io, sys
for _fluxo in (sys.stdin, sys.stdout, sys.stderr):  # -I ignora PYTHONIOENCODING: o UTF-8 é fixado aqui
    _fluxo.reconfigure(encoding="utf-8")
argumentos = ast.literal_eval(sys.stdin.read() or "[]")
nome = sys.argv[2]
codigo = open(sys.argv[1], encoding="utf-8").read()
exec(GUARDA)
espaco = {"__name__": "__aluno__"}
with contextlib.redirect_stdout(io.StringIO()):
    exec(compile(codigo, "programa.py", "exec"), espaco)
    if nome not in espaco or not callable(espaco[nome]):
        raise NameError("a função '%s' não foi definida" % nome)
    resultado = espaco[nome](*argumentos)
sys.stdout.write(repr(resultado))
'''


# Usado no modo "stdin": roda o código do aluno com um input() que NÃO escreve o texto da pergunta na saída.
# Assim input("Digite um número: ") funciona igual a input(): a correção compara só o que o aluno mostrou com print.
RODADOR = r'''
import builtins, sys
for _fluxo in (sys.stdin, sys.stdout, sys.stderr):  # -I ignora PYTHONIOENCODING: o UTF-8 é fixado aqui
    _fluxo.reconfigure(encoding="utf-8")
def _input(pergunta=""):
    linha = sys.stdin.readline()
    if not linha:
        raise EOFError("EOF when reading a line")
    return linha.rstrip("\r\n")
builtins.input = _input
codigo = open(sys.argv[1], encoding="utf-8").read()
exec(GUARDA)
exec(compile(codigo, "programa.py", "exec"), {"__name__": "__main__", "__builtins__": builtins})
'''


CHAMADOR = CHAMADOR.replace("exec(GUARDA)", GUARDA)
RODADOR = RODADOR.replace("exec(GUARDA)", GUARDA)


def ambiente():
    """Variáveis mínimas para o Python do aluno. No Windows, sem SYSTEMROOT o Python nem consegue abrir."""
    env = {"PYTHONIOENCODING": "utf-8"}
    if os.name == "nt":
        for nome in ("SYSTEMROOT", "SystemRoot", "WINDIR", "TEMP", "TMP"):
            if os.environ.get(nome):
                env[nome] = os.environ[nome]
    return env


def limitar_recursos():  # pragma: no cover - só existe em Linux/macOS
    try:
        import resource
        resource.setrlimit(resource.RLIMIT_AS, (512 * 1024 * 1024,) * 2)
        resource.setrlimit(resource.RLIMIT_FSIZE, (1024 * 1024,) * 2)
    except (ImportError, ValueError, OSError):
        pass


def _encerrar_grupo(processo):
    """Mata o processo do aluno e tudo o que ele criou (netos que ficaram rodando)."""
    try:
        if os.name == "posix":
            os.killpg(processo.pid, 9)
        elif processo.poll() is None:
            subprocess.run(["taskkill", "/F", "/T", "/PID", str(processo.pid)], capture_output=True, timeout=5)
    except (ProcessLookupError, PermissionError, OSError, subprocess.SubprocessError):
        pass
    try:
        processo.kill()
    except OSError:
        pass


def _ler(caminho, limite, do_fim=False):
    with open(caminho, "rb") as arquivo:
        if do_fim:
            arquivo.seek(0, os.SEEK_END)
            arquivo.seek(max(0, arquivo.tell() - limite))
        dados = arquivo.read(limite)
    return dados.decode("utf-8", errors="replace").replace("\r\n", "\n")


def rodar_caso(pasta, caso, tempo):
    programa = os.path.join(pasta, "programa.py")
    with open(programa, "w", encoding="utf-8") as arquivo:
        arquivo.write(caso["codigo"])
    if caso.get("modo") == "funcao":
        chamador = os.path.join(pasta, "chamador.py")
        with open(chamador, "w", encoding="utf-8") as arquivo:
            arquivo.write(CHAMADOR)
        comando = [sys.executable, "-I", chamador, programa, caso["funcao"]]
    else:
        rodador = os.path.join(pasta, "rodador.py")
        with open(rodador, "w", encoding="utf-8") as arquivo:
            arquivo.write(RODADOR)
        comando = [sys.executable, "-I", rodador, programa]
    if os.name == "posix":
        extras = {"preexec_fn": limitar_recursos, "start_new_session": True}  # grupo próprio: dá para matar os netos
    else:
        extras = {"creationflags": getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0)}
    caminho_saida, caminho_erro = os.path.join(pasta, "saida.txt"), os.path.join(pasta, "erro.txt")
    esgotado = False
    with open(caminho_saida, "wb") as saida, open(caminho_erro, "wb") as erro:
        processo = subprocess.Popen(comando, stdin=subprocess.PIPE, stdout=saida, stderr=erro, cwd=pasta,
                                    env=ambiente(), **extras)
        try:
            processo.communicate(input=caso.get("entrada", "").encode("utf-8"), timeout=tempo)
        except subprocess.TimeoutExpired:
            esgotado = True
        finally:
            _encerrar_grupo(processo)
            processo.wait()
    if esgotado:
        return {"saida": "", "erro": "", "codigo_saida": None, "tempo_esgotado": True}
    return {
        "saida": _ler(caminho_saida, LIMITE_SAIDA),
        "erro": _ler(caminho_erro, 2048, do_fim=True),
        "codigo_saida": processo.returncode,
        "tempo_esgotado": False,
    }


def main():
    pedido = json.loads(sys.stdin.read())
    tempo = float(pedido.get("tempo_caso", 2))
    resultados = []
    with tempfile.TemporaryDirectory() as pasta:
        for caso in pedido["casos"]:
            resultados.append(rodar_caso(pasta, caso, tempo))
    sys.stdout.write(json.dumps({"resultados": resultados}))


if __name__ == "__main__":
    main()
