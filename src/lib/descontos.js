export const moeda = (valor) =>
  valor === null || valor === undefined || Number.isNaN(Number(valor))
    ? 'não informado'
    : Number(valor).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const CATEGORIAS = {
  tributo: { rotulo: 'Tributo', classe: 'bg-amber-100 text-amber-700' },
  outro: { rotulo: 'Outro desconto', classe: 'bg-slate-100 text-slate-700' },
  nao_informado: { rotulo: 'Não identificado', classe: 'bg-red-100 text-red-700' },
};

export const ORIGENS = {
  plantao: 'Plantão',
  procedimento: 'Procedimento',
  deposito: 'Depósito',
};

export const rotuloData = (item) => {
  const iso = String(item.data || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
  const mes = String(item.competencia || '').match(/^(\d{4})-(\d{2})$/);
  return mes ? `${mes[2]}/${mes[1]}` : 'não informado';
};

export const rotuloTipo = (desconto) => {
  if (desconto.tipo === 'percentual') return `${desconto.valorConfig}%`;
  if (desconto.tipo === 'valor_fixo') return 'valor fixo';
  return 'não informado';
};