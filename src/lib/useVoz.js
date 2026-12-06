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

// Alguns conteúdos chegam com o HTML escapado (&lt;table&gt;...)
const decodificar = (texto) =>
  texto
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&');

// Linhas de tabela (markdown ou texto colado) são descartadas por inteiro
const semLinhasDeTabela = (texto) =>
  texto
    .split(/\r?\n/)
    .filter((linha) => (linha.match(/\|/g) || []).length < 2)
    .join(' ');

// Deixa datas, valores e períodos audíveis, trocando símbolos por pausas naturais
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
      .replace(/\b(\d{1,2})h\b/g, (m, horas) => `${horas} ${horas === '1' ? 'hora' : 'horas'}`)
      .replace(/(\d)\s*%/g, '$1 por cento')
      .replace(/\bn[ºo°]\.?\s*/gi, 'número ')
      .replace(/\bDr\.?\s/gi, 'doutor ')
      .replace(/\bDra\.?\s/gi, 'doutora ')
      .replace(/[—–]/g, ', ')
      .replace(/\s*\/\s*/g, ' e ')
      .replace(/[()[\]{}]/g, ' ')
      .replace(/\s*[:;]\s*/g, ', ')
      .replace(/\s*,\s*,+/g, ',')
      .replace(/\s+([,.])/g, '$1')
  );

// Vozes portuguesas que soam mais naturais e suaves, por ordem de preferência
const VOZES_PREFERIDAS = [
  'natural', 'neural', 'google', 'luciana', 'francisca', 'fernanda',
  'helena', 'luana', 'thalita', 'camila', 'joana', 'maria', 'vitoria', 'vitória',
];

const pontuarVoz = (voz) => {
  const nome = `${voz.name || ''} ${voz.voiceURI || ''}`.toLowerCase();
  let pontos = /pt[-_]br/i.test(voz.lang || '') ? 5 : 0;
  VOZES_PREFERIDAS.forEach((chave, indice) => {
    if (nome.includes(chave)) pontos += VOZES_PREFERIDAS.length - indice;
  });
  return pontos;
};

const escolherVoz = () => {
  if (!suportaFalaApi) return null;
  const vozes = window.speechSynthesis.getVoices() || [];
  const portuguesas = vozes.filter((voz) => /^pt/i.test(voz.lang));
  if (!portuguesas.length) return null;
  const brasileiras = portuguesas.filter((voz) => /pt[-_]br/i.test(voz.lang));
  const lista = brasileiras.length ? brasileiras : portuguesas;
  return [...lista].sort((a, b) => pontuarVoz(b) - pontuarVoz(a))[0];
};

// A voz fala apenas o resumo principal: as duas primeiras frases
const limitarResumo = (texto) => {
  const frases = texto.split('. ').filter((frase) => frase.trim());
  if (frases.length <= 2) return texto;
  return `${frases.slice(0, 2).join('. ')}.`;
};

// Converte a resposta (HTML ou markdown) em texto simples, ignorando tabelas e detalhes
export const textoParaFala = (conteudo = '') => {
  const bruto = decodificar(String(conteudo || ''));
  if (!bruto.trim()) return '';

  const semMarkdown = bruto.replace(/[*_`#>]/g, ' ');

  if (!/<[a-z][\s\S]*>/i.test(semMarkdown) || typeof DOMParser === 'undefined') {
    return limitarResumo(naturalizar(semLinhasDeTabela(semMarkdown).replace(/\|/g, ' ')));
  }

  const documento = new DOMParser().parseFromString(semMarkdown, 'text/html');
  const partes = [];
  const quebra = ['. '];

  const visitar = (no) => {
    if (no.nodeType === 3) {
      const texto = semLinhasDeTabela(no.textContent || '').replace(/\|/g, ' ');
      if (encurtar(texto)) partes.push(texto);
      return;
    }
    if (no.nodeType !== 1) return;

    const tag = no.tagName.toLowerCase();

    // Tabelas e listas de detalhes não são lidas: fica só o resumo em texto
    if (['table', 'ul', 'ol'].includes(tag)) return;

    if (['p', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'div', 'ul', 'ol', 'blockquote'].includes(tag)) {
      partes.push(...quebra);
    }

    [...no.childNodes].forEach(visitar);

    if (['p', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'div', 'ul', 'ol', 'blockquote', 'br'].includes(tag)) {
      partes.push(...quebra);
    }
  };

  visitar(documento.body);

  return limitarResumo(naturalizar(partes.join(' ').replace(/\s*\.\s*\.+/g, '.')));
};

export default function useVoz() {
  const [ouvindo, setOuvindo] = useState(false);
  const [falando, setFalando] = useState(false);
  const reconhecimentoRef = useRef(null);
  const aoTranscreverRef = useRef(null);
  const falaAtualRef = useRef(0);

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
    falaAtualRef.current += 1;
    window.speechSynthesis.cancel();
    setFalando(false);
  };

  // Uma única locução: ritmo, tom e volume constantes do início ao fim (sem ir a descer)
  const falar = (conteudo) => {
    const texto = textoParaFala(conteudo);
    if (!suportaFalaApi || !texto) return;
    window.speechSynthesis.cancel();
    falaAtualRef.current += 1;
    const voz = escolherVoz();
    const fala = new SpeechSynthesisUtterance(texto);
    fala.lang = 'pt-BR';
    fala.rate = 0.9;
    fala.pitch = 1;
    fala.volume = 1;
    if (voz) fala.voice = voz;
    fala.onend = () => setFalando(false);
    fala.onerror = () => setFalando(false);
    setFalando(true);
    window.speechSynthesis.speak(fala);
  };

  // As vozes do browser chegam de forma assíncrona; força o carregamento da lista
  useEffect(() => {
    if (!suportaFalaApi) return undefined;
    const carregar = () => window.speechSynthesis.getVoices();
    carregar();
    window.speechSynthesis.addEventListener?.('voiceschanged', carregar);
    return () => window.speechSynthesis.removeEventListener?.('voiceschanged', carregar);
  }, []);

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