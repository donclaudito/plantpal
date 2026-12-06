const TAGS_PERMITIDAS = new Set([
  'TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'TH', 'TD', 'CAPTION',
  'P', 'BR', 'HR', 'STRONG', 'B', 'EM', 'I', 'U', 'UL', 'OL', 'LI',
  'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'CODE', 'PRE',
  'SPAN', 'DIV', 'A',
]);

const TAGS_REMOVIDAS = new Set([
  'SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'LINK', 'META', 'BASE',
  'FORM', 'INPUT', 'BUTTON', 'TEXTAREA', 'SELECT', 'OPTION',
  'IMG', 'VIDEO', 'AUDIO', 'SVG', 'MATH', 'CANVAS',
]);

const ATRIBUTOS_PERMITIDOS = {
  A: ['href', 'title'],
  TD: ['colspan', 'rowspan'],
  TH: ['colspan', 'rowspan'],
};

const URL_SEGURA = /^(https?:|mailto:|\/|#)/i;

export function contemHtml(texto) {
  return typeof texto === 'string' && /<\/?[a-z][\s\S]*>/i.test(texto);
}

export function sanitizeHtml(html) {
  if (!html) return '';
  const doc = new DOMParser().parseFromString(html, 'text/html');

  const limpar = (no) => {
    [...no.children].forEach((el) => {
      const tag = el.tagName;

      if (TAGS_REMOVIDAS.has(tag)) {
        el.remove();
        return;
      }

      if (!TAGS_PERMITIDAS.has(tag)) {
        el.replaceWith(el.textContent || '');
        return;
      }

      const permitidos = ATRIBUTOS_PERMITIDOS[tag] || [];
      [...el.attributes].forEach((atributo) => {
        const nome = atributo.name.toLowerCase();
        if (!permitidos.includes(nome)) {
          el.removeAttribute(atributo.name);
          return;
        }
        if (nome === 'href' && !URL_SEGURA.test(atributo.value.trim())) {
          el.removeAttribute(atributo.name);
        }
      });

      if (tag === 'A') {
        el.setAttribute('target', '_blank');
        el.setAttribute('rel', 'noopener noreferrer');
      }

      limpar(el);
    });
  };

  limpar(doc.body);
  return doc.body.innerHTML;
}