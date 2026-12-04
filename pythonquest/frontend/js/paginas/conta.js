/* Entrar, criar conta e recuperar a senha. As regras (senha, e-mail repetido, código de turma) são conferidas no servidor;
   aqui só mostramos a mensagem que ele devolve. */
import { el, irPara } from '../util.js';
import { api } from '../api.js';
import { sessao } from '../estado.js';
import { criarCenaLogin } from '../componentes/cena-login.js';
import { layoutPublico } from '../componentes/layout.js';

const CHAVE_EMAIL = 'pq_ultimo_email';

/* As telas de conta: o cartão no meio, por cima da cena em pixel art que ocupa a tela toda. */
function paginaDeConta(cartao) {
  const pagina = layoutPublico(el('section', { className: 'conta' }, cartao));
  pagina.classList.add('com-cena');
  pagina.prepend(criarCenaLogin());
  return pagina;
}

function campo(rotulo, atributos, ajuda) {
  return el('label', { className: 'campo' }, rotulo, el('input', atributos), ajuda ? el('small', {}, ajuda) : null);
}

/* Campo de senha com botão "Mostrar" (para conferir o que foi digitado ou preenchido pelo navegador)
   e aviso de Caps Lock ligado, as duas causas mais comuns de "senha errada". */
function campoSenha(rotulo, atributos, ajuda) {
  const entrada = el('input', { ...atributos, type: 'password' });
  const mostrar = el('button', { type: 'button', className: 'senha-mostrar', 'aria-pressed': 'false',
    'aria-label': 'Mostrar a senha' }, 'Mostrar');
  mostrar.addEventListener('click', () => {
    const visivel = entrada.type === 'password';
    entrada.type = visivel ? 'text' : 'password';
    mostrar.textContent = visivel ? 'Ocultar' : 'Mostrar';
    mostrar.setAttribute('aria-pressed', String(visivel));
    mostrar.setAttribute('aria-label', visivel ? 'Ocultar a senha' : 'Mostrar a senha');
    entrada.focus();
  });
  const capsLock = el('small', { className: 'aviso-caps', role: 'status', hidden: true }, 'Caps Lock ligado: as letras saem MAIÚSCULAS.');
  const conferirCaps = evento => { if (evento.getModifierState) capsLock.hidden = !evento.getModifierState('CapsLock'); };
  entrada.addEventListener('keydown', conferirCaps);
  entrada.addEventListener('keyup', conferirCaps);
  entrada.addEventListener('blur', () => { capsLock.hidden = true; });
  return el('label', { className: 'campo' }, rotulo, el('div', { className: 'senha-caixa' }, entrada, mostrar), capsLock,
    ajuda ? el('small', {}, ajuda) : null);
}

function lerUltimoEmail() {
  try { return localStorage.getItem(CHAVE_EMAIL) || ''; } catch { return ''; }
}

function irParaInicioDaConta(usuario) {
  try { localStorage.setItem(CHAVE_EMAIL, usuario.email); } catch { /* sem armazenamento: só não lembra o e-mail */ }
  sessao.definir(usuario);
  irPara(usuario.papel === 'professor' ? 'professor' : 'trilha');
}

/* Botões "Entrar como aluno/professor de teste". O servidor só devolve contas em desenvolvimento,
   e só se elas foram criadas (python -m app.contas_teste, que o rodar/windows.bat já roda). */
function caixaContasTeste() {
  const caixa = el('div', { className: 'contas-teste', hidden: true });
  api.contasTeste().then(contas => {
    if (!contas.length) return;
    const erro = el('p', { className: 'aviso erro', role: 'alert', hidden: true });
    const botoes = contas.map(conta => el('button', {
      type: 'button', className: 'botao secundario', onclick: async evento => {
        const botao = evento.currentTarget;
        botao.disabled = true; erro.hidden = true;
        try { irParaInicioDaConta(await api.entrar(conta.email, conta.senha)); }
        catch (falha) { erro.textContent = falha.message; erro.hidden = false; }
        finally { botao.disabled = false; }
      }
    }, `Entrar como ${conta.papel}`));
    caixa.append(
      el('p', { className: 'contas-teste-titulo' }, 'Contas de teste ', el('small', {}, '(só aparecem em desenvolvimento)')),
      el('div', { className: 'contas-teste-botoes' }, botoes),
      el('p', { className: 'contas-teste-dados' }, contas.map(c => c.email).join(' · '), ` · senha ${contas[0].senha}`),
      erro);
    caixa.hidden = false;
  }).catch(() => { /* servidor antigo ou fora do ar: só não mostra os botões */ });
  return caixa;
}

function formulario({ titulo, subtitulo, campos, botao, rodape, enviar, antes = null, aoConcluir = irParaInicioDaConta }) {
  const erro = el('p', { className: 'aviso erro', role: 'alert', hidden: true });
  const botaoEnviar = el('button', { className: 'botao largo', type: 'submit' }, botao);
  const form = el('form', { className: 'form-conta', noValidate: false }, campos, erro, botaoEnviar);
  form.addEventListener('submit', async evento => {
    evento.preventDefault();
    erro.hidden = true;
    botaoEnviar.disabled = true;
    try {
      aoConcluir(await enviar(Object.fromEntries(new FormData(form))), form);
    } catch (falha) {
      erro.textContent = falha.message;
      erro.hidden = false;
      form.classList.remove('tremer'); void form.offsetWidth; form.classList.add('tremer');
    } finally {
      botaoEnviar.disabled = false;
    }
  });
  return paginaDeConta(el('div', { className: 'cartao conta-cartao' },
    el('h1', {}, titulo), el('p', { className: 'conta-sub' }, subtitulo), antes, form, el('p', { className: 'conta-rodape' }, rodape)));
}

/* Recado de uma tela para a de entrar (ex.: "sua conta foi apagada"). Aparece uma vez só. */
const CHAVE_RECADO = 'pq_recado_entrar';
export function avisarNaTelaDeEntrar(texto) {
  try { sessionStorage.setItem(CHAVE_RECADO, texto); } catch { /* sem armazenamento: só não mostra o recado */ }
}
function recadoParaEntrar() {
  let texto = null;
  try { texto = sessionStorage.getItem(CHAVE_RECADO); sessionStorage.removeItem(CHAVE_RECADO); } catch { /* idem */ }
  return texto ? el('p', { className: 'aviso sucesso', role: 'status' }, texto) : null;
}

export function paginaEntrar() {
  return formulario({
    titulo: 'Entrar', subtitulo: 'Continue sua jornada de onde parou.', botao: 'Entrar',
    antes: [recadoParaEntrar(), caixaContasTeste()],
    campos: [
      campo('E-mail', { name: 'email', type: 'email', autocomplete: 'email', required: true, value: lerUltimoEmail() }),
      campoSenha('Senha', { name: 'senha', autocomplete: 'current-password', required: true }),
      el('a', { className: 'link-esqueci', href: '#esqueci-senha' }, 'Esqueci minha senha')
    ],
    rodape: ['Ainda não tem conta? ', el('a', { href: '#cadastro' }, 'Criar conta')],
    enviar: dados => api.entrar(dados.email, dados.senha)
  });
}

export function paginaCadastro() {
  /* "Sou aluno" / "Sou professor": muda os campos. Quem decide se a conta vira professor é o servidor,
     conferindo o código de professor. */
  let papel = 'aluno';
  const campoTurma = campo('Código da turma (opcional)', { name: 'codigo_turma', maxLength: 12, autocapitalize: 'characters' },
    'Se o seu professor passou um código, coloque aqui.');
  const campoProfessor = campo('Código de professor', { name: 'codigo_professor', type: 'password', maxLength: 128, autocomplete: 'off' },
    'Fornecido por quem administra o PythonQuest na sua escola.');
  campoProfessor.hidden = true;
  /* Aviso de dados (LGPD). O servidor recusa o cadastro sem as caixas; o "required" aqui só avisa antes de enviar.
     A caixa do responsável é para todos os alunos e não pergunta a idade: quem tem 18 anos ou mais pode marcar também. */
  const caixaDados = el('label', { className: 'campo-caixa' },
    el('input', { type: 'checkbox', name: 'aceite_dados', required: true }),
    el('span', {}, 'Li ', el('a', { href: '#privacidade', target: '_blank', rel: 'noopener' }, 'como o PythonQuest cuida dos meus dados'),
      ' e concordo.'));
  const caixaResponsavel = el('label', { className: 'campo-caixa' },
    el('input', { type: 'checkbox', name: 'responsavel_ciente', required: true }),
    el('span', {}, 'Se eu tiver menos de 18 anos, alguém responsável por mim (mãe, pai ou quem cuida de mim) sabe que vou usar o PythonQuest e concorda.'));

  const opcoes = ['aluno', 'professor'].map(valor => el('button', {
    type: 'button', className: 'opcao-papel', role: 'radio', 'aria-checked': String(valor === papel),
    onclick: () => escolher(valor)
  }, valor === 'aluno' ? 'Sou aluno' : 'Sou professor'));
  function escolher(valor) {
    papel = valor;
    opcoes.forEach((o, i) => o.setAttribute('aria-checked', String(['aluno', 'professor'][i] === valor)));
    campoTurma.hidden = valor !== 'aluno';
    campoProfessor.hidden = valor !== 'professor';
    campoProfessor.querySelector('input').required = valor === 'professor';
    caixaResponsavel.hidden = valor !== 'aluno';
    caixaResponsavel.querySelector('input').required = valor === 'aluno';
  }

  return formulario({
    titulo: 'Criar conta', subtitulo: 'Seu ovo está esperando.', botao: 'Criar conta',
    antes: el('div', { className: 'seletor-papel', role: 'radiogroup', 'aria-label': 'Tipo de conta' }, opcoes),
    campos: [
      campo('Nome', { name: 'nome', autocomplete: 'name', required: true, minLength: 2, maxLength: 60 }),
      campo('E-mail', { name: 'email', type: 'email', autocomplete: 'email', required: true }),
      campoSenha('Senha', { name: 'senha', autocomplete: 'new-password', required: true, minLength: 8 },
        'Pelo menos 8 caracteres. Anote: sem e-mail configurado, só dá para recuperar pelo terminal do servidor.'),
      campoTurma, campoProfessor, caixaDados, caixaResponsavel
    ],
    rodape: ['Já tem conta? ', el('a', { href: '#entrar' }, 'Entrar')],
    enviar: dados => {
      const aceite = { aceite_dados: dados.aceite_dados === 'on', responsavel_ciente: dados.responsavel_ciente === 'on' };
      return api.cadastrar(papel === 'professor'
        ? { nome: dados.nome, email: dados.email, senha: dados.senha, papel, codigo_professor: dados.codigo_professor, ...aceite }
        : { nome: dados.nome, email: dados.email, senha: dados.senha, papel, codigo_turma: dados.codigo_turma || null, ...aceite });
    }
  });
}

/* Esqueci minha senha: o servidor manda um link por e-mail. A resposta é a mesma exista ou não a conta. */
export function paginaEsqueciSenha() {
  return formulario({
    titulo: 'Esqueci minha senha', subtitulo: 'Digite o e-mail da sua conta. Vamos mandar um link para você criar uma senha nova.',
    botao: 'Mandar o link',
    campos: [campo('E-mail', { name: 'email', type: 'email', autocomplete: 'email', required: true })],
    rodape: ['Lembrou? ', el('a', { href: '#entrar' }, 'Entrar')],
    enviar: dados => api.esqueciSenha(dados.email),
    aoConcluir: (resposta, form) => form.replaceWith(el('div', { className: 'link-enviado', role: 'status' },
      el('p', { className: 'aviso' }, resposta.mensagem),
      el('p', { className: 'texto-2' }, 'O link vale 30 minutos e funciona uma vez só. Não chegou? Espere um pouco e peça de novo.')))
  });
}

/* Senha nova: o link do e-mail traz o código (#nova-senha/<código>). O servidor confere se ele ainda vale. */
export async function paginaNovaSenha(codigo = '') {
  let nome;
  try { ({ nome } = await api.conferirLinkSenha(codigo)); }
  catch (erro) {
    return paginaDeConta(
      el('div', { className: 'cartao conta-cartao' },
        el('h1', {}, 'Link inválido'),
        el('p', { className: 'aviso erro' }, codigo ? erro.message : 'Abra o link que chegou no seu e-mail.'),
        el('a', { className: 'botao largo', href: '#esqueci-senha' }, 'Pedir um link novo')));
  }
  const senha = campoSenha('Senha nova', { name: 'senha', autocomplete: 'new-password', required: true, minLength: 8 },
    'Pelo menos 8 caracteres.');
  const repetir = campoSenha('Repita a senha nova', { name: 'repetir', autocomplete: 'new-password', required: true, minLength: 8 });
  return formulario({
    titulo: 'Criar senha nova', subtitulo: `Oi, ${nome}! Escolha a sua senha nova.`, botao: 'Salvar e entrar',
    campos: [senha, repetir],
    rodape: ['Lembrou da senha? ', el('a', { href: '#entrar' }, 'Entrar')],
    enviar: dados => {
      if (dados.senha !== dados.repetir) return Promise.reject(new Error('As duas senhas estão diferentes.'));
      return api.novaSenha(codigo, dados.senha);
    }
  });
}
