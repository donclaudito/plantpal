import { money } from './shiftPricing.ts';
import { addFinancialItem, emptyFinancialTotals, financialTotals, roundFinancialTotals } from './financialTotals.ts';

// Mesmo cálculo de Finanças: cada mês usa a função única e só muda a
// apresentação (plantões em equivalentes de 12h, 6h = 0,5).
const rowFromTotals = (mes, totals) => {
  const values = roundFinancialTotals(totals);
  return {
    mes,
    plantoes: values.plantoesEquivalentes12h,
    registrosPlantoes: values.registrosPlantoes,
    plantoes6h: values.plantoes6h,
    plantoes12h: values.plantoes12h,
    consultas: values.consultas,
    ambulatorios: values.ambulatorios,
    ambulatoriosSus: values.ambulatoriosSus,
    ambulatoriosConvenio: values.ambulatoriosConvenio,
    cirurgias: values.cirurgias,
    horasConsultas: 0,
    valorPlantoes: values.valorPlantoes,
    valorConsultas: values.valorConsultas,
    valorAmbulatorios: values.valorAmbulatorios,
    valorAmbulatoriosSus: values.valorAmbulatoriosSus,
    valorAmbulatoriosConvenio: values.valorAmbulatoriosConvenio,
    valorCirurgias: values.valorCirurgias,
    valorBruto: values.grossValue,
    valorDescontos: values.discountValue,
    valorLiquido: values.netValue,
  };
};

export function monthlyFinancialReport(summary = [], selectedMonth = '') {
  const months = new Map();
  for (const item of summary) {
    const monthKey = item.monthKey || selectedMonth;
    if (!monthKey) continue;
    if (!months.has(monthKey)) months.set(monthKey, emptyFinancialTotals());
    addFinancialItem(months.get(monthKey), item);
  }
  const rows = Array.from(months, ([mes, totals]) => rowFromTotals(mes, totals))
    .sort((a, b) => b.mes.localeCompare(a.mes));
  const totais = rowFromTotals('', financialTotals(summary));
  return {
    rows,
    totais,
    totalGeral: money(totais.valorLiquido),
  };
}