import { money, twelveHourWeight, hospitalKey } from './shiftPricing.ts';

// Cálculo único do financeiro: a mesma classificação e as mesmas somas
// alimentam o painel de Finanças e o Relatório, para que os totais batam.
// Os ambulatórios são contados à parte das consultas e separados por unidade
// (SUS e Convênio); `ambulatorios` continua a ser a soma das duas.
export const financialCategory = (item) => {
  const period = String(item?.period || '').trim().toLowerCase();
  const shiftType = String(item?.shiftType || '').trim().toUpperCase();
  if (period === 'cirurgias' || shiftType === 'CIRURGIA') return 'cirurgias';
  const consultas = period === 'consultas' || shiftType === 'CONSULTAS';
  const unidade = shiftType.includes('AMBULATORIO')
    ? shiftType
    : consultas ? hospitalKey(item?.hospitalName || '') : '';
  if (unidade.includes('AMBULATORIO')) return unidade.includes('CONVENIO') ? 'ambulatoriosConvenio' : 'ambulatoriosSus';
  return consultas ? 'consultas' : 'plantoes';
};

const AMBULATORIOS = ['ambulatoriosSus', 'ambulatoriosConvenio'];

export const emptyFinancialTotals = () => ({
  registrosPlantoes: 0,
  plantoesEquivalentes12h: 0,
  plantoes6h: 0,
  plantoes12h: 0,
  consultas: 0,
  ambulatorios: 0,
  ambulatoriosSus: 0,
  consultasAtendidasSus: 0,
  valorBrutoAmbulatoriosSus: 0,
  valorDescontosAmbulatoriosSus: 0,
  ambulatoriosConvenio: 0,
  consultasAtendidasConvenio: 0,
  valorBrutoAmbulatoriosConvenio: 0,
  valorDescontosAmbulatoriosConvenio: 0,
  cirurgias: 0,
  valorPlantoes: 0,
  valorConsultas: 0,
  valorAmbulatorios: 0,
  valorAmbulatoriosSus: 0,
  valorAmbulatoriosConvenio: 0,
  valorCirurgias: 0,
  grossValue: 0,
  discountValue: 0,
  netValue: 0,
});

export const addFinancialItem = (totals, item) => {
  const quantity = Number(item.quantity) || 0;
  const net = Number(item.netValue) || 0;
  const category = financialCategory(item);
  if (category === 'plantoes') {
    totals.registrosPlantoes += quantity;
    totals.plantoesEquivalentes12h += quantity * twelveHourWeight(item.period);
    if (String(item.period || '').trim().toLowerCase() === '6h') totals.plantoes6h += quantity;
    if (String(item.period || '').trim().toLowerCase() === '12h') totals.plantoes12h += quantity;
    totals.valorPlantoes += net;
  } else {
    totals[category] += quantity;
    totals[`valor${category.charAt(0).toUpperCase()}${category.slice(1)}`] += net;
    if (AMBULATORIOS.includes(category)) {
      totals.ambulatorios += quantity;
      totals.valorAmbulatorios += net;
    }
  }
  if (AMBULATORIOS.includes(category)) {
    const sufixo = category === 'ambulatoriosSus' ? 'Sus' : 'Convenio';
    totals[`consultasAtendidas${sufixo}`] += Number(item.consultationsQuantity) || 0;
    totals[`valorBrutoAmbulatorios${sufixo}`] += Number(item.grossValue) || 0;
    totals[`valorDescontosAmbulatorios${sufixo}`] += Number(item.discountValue) || 0;
  }
  totals.grossValue += Number(item.grossValue) || 0;
  totals.discountValue += Number(item.discountValue) || 0;
  totals.netValue += net;
  return totals;
};

export const roundFinancialTotals = (totals) => {
  const rounded = {};
  for (const [field, value] of Object.entries(totals)) rounded[field] = money(value);
  return rounded;
};

export function financialTotals(summary = []) {
  const totals = summary.reduce((acc, item) => addFinancialItem(acc, item), emptyFinancialTotals());
  return roundFinancialTotals(totals);
}