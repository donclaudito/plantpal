import { normalizarNome } from '@/lib/shiftFilters';

// Rótulos equivalentes do mesmo turno contam como a mesma categoria:
// "Diurno", "6H MANHÃ", "6H TARDE" e "PARCIAL" são todos diurnos.
// A duração continua a vir do campo `period`.

// Turnos de 6 horas: manhã e tarde. O período destes tipos é sempre 6h.
export const tipoSeisHoras = (valor) => {
  const tipo = normalizarNome(valor);
  if (!tipo) return false;
  if (tipo.includes('6H') && (tipo.includes('MANHA') || tipo.includes('TARDE'))) return true;
  return tipo === 'DIURNO MANHA' || tipo === 'DIURNO TARDE';
};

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