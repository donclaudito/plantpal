import { normalizarNome } from '@/lib/shiftFilters';
import { chaveDoTipoPlantao } from '@/lib/tipoPlantao';

// Categoria de cada plantão, decidida pelo período e pelo tipo registados:
// um período de consultas é sempre consultas, seja qual for o tipo escrito;
// cirurgia e ambulatório vêm do tipo já normalizado.
export const categoriaDoPlantao = (shift) => {
  const tipo = chaveDoTipoPlantao(shift?.shift_type);
  const periodo = normalizarNome(shift?.period);
  if (periodo === 'CONSULTAS' || tipo === 'CONSULTAS') return 'consultas';
  if (tipo === 'CIRURGIA') return 'cirurgias';
  if (tipo === 'AMBULATORIO SUS' || tipo === 'AMBULATORIO CONVENIO') return 'ambulatorios';
  return 'plantoes';
};

export const CATEGORIAS_CONTAGEM = [
  { chave: 'plantoes', rotulo: 'Plantões' },
  { chave: 'consultas', rotulo: 'Consultas' },
  { chave: 'ambulatorios', rotulo: 'Ambulatórios' },
];