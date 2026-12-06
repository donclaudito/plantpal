// Interpreta o HTML antes de remover Markdown: apagar ">" antes disso
// transforma as tags em texto literal e faz a voz pronunciar os comandos.
export default function extrairTextoFalado(conteudo = '') {
  if (!conteudo || typeof DOMParser === 'undefined') return '';
  const parser = new DOMParser();
  const decodificador = parser.parseFromString('', 'text/html').createElement('textarea');
  let html = String(conteudo).replace(/^\s*```(?:html|xml|markdown)?\s*$|```\s*$/gim, '');

  // Também aceita tags escapadas, inclusive &amp;lt;p&amp;gt;.
  for (let camada = 0; camada < 4; camada += 1) {
    decodificador.innerHTML = html;
    const decodificado = decodificador.value;
    if (decodificado === html) break;
    html = decodificado;
  }

  const documento = parser.parseFromString(html, 'text/html');
  documento.querySelectorAll(
    'table, [role="table"], [role="grid"], script, style, noscript, template, iframe, svg, math, head'
  ).forEach((elemento) => elemento.remove());
  documento.body.querySelectorAll('br, hr').forEach((elemento) => elemento.replaceWith('\n'));
  documento.body.querySelectorAll(
    'p, div, li, h1, h2, h3, h4, h5, h6, ul, ol, blockquote, pre, section, article'
  ).forEach((elemento) => elemento.append('\n'));

  // Só os nós de texto chegam à voz; nomes de tags e atributos nunca chegam.
  return (documento.body.textContent || '')
    .split(/\r?\n/)
    .filter((linha) => (linha.match(/\|/g) || []).length < 2)
    .map((linha) => linha
      .replace(/!?\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/[*_`#>|]/g, ' ')
      .replace(/^[ \t]*[-+][ \t]+/, '')
      .replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .map((linha) => /[.!?,:;]$/.test(linha) ? linha : `${linha}.`)
    .join(' ');
}