import { normalizarNome } from '@/lib/shiftFilters';

// Rótulos equivalentes do mesmo turno contam como a mesma categoria:
// "Diurno", "DIURNO MANHÃ", "DIURNO TARDE" e "PARCIAL" são todos diurnos.
// A duração continua a vir do campo `period`.
export const chaveDoTipoPlantao = (valor) => {
  const tipo = normalizarNome(valor);
  if (!tipo) return '';
  if (tipo.includes('AMBULATORIO')) return tipo.includes('CONVENIO') ? 'AMBULATORIO CONVENIO' : 'AMBULATORIO SUS';
  if (tipo.includes('CIRURGIA')) return 'CIRURGIA';
  if (tipo.includes('CONSULTA')) return 'CONSULTAS';
  if (tipo.includes('RETAGUARDA')) return 'RETAGUARDA';
  if (tipo.includes('COORDENADOR')) return 'COORDENADOR';
  if (tipo.includes('PROFESSOR')) return 'PROFESSOR';
  if (tipo.includes('24')) return '24H';
  if (tipo.includes('NOTURN') || tipo.includes('NOITE')) return 'NOTURNO';
  if (tipo.includes('DIURN') || tipo.includes('MANHA') || tipo.includes('TARDE') || tipo.includes('PARCIAL')) return 'DIURNO';
  return tipo;
};