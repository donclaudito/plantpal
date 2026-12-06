import { useEffect, useRef, useState } from 'react';

const ReconhecimentoApi =
  typeof window !== 'undefined'
    ? window.SpeechRecognition || window.webkitSpeechRecognition
    : null;

const suportaFalaApi = typeof window !== 'undefined' && 'speechSynthesis' in window;

// Converte a resposta (HTML ou markdown) em texto simples para ser lido em voz alta
export const textoParaFala = (conteudo = '') =>
  String(conteudo)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/[*_`#>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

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