// Horas de um plantão a partir do campo `period` (1h, 2h, ... 12h, 24h).
// Períodos sem duração em horas (consultas, retaguarda, ...) contam como 12h.
const HORAS_POR_PERIODO = { '1h': 1, '2h': 2, '3h': 3, '4h': 4, '5h': 5, '6h': 6, '12h': 12, '24h': 24 };

export const horasDoPlantao = (period) => {
  const chave = String(period || '12h').trim().toLowerCase();
  return HORAS_POR_PERIODO[chave] ?? 12;
};

// Total de horas convertido em plantões de 12h (6h = 0,5 plantão).
export const equivalenteDozeHoras = (shifts = []) => {
  const horas = shifts.reduce((total, shift) => total + horasDoPlantao(shift.period), 0);
  const equivalente = Math.round((horas / 12) * 100) / 100;
  return { horas, equivalente };
};

export const formatarHoras = (valor) =>
  Number.isInteger(valor) ? String(valor) : valor.toFixed(2).replace(/0+$/, '').replace(/\.$/, '').replace('.', ',');

// Resumo por período: "3× 6h + 10× 12h = 138h"
export const detalharHoras = (shifts = []) => {
  const porPeriodo = new Map();
  shifts.forEach((shift) => {
    const period = String(shift.period || '12h');
    const horas = horasDoPlantao(period);
    const atual = porPeriodo.get(period) || { period, horasUnitarias: horas, quantidade: 0 };
    atual.quantidade += 1;
    porPeriodo.set(period, atual);
  });
  return [...porPeriodo.values()].sort((a, b) => a.horasUnitarias - b.horasUnitarias);
};