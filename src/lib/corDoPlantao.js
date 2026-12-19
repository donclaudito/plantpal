import { normalizarNome } from '@/lib/shiftFilters';

// Cada tipo de plantão tem sempre a mesma cor na agenda, seja qual for o dia,
// o hospital ou o estado de pagamento do registo.
const CORES = {
  ambulatorioSus: { bg: 'bg-sky-200 dark:bg-sky-700/40', border: 'border-sky-500 dark:border-sky-400' },
  ambulatorioConvenio: { bg: 'bg-violet-200 dark:bg-violet-700/40', border: 'border-violet-500 dark:border-violet-400' },
  consultas: { bg: 'bg-emerald-200 dark:bg-emerald-700/40', border: 'border-emerald-500 dark:border-emerald-400' },
  cirurgia: { bg: 'bg-rose-200 dark:bg-rose-700/40', border: 'border-rose-500 dark:border-rose-400' },
  retaguarda: { bg: 'bg-slate-200 dark:bg-slate-600/40', border: 'border-slate-400 dark:border-slate-500' },
  coordenacao: { bg: 'bg-indigo-200 dark:bg-indigo-700/40', border: 'border-indigo-500 dark:border-indigo-400' },
  vinteQuatroHoras: { bg: 'bg-purple-200 dark:bg-purple-700/40', border: 'border-purple-500 dark:border-purple-400' },
  noturno: { bg: 'bg-blue-200 dark:bg-blue-700/40', border: 'border-blue-500 dark:border-blue-400' },
  seisHorasManha: { bg: 'bg-teal-200 dark:bg-teal-700/40', border: 'border-teal-500 dark:border-teal-400' },
  seisHorasTarde: { bg: 'bg-orange-200 dark:bg-orange-600/40', border: 'border-orange-500 dark:border-orange-400' },
  // Diurno de 6h tem cor própria, para não se confundir com o diurno de 12h.
  diurnoSeisHoras: { bg: 'bg-lime-200 dark:bg-lime-700/40', border: 'border-lime-600 dark:border-lime-400' },
  diurno: { bg: 'bg-yellow-200 dark:bg-yellow-600/40', border: 'border-yellow-500 dark:border-yellow-400' },
  padrao: { bg: 'bg-slate-200 dark:bg-slate-600/40', border: 'border-slate-400 dark:border-slate-500' },
};

// Consultas seguem a unidade onde são feitas: Ambulatório SUS fica em azul e
// convênio em violeta, tal como os restantes cartões de ambulatório.
const corDaUnidade = (hospital) => {
  const unidade = normalizarNome(hospital);
  if (unidade.includes('CONVENIO')) return 'ambulatorioConvenio';
  if (unidade.includes('AMBUL') || unidade.includes('SUS')) return 'ambulatorioSus';
  return 'consultas';
};

const tipoDeCor = (shift) => {
  const tipo = normalizarNome(shift?.shift_type);
  const periodo = normalizarNome(shift?.period);

  if (tipo.includes('AMBULATORIO')) {
    return tipo.includes('CONVENIO') ? 'ambulatorioConvenio' : 'ambulatorioSus';
  }
  if (tipo.includes('CIRURGIA')) return 'cirurgia';
  if (tipo.includes('CONSULTA') || periodo === 'CONSULTAS') return corDaUnidade(shift?.hospital);
  if (tipo.includes('RETAGUARDA') || periodo === 'RETAGUARDA') return 'retaguarda';
  if (tipo.includes('COORDENADOR') || tipo.includes('PROFESSOR')) return 'coordenacao';
  if (tipo.includes('24') || periodo === '24H') return 'vinteQuatroHoras';
  if (tipo.includes('NOTURN') || tipo.includes('NOITE')) return 'noturno';
  if (tipo.includes('TARDE')) return 'seisHorasTarde';
  if (tipo.includes('MANHA')) return 'seisHorasManha';
  if (tipo.includes('DIURN') || tipo.includes('PARCIAL')) {
    return periodo === '6H' ? 'diurnoSeisHoras' : 'diurno';
  }
  return 'padrao';
};

export const corDoPlantao = (shift) => CORES[tipoDeCor(shift)] || CORES.padrao;