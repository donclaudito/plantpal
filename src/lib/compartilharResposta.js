import extrairTextoFalado from '@/lib/extrairTextoFalado';

export const NOME_ASSISTENTE = 'Assistente de escalas';

// Mantém os endereços visíveis ao passar o conteúdo para texto simples.
const preservarLinks = (conteudo = '') =>
  String(conteudo)
    .replace(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, '$2 ($1)')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '$1 ($2)');

export const textoDaResposta = (conteudo = '') =>
  extrairTextoFalado(preservarLinks(conteudo)).trim();

export const mensagemPartilha = (conteudo = '') => {
  const texto = textoDaResposta(conteudo);
  if (!texto) return '';
  return `${texto}\n\n— ${NOME_ASSISTENTE}`;
};

// Devolve 'partilhado', 'cancelado' ou 'copiado'. Nunca envia sozinho:
// a folha nativa só aparece depois do toque e a pessoa confirma o envio.
export default async function compartilharResposta(conteudo = '') {
  const texto = mensagemPartilha(conteudo);
  if (!texto) return 'copiado';

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: NOME_ASSISTENTE, text: texto });
      return 'partilhado';
    } catch (e) {
      if (e?.name === 'AbortError') return 'cancelado';
    }
  }

  if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
    throw new Error('Este dispositivo não permite compartilhar nem copiar.');
  }
  await navigator.clipboard.writeText(texto);
  return 'copiado';
}