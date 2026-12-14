import { normalizarNome } from '@/lib/shiftFilters';

// Categoria de cada plantão, decidida pelo período e pelo tipo registados:
// cirurgia pelo tipo, ambulatório pelo tipo, consultas pelo período.
export const categoriaDoPlantao = (shift) => {
  const tipo = normalizarNome(shift?.shift_type);
  const periodo = normalizarNome(shift?.period);
  if (tipo.includes('CIRURGIA')) return 'cirurgias';
  if (tipo.includes('AMBULATORIO')) return 'ambulatorios';
  if (periodo === 'CONSULTAS' || tipo === 'CONSULTAS') return 'consultas';
  return 'plantoes';
};

export const CATEGORIAS_CONTAGEM = [
  { chave: 'plantoes', rotulo: 'Plantões' },
  { chave: 'consultas', rotulo: 'Consultas' },
  { chave: 'ambulatorios', rotulo: 'Ambulatórios' },
];