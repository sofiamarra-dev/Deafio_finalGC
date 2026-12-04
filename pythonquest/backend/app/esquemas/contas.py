from typing import Literal

from pydantic import BaseModel, Field, field_validator


class Cadastro(BaseModel):
    nome: str = Field(min_length=2, max_length=60)
    email: str = Field(max_length=254)
    senha: str = Field(min_length=8, max_length=128)
    codigo_turma: str | None = Field(default=None, max_length=12)
    papel: Literal["aluno", "professor"] = "aluno"
    codigo_professor: str | None = Field(default=None, max_length=128)
    # As duas caixas do aviso de dados (página #privacidade). O servidor recusa o cadastro sem elas.
    aceite_dados: bool = False
    responsavel_ciente: bool = False

    @field_validator("nome")
    @classmethod
    def limpar_nome(cls, valor: str) -> str:
        valor = " ".join(valor.split())
        if len(valor) < 2:
            raise ValueError("O nome precisa ter pelo menos 2 letras.")
        return valor

    @field_validator("email")
    @classmethod
    def conferir_email(cls, valor: str) -> str:
        valor = valor.strip().lower()
        usuario, _, dominio = valor.partition("@")
        if not usuario or "." not in dominio or " " in valor:
            raise ValueError("E-mail inválido.")
        return valor

    @field_validator("codigo_turma")
    @classmethod
    def limpar_codigo(cls, valor: str | None) -> str | None:
        valor = (valor or "").strip().upper()
        return valor or None


class Login(BaseModel):
    email: str = Field(max_length=254)
    senha: str = Field(max_length=128)


class EsqueciSenha(BaseModel):
    email: str = Field(max_length=254)

    @field_validator("email")
    @classmethod
    def normalizar(cls, valor: str) -> str:
        return valor.strip().lower()


class NovaSenha(BaseModel):
    codigo: str = Field(min_length=20, max_length=100)
    senha: str = Field(min_length=8, max_length=128)


class UsuarioPublico(BaseModel):
    id: int
    nome: str
    email: str
    papel: str
    avatar: str
    pintura: str | None = None  # cor que pinta a criatura (só depois que o aluno escolhe uma cor)
    turmas: list[str] = []


class NovaTurma(BaseModel):
    nome: str = Field(min_length=2, max_length=60)
    copiar_conquistas_de: int | None = None  # "usar as mesmas conquistas da turma X"

    @field_validator("nome")
    @classmethod
    def limpar(cls, valor: str) -> str:
        valor = " ".join(valor.split())
        if len(valor) < 2:
            raise ValueError("O nome da turma precisa ter pelo menos 2 letras.")
        return valor
