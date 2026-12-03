/* Mini-dicionário de conceitos. Cada exercício tem "assuntos" (vindos do YAML); aqui está o que cada um quer dizer,
   em poucas palavras e com um exemplo. Aparece na tela do exercício para o aluno consultar antes de responder. */
import { el } from '../util.js';

export const CONCEITOS = {
  print: { nome: 'print()', texto: 'Mostra um valor na tela.', codigo: 'print("Olá")' },
  input: { nome: 'input()', texto: 'Espera a pessoa digitar e apertar Enter. Devolve sempre um texto.', codigo: 'nome = input()' },
  variavel: { nome: 'variável', texto: 'Um nome que guarda um valor. O = quer dizer "guarde".', codigo: 'idade = 15' },
  tipos: { nome: 'tipos', texto: 'str é texto (com aspas), int é inteiro, float é número com ponto.', codigo: '"7"  7  7.5' },
  str: { nome: 'str (texto)', texto: 'Texto fica entre aspas. Com + os textos se juntam.', codigo: '"Py" + "thon"   # Python' },
  int: { nome: 'int()', texto: 'Transforma um texto em número inteiro, para poder fazer conta.', codigo: 'n = int(input())' },
  float: { nome: 'float()', texto: 'Transforma um texto em número com ponto (decimal).', codigo: 'nota = float(input())' },
  operadores: { nome: 'contas', texto: '+ soma, - subtrai, * multiplica, / divide, ** é potência.', codigo: 'print(2 * 3)   # 6' },
  divisao_inteira: { nome: '// divisão inteira', texto: 'Divide e joga fora a parte quebrada.', codigo: 'print(7 // 2)   # 3' },
  resto: { nome: '% resto', texto: 'O que sobra da divisão. Número par tem resto 0 na divisão por 2.', codigo: 'print(7 % 2)   # 1' },
  comparacao: { nome: 'comparações', texto: '== igual, != diferente, > maior, < menor, >= maior ou igual, <= menor ou igual.', codigo: 'idade >= 18' },
  if: { nome: 'if', texto: '"Se". Roda as linhas recuadas embaixo dele só quando a condição é verdadeira. Termina com :', codigo: 'if nota >= 7:\n    print("Passou")' },
  elif: { nome: 'elif', texto: '"Senão, se". Outra pergunta, testada só se as de cima foram falsas.', codigo: 'elif nota >= 5:' },
  else: { nome: 'else', texto: '"Senão". Roda quando nenhuma condição acima foi verdadeira.', codigo: 'else:\n    print("Reprovado")' },
  and: { nome: 'and', texto: '"E". Verdadeiro só se as DUAS condições forem verdadeiras.', codigo: 'idade >= 12 and idade <= 17' },
  or: { nome: 'or', texto: '"Ou". Verdadeiro se PELO MENOS UMA condição for verdadeira.', codigo: 'dia == "sáb" or dia == "dom"' },
  not: { nome: 'not', texto: 'Inverte: verdadeiro vira falso e falso vira verdadeiro.', codigo: 'if not chovendo:' },
  logica: { nome: 'lógica', texto: 'Quebre o problema em passos pequenos e resolva um de cada vez.', codigo: '' }
};

/* "Conceitos deste exercício": uma linha de etiquetas; tocar abre a explicação. */
export function conceitosDoExercicio(assuntos = []) {
  const itens = [...new Set(assuntos)].filter(a => CONCEITOS[a]);
  if (!itens.length) return null;
  return el('details', { className: 'conceitos-exercicio' },
    el('summary', {}, 'Conceitos deste exercício ', el('span', { className: 'conceitos-nomes' }, itens.map(a => CONCEITOS[a].nome).join(' · '))),
    el('dl', {}, itens.map(a => [
      el('dt', {}, CONCEITOS[a].nome),
      el('dd', {}, CONCEITOS[a].texto, CONCEITOS[a].codigo ? el('pre', {}, CONCEITOS[a].codigo) : null)
    ])));
}

/* Os mesmos conceitos como cartões de lição, para mostrar antes de um exercício de programar. */
export function cartoesDosAssuntos(assuntos = []) {
  return [...new Set(assuntos)].filter(a => CONCEITOS[a] && a !== 'logica').map(a => ({
    titulo: CONCEITOS[a].nome, texto: CONCEITOS[a].texto, codigo: CONCEITOS[a].codigo
  }));
}
