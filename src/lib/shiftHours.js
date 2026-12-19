// Horas reais de cada registo: primeiro pelo período (1h..24h) e, quando o
// período não tem duração própria (consultas, retaguarda, ...), pelo rótulo do tipo.
const HORAS_POR_PERIODO = { '1h': 1, '2h': 2, '3h': 3, '4h': 4, '5h': 5, '6h': 6, '12h': 12, '24h': 24 };

const semAcentos = (valor) =>
  String(valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();

// "6H MANHÃ" e "DIURNO TARDE" valem 6h; "ESPECIAL(DAS10 AS 22)" vale as horas da faixa.
export const horasDoRotulo = (rotulo) => {
  const nome = semAcentos(rotulo);
  const faixa = /DAS\s*(\d{1,2})\s*H?\s*A(?:S)?\s*(\d{1,2})/.exec(nome);
  if (faixa) {
    const horas = (Number(faixa[2]) - Number(faixa[1]) + 24) % 24;
    if (horas > 0) return horas;
  }
  if (/\b6\s*H\b|MANHA|TARDE/.test(nome)) return 6;
  return null;
};

export const horasDoPlantao = (period) => {
  const chave = String(period || '12h').trim().toLowerCase();
  return HORAS_POR_PERIODO[chave] ?? 12;
};

// Horas de um registo completo (plantão ou consulta), sem assumir 12h à força.
export const horasDoRegisto = (registo) => {
  const chave = String(registo?.period || '').trim().toLowerCase();
  if (HORAS_POR_PERIODO[chave]) return HORAS_POR_PERIODO[chave];
  return horasDoRotulo(registo?.shift_type) ?? 12;
};

// Total de horas convertido em plantões de 12h (6h = 0,5 plantão).
export const equivalenteDozeHoras = (shifts = []) => {
  const horas = shifts.reduce((total, shift) => total + horasDoRegisto(shift), 0);
  const equivalente = Math.round((horas / 12) * 100) / 100;
  return { horas, equivalente };
};

export const formatarHoras = (valor) =>
  Number.isInteger(valor) ? String(valor) : valor.toFixed(2).replace(/0+$/, '').replace(/\.$/, '').replace('.', ',');

// Resumo por duração: "6× 6h = 36h + 2× 12h = 24h"
export const detalharHoras = (shifts = []) => {
  const porDuracao = new Map();
  shifts.forEach((shift) => {
    const horas = horasDoRegisto(shift);
    const atual = porDuracao.get(horas) || { horasUnitarias: horas, quantidade: 0 };
    atual.quantidade += 1;
    porDuracao.set(horas, atual);
  });
  return [...porDuracao.values()].sort((a, b) => a.horasUnitarias - b.horasUnitarias);
};