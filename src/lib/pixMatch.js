const normalize = (value) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();

export function tokensOf(value) {
  return normalize(value).split(/[^A-Z0-9]+/).filter((token) => token.length > 2);
}

// Procura nomes de hospital dentro do texto do comprovante (pagador/recebedor),
// palavra por palavra. Devolve os candidatos ordenados por número de palavras em
// comum, para quem chama decidir se a correspondência é inequívoca.
export function hospitalCandidates(hospitals, texto) {
  const words = tokensOf(texto);
  if (!words.length) return [];
  return (hospitals || [])
    .map((hospital) => {
      const tokens = tokensOf(hospital.name);
      const hits = tokens.filter((token) => words.includes(token)).length;
      return { hospital, hits, cobertura: tokens.length ? hits / tokens.length : 0 };
    })
    .filter((item) => item.hits > 0)
    .sort((a, b) => b.hits - a.hits || b.cobertura - a.cobertura);
}

export function bestMatchName(candidates, nameKey, haystack) {
  const text = normalize(haystack);
  if (!text) return null;
  let best = null;
  let bestScore = 0;
  candidates.forEach((candidate) => {
    const tokens = normalize(candidate[nameKey]).split(/\s+/).filter((token) => token.length > 2);
    if (!tokens.length) return;
    const score = tokens.filter((token) => text.includes(token)).length / tokens.length;
    if (score > bestScore) {
      bestScore = score;
      best = candidate;
    }
  });
  return bestScore >= 0.5 ? best : null;
}

export function toIsoDate(value) {
  const raw = String(value || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  const br = raw.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (br) return `${br[3]}-${br[2].padStart(2, '0')}-${br[1].padStart(2, '0')}`;
  return '';
}

export function monthFromDate(value) {
  const iso = toIsoDate(value);
  return iso ? iso.slice(0, 7) : '';
}