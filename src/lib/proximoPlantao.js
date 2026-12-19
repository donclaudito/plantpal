import { normalizarHospital } from '@/lib/shiftFilters';

const ORDEM_TURNO = {
  '6H MANHA': 0,
  '6H TARDE': 1,
  'DIURNO MANHA': 0,
  'DIURNO TARDE': 1,
  'DIURNO': 1,
  'NOTURNO': 2,
  '24H': 0,
};

const dataIso = (valor) => {
  const texto = String(valor || '');
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(texto);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const br = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(texto);
  if (br) return `${br[3]}-${br[2]}-${br[1]}`;
  return texto;
};

export const ordemDoTurno = (shift = {}) => {
  const chave = String(shift.shift_type || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();
  return ORDEM_TURNO[chave] ?? 1;
};

// Plantão seguinte no mesmo hospital, para a passagem de plantão.
export function proximoPlantao(shifts = [], atual) {
  const dataAtual = dataIso(atual?.date);
  if (!dataAtual) return null;

  const ordemAtual = ordemDoTurno(atual);
  const hospitalAtual = normalizarHospital(atual.hospital);

  const proximo = shifts
    .map((s) => ({ ...s, date: dataIso(s.date) }))
    .filter((s) => s.id !== atual.id && s.date && s.status !== 'Cancelado')
    .filter((s) => !hospitalAtual || normalizarHospital(s.hospital) === hospitalAtual)
    .filter((s) => s.date > dataAtual || (s.date === dataAtual && ordemDoTurno(s) > ordemAtual))
    .sort((a, b) => a.date.localeCompare(b.date) || ordemDoTurno(a) - ordemDoTurno(b));

  return proximo[0] || null;
}