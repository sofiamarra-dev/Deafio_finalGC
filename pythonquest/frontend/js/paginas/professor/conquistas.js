/* Aba "Conquistas": a biblioteca de conquistas do professor (vale para todas as turmas dele).
   Criar, editar (muda para quem já tem), excluir (vira "arquivada" se alguém ganhou) e ver arquivadas para restaurar.
   Quais estão ativas em cada turma se escolhe na Visão da turma. Elas não dão bytes nem títulos. */
import { el, plural, trocar } from '../../util.js';
import { api } from '../../api.js';
import { cartaoConquista } from '../../componentes/conquista-professor.js';
import { confirmar, secao, vazio } from './comum.js';

function lerComoBase64(arquivo) {
  return new Promise((ok, falhou) => {
    const leitor = new FileReader();
    leitor.onload = () => ok(String(leitor.result).split(',')[1] || '');
    leitor.onerror = () => falhou(new Error('Não consegui ler o arquivo.'));
    leitor.readAsDataURL(arquivo);
  });
}

function formulario(conquista, aoSalvar, aoCancelar) {
  const nome = el('input', { type: 'text', maxLength: 60, required: true, value: conquista?.nome || '', placeholder: 'Ex.: Mestre das listas' });
  const descricao = el('textarea', { maxLength: 200, rows: 2, placeholder: 'Ex.: Fez todas as listas no prazo.' });
  descricao.value = conquista?.descricao || '';
  const imagem = el('input', { type: 'file', accept: 'image/png,image/jpeg,image/gif,image/webp' });
  const tirar = conquista?.tem_imagem ? el('label', { className: 'caixinha' }, el('input', { type: 'checkbox' }), ' Tirar a imagem (volta o troféu padrão)') : null;
  const aviso = el('div', { className: 'aviso erro', role: 'alert', hidden: true });
  const salvar = el('button', { type: 'submit', className: 'botao' }, conquista ? 'Salvar' : 'Criar conquista');
  const form = el('form', { className: 'form-conquista' },
    el('label', { className: 'campo' }, 'Nome', nome),
    el('label', { className: 'campo' }, 'Descrição', descricao),
    el('label', { className: 'campo' }, 'Imagem (PNG, JPG, GIF ou WebP, até 256 KB; aparece em 64×64)', imagem,
      el('small', { className: 'campo-ajuda' }, 'Pixel art fica melhor. SVG não é aceito.')),
    tirar,
    el('div', { className: 'acoes-biblioteca' }, salvar,
      aoCancelar ? el('button', { type: 'button', className: 'botao secundario', onclick: aoCancelar }, 'Cancelar') : null),
    aviso);
  form.addEventListener('submit', async evento => {
    evento.preventDefault();
    aviso.hidden = true; salvar.disabled = true;
    try {
      const f = imagem.files[0];
      if (f && f.size > 256 * 1024) throw new Error('A imagem passou de 256 KB. Use uma menor.');
      const dados = { nome: nome.value, descricao: descricao.value, imagem_base64: f ? await lerComoBase64(f) : null,
        tirar_imagem: !!tirar?.querySelector('input').checked };
      if (conquista) await api.editarConquista(conquista.id, dados); else await api.criarConquista(dados);
      await aoSalvar();
      return;
    } catch (erro) { aviso.textContent = erro.message; aviso.hidden = false; }
    salvar.disabled = false;
  });
  return form;
}

export async function abaConquistas() {
  let verArquivadas = false;
  const lista = el('ul', { className: 'grade-conquistas-prof' });
  const filtro = el('button', { type: 'button', className: 'botao secundario pequeno', onclick: () => { verArquivadas = !verArquivadas; desenhar(); } });
  const novo = el('div', {});

  async function desenhar() {
    filtro.textContent = verArquivadas ? 'Ver as ativas' : 'Ver arquivadas';
    const conquistas = await api.conquistasProfessor(verArquivadas);
    if (!conquistas.length) {
      trocar(lista, el('li', {}, vazio(verArquivadas ? 'Nenhuma conquista arquivada.' : 'Nenhuma conquista ainda. Crie a primeira abaixo.')));
      return;
    }
    trocar(lista, ...conquistas.map(c => {
      const li = el('li', {});
      const acoes = el('div', { className: 'acoes-conquista' });
      if (c.arquivada) {
        acoes.append(el('button', { type: 'button', className: 'botao secundario pequeno', onclick: async () => {
          await api.restaurarConquista(c.id); desenhar();
        } }, 'Restaurar'));
      } else {
        acoes.append(
          el('button', { type: 'button', className: 'botao secundario pequeno', onclick: () =>
            trocar(li, formulario(c, desenhar, desenhar)) }, 'Editar'),
          el('button', { type: 'button', className: 'botao secundario pequeno', onclick: async () => {
            const ok = await confirmar({ titulo: `Excluir "${c.nome}"?`, rotulo: 'Excluir', perigo: !c.ganharam,
              texto: c.ganharam ? `${plural(c.ganharam, 'aluno já ganhou', 'alunos já ganharam')} esta conquista: ela vai para as `
                + 'arquivadas e quem ganhou continua com ela. Arquivada, ela não pode ser dada nem ligada a atividade.'
                : 'Ninguém ganhou esta conquista ainda, então ela é apagada de vez.' });
            if (!ok) return;
            await api.excluirConquista(c.id); desenhar();
          } }, 'Excluir'));
      }
      trocar(li, el('div', { className: `conquista-prof-linha${c.arquivada ? ' arquivada' : ''}` },
        cartaoConquista(c, el('p', {}, c.ganharam ? plural(c.ganharam, 'aluno ganhou', 'alunos ganharam') : 'Ninguém ganhou ainda'), acoes)));
      return li;
    }));
  }
  await desenhar();
  const formularioNovo = () => trocar(novo, formulario(null, async () => { await desenhar(); formularioNovo(); }));
  formularioNovo();
  return el('div', { className: 'painel-turma' },
    secao('Biblioteca de conquistas',
      el('p', { className: 'texto-2' }, 'Suas conquistas valem para todas as suas turmas. Em cada turma, ative as que quiser na Visão da turma. ',
        'Elas não dão bytes nem títulos da loja: são um reconhecimento seu.'),
      el('div', { className: 'acoes-biblioteca' }, filtro), lista),
    secao('Nova conquista', novo));
}
