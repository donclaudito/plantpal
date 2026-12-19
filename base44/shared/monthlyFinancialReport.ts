import { addFinancialItem, emptyFinancialTotals, financialCategory, financialTotals, roundFinancialTotals } from './financialTotals.ts';

// Mesmo cálculo de Finanças: cada mês usa a função única e só muda a
// apresentação (plantões em equivalentes de 12h, 6h = 0,5).
const rowFromTotals = (mes, totals, unitValues = {}) => {
  const values = roundFinancialTotals(totals);
  const ordenar = (rates) => [...(rates || [])].sort((a, b) => a - b);
  return {
    mes,
    plantoes: values.plantoesEquivalentes12h,
    registrosPlantoes: values.registrosPlantoes,
    plantoes6h: values.plantoes6h,
    plantoes12h: values.plantoes12h,
    consultas: values.consultas,
    ambulatorios: values.ambulatorios,
    ambulatoriosSus: values.ambulatoriosSus,
    consultasAtendidasSus: values.consultasAtendidasSus,
    valorBrutoAmbulatoriosSus: values.valorBrutoAmbulatoriosSus,
    valorDescontosAmbulatoriosSus: values.valorDescontosAmbulatoriosSus,
    valoresConsultaAmbulatorioSus: ordenar(unitValues.sus),
    ambulatoriosConvenio: values.ambulatoriosConvenio,
    consultasAtendidasConvenio: values.consultasAtendidasConvenio,
    valorBrutoAmbulatoriosConvenio: values.valorBrutoAmbulatoriosConvenio,
    valorDescontosAmbulatoriosConvenio: values.valorDescontosAmbulatoriosConvenio,
    valoresConsultaAmbulatorioConvenio: ordenar(unitValues.convenio),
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
  const months = new Map(), ratesByMonth = new Map();
  const allRates = { sus: new Set(), convenio: new Set() };
  const ratesOf = (monthKey) => {
    if (!ratesByMonth.has(monthKey)) ratesByMonth.set(monthKey, { sus: new Set(), convenio: new Set() });
    return ratesByMonth.get(monthKey);
  };
  for (const item of summary) {
    const monthKey = item.monthKey || selectedMonth;
    if (!monthKey) continue;
    if (!months.has(monthKey)) months.set(monthKey, emptyFinancialTotals());
    addFinancialItem(months.get(monthKey), item);
    const category = financialCategory(item);
    if (category === 'ambulatoriosSus' || category === 'ambulatoriosConvenio') {
      const tipo = category === 'ambulatoriosSus' ? 'sus' : 'convenio';
      const target = ratesOf(monthKey)[tipo];
      for (const rate of item.consultationUnitValues || []) {
        target.add(rate);
        allRates[tipo].add(rate);
      }
    }
  }
  const rows = Array.from(months, ([mes, totals]) => rowFromTotals(mes, totals, ratesByMonth.get(mes)))
    .sort((a, b) => b.mes.localeCompare(a.mes));
  const totais = rowFromTotals('', financialTotals(summary), allRates);
  return {
    rows,
    totais,
    totalGeral: Math.round((Number(totais.valorLiquido) || 0) * 100) / 100,
  };
}