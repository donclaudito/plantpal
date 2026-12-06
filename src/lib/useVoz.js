import { useEffect, useRef, useState } from 'react';

const ReconhecimentoApi =
  typeof window !== 'undefined'
    ? window.SpeechRecognition || window.webkitSpeechRecognition
    : null;

const suportaFalaApi = typeof window !== 'undefined' && 'speechSynthesis' in window;

const MESES = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

const encurtar = (texto) => texto.replace(/\s+/g, ' ').trim();

// Deixa datas, valores e períodos audíveis para a voz
const naturalizar = (texto) =>
  encurtar(
    texto
      .replace(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g, (m, dia, mes, ano) => {
        const nomeMes = MESES[Number(mes) - 1];
        return nomeMes ? `${Number(dia)} de ${nomeMes} de ${ano}` : m;
      })
      .replace(/R\$\s*([\d.]+),(\d{2})/g, (m, inteiro, centavos) =>
        `${inteiro.replace(/\./g, '')} reais${centavos === '00' ? '' : ` e ${centavos}`}`
      )
      .replace(/\b(\d{1,2})h\b/g, '$1 horas')
  );

const textoDaLinha = (linha) =>
  [...linha.children]
    .map((celula) => encurtar(celula.textContent || ''))
    .filter(Boolean)
    .join(', ');

// Converte a resposta (HTML ou markdown) em texto simples, com as tabelas lidas linha a linha
export const textoParaFala = (conteudo = '') => {
  const bruto = String(conteudo || '');
  if (!bruto.trim()) return '';

  const semMarkdown = bruto.replace(/[*_`#>|]/g, ' ');

  if (!/<[a-z][\s\S]*>/i.test(semMarkdown) || typeof DOMParser === 'undefined') {
    return naturalizar(semMarkdown);
  }

  const documento = new DOMParser().parseFromString(semMarkdown, 'text/html');
  const partes = [];
  const quebra = ['. '];

  const visitar = (no) => {
    if (no.nodeType === 3) {
      const texto = encurtar(no.textContent || '');
      if (texto) partes.push(texto);
      return;
    }
    if (no.nodeType !== 1) return;

    const tag = no.tagName.toLowerCase();

    if (tag === 'table') {
      const linhas = [...no.querySelectorAll('tr')]
        .map(textoDaLinha)
        .filter(Boolean);
      if (linhas.length) partes.push(...linhas.map((linha) => `${linha}. `));
      return;
    }

    if (['p', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'div', 'ul', 'ol', 'blockquote'].includes(tag)) {
      partes.push(...quebra);
    }

    [...no.childNodes].forEach(visitar);

    if (['p', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'div', 'ul', 'ol', 'blockquote', 'br'].includes(tag)) {
      partes.push(...quebra);
    }
  };

  visitar(documento.body);

  return naturalizar(partes.join(' ').replace(/\s*\.\s*\.+/g, '.'));
};

export default function useVoz() {
  const [ouvindo, setOuvindo] = useState(false);
  const [falando, setFalando] = useState(false);
  const reconhecimentoRef = useRef(null);
  const aoTranscreverRef = useRef(null);

  const suportaEscuta = !!ReconhecimentoApi;
  const suportaFala = suportaFalaApi;

  const pararEscuta = () => {
    const atual = reconhecimentoRef.current;
    reconhecimentoRef.current = null;
    try {
      atual?.abort();
    } catch {
      /* já terminou */
    }
    setOuvindo(false);
  };

  const iniciarEscuta = (aoTranscrever) => {
    if (!ReconhecimentoApi) return;
    pararEscuta();
    aoTranscreverRef.current = aoTranscrever;

    const reconhecimento = new ReconhecimentoApi();
    reconhecimento.lang = 'pt-BR';
    reconhecimento.continuous = false;
    reconhecimento.interimResults = false;
    reconhecimento.maxAlternatives = 1;

    reconhecimento.onresult = (evento) => {
      const transcricao = evento.results?.[0]?.[0]?.transcript || '';
      if (transcricao.trim()) aoTranscreverRef.current?.(transcricao.trim());
    };
    reconhecimento.onerror = () => setOuvindo(false);
    reconhecimento.onend = () => setOuvindo(false);

    reconhecimentoRef.current = reconhecimento;
    try {
      reconhecimento.start();
      setOuvindo(true);
    } catch {
      setOuvindo(false);
    }
  };

  const alternarEscuta = (aoTranscrever) => {
    if (ouvindo) pararEscuta();
    else iniciarEscuta(aoTranscrever);
  };

  const pararFala = () => {
    if (!suportaFalaApi) return;
    window.speechSynthesis.cancel();
    setFalando(false);
  };

  const falar = (conteudo) => {
    const texto = textoParaFala(conteudo);
    if (!suportaFalaApi || !texto) return;
    window.speechSynthesis.cancel();
    const fala = new SpeechSynthesisUtterance(texto);
    fala.lang = 'pt-BR';
    fala.rate = 1;
    fala.onend = () => setFalando(false);
    fala.onerror = () => setFalando(false);
    setFalando(true);
    window.speechSynthesis.speak(fala);
  };

  useEffect(
    () => () => {
      try {
        reconhecimentoRef.current?.abort();
      } catch {
        /* já terminou */
      }
      if (suportaFalaApi) window.speechSynthesis.cancel();
    },
    []
  );

  return {
    suportaEscuta,
    suportaFala,
    ouvindo,
    falando,
    alternarEscuta,
    pararEscuta,
    falar,
    pararFala,
  };
}