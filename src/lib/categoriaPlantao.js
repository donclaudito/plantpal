import { normalizarNome, normalizarHospital } from '@/lib/shiftFilters';
import { chaveDoTipoPlantao } from '@/lib/tipoPlantao';

// Categoria de cada plantão, decidida pelo período e pelo tipo registados:
// um período de consultas é sempre consultas, seja qual for o tipo escrito,
// exceto quando é feito numa unidade de ambulatório (contado à parte);
// cirurgia e ambulatório vêm do tipo já normalizado.
export const categoriaDoPlantao = (shift) => {
  const tipo = chaveDoTipoPlantao(shift?.shift_type);
  const periodo = normalizarNome(shift?.period);
  if (tipo === 'AMBULATORIO SUS' || tipo === 'AMBULATORIO CONVENIO') return 'ambulatorios';
  if (periodo === 'CONSULTAS' || tipo === 'CONSULTAS') {
    return normalizarHospital(shift?.hospital).includes('AMBULATORIO') ? 'ambulatorios' : 'consultas';
  }
  if (tipo === 'CIRURGIA') return 'cirurgias';
  return 'plantoes';
};

export const CATEGORIAS_CONTAGEM = [
  { chave: 'plantoes', rotulo: 'Plantões' },
  { chave: 'consultas', rotulo: 'Consultas' },
  { chave: 'ambulatorios', rotulo: 'Ambulatórios' },
];