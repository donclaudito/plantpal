import { money, twelveHourWeight } from './shiftPricing.ts';

const empty = () => ({
  plantoes: 0, registrosPlantoes: 0, plantoes6h: 0, plantoes12h: 0,
  consultas: 0, ambulatorios: 0, cirurgias: 0, horasConsultas: 0,
  valorPlantoes: 0, valorConsultas: 0, valorAmbulatorios: 0, valorCirurgias: 0,
  valorBruto: 0, valorDescontos: 0, valorLiquido: 0,
});

// Mesmos valores líquidos de Finanças; apenas a contagem dos plantões
// é convertida em unidades de 12h. As outras categorias não são convertidas.
export function monthlyFinancialReport(summary = [], selectedMonth = '') {
  const months = new Map();
  for (const item of summary) {
    const monthKey = item.monthKey || selectedMonth;
    if (!monthKey) continue;
    if (!months.has(monthKey)) months.set(monthKey, { mes: monthKey, ...empty() });
    const row = months.get(monthKey);
    row.valorBruto += Number(item.grossValue) || 0;
    row.valorDescontos += Number(item.discountValue) || 0;
    row.valorLiquido += Number(item.netValue) || 0;
    const quantity = Number(item.quantity) || 0;
    const netValue = Number(item.netValue) || 0;
    if (item.period === 'cirurgias') {
      row.cirurgias += quantity;
      row.valorCirurgias += netValue;
    } else if (item.shiftType === 'CONSULTAS') {
      row.consultas += quantity;
      row.valorConsultas += netValue;
    } else if (['AMBULATORIO SUS', 'AMBULATORIO CONVENIO'].includes(item.shiftType)) {
      row.ambulatorios += quantity;
      row.valorAmbulatorios += netValue;
    } else {
      row.registrosPlantoes += quantity;
      row.plantoes += quantity * twelveHourWeight(item.period);
      if (item.period === '6h') row.plantoes6h += quantity;
      if (item.period === '12h') row.plantoes12h += quantity;
      row.valorPlantoes += netValue;
    }
  }
  const fields = Object.keys(empty());
  const rows = Array.from(months.values()).map(row => {
    for (const field of fields) row[field] = money(row[field]);
    return row;
  }).sort((a, b) => b.mes.localeCompare(a.mes));
  const totais = empty();
  for (const row of rows) {
    for (const field of fields) totais[field] = money(totais[field] + row[field]);
  }
  return {
    rows,
    totais,
    totalGeral: totais.valorLiquido,
  };
}