// Resumo mensal a partir do mesmo cálculo usado na página Finanças
// (getShiftFinance com todos os meses), para que os valores coincidam.
const centavos = (valor) => Math.round((Number(valor) || 0) * 100) / 100;

const vazio = () => ({
  plantoes: 0,
  consultas: 0,
  ambulatorios: 0,
  cirurgias: 0,
  horasConsultas: 0,
  valorPlantoes: 0,
  valorConsultas: 0,
  valorAmbulatorios: 0,
  valorCirurgias: 0,
});

const AMBULATORIOS = ['AMBULATORIO SUS', 'AMBULATORIO CONVENIO'];

export const resumirDoFinanceiro = (summary = []) => {
  const mapa = new Map();

  const linha = (mes) => {
    if (!mapa.has(mes)) mapa.set(mes, { mes, ...vazio() });
    return mapa.get(mes);
  };

  summary.forEach((item) => {
    if (!item.monthKey) return;
    const row = linha(item.monthKey);
    const quantidade = Number(item.quantity) || 0;
    const liquido = Number(item.netValue) || 0;

    if (item.period === 'cirurgias') {
      row.cirurgias += quantidade;
      row.valorCirurgias += liquido;
      return;
    }

    if (item.shiftType === 'CONSULTAS') {
      row.consultas += quantidade;
      row.valorConsultas += liquido;
      return;
    }

    if (AMBULATORIOS.includes(item.shiftType)) {
      row.ambulatorios += quantidade;
      row.valorAmbulatorios += liquido;
      return;
    }

    row.plantoes += quantidade;
    row.valorPlantoes += liquido;
  });

  const rows = Array.from(mapa.values())
    .map((row) => ({
      ...row,
      valorPlantoes: centavos(row.valorPlantoes),
      valorConsultas: centavos(row.valorConsultas),
      valorAmbulatorios: centavos(row.valorAmbulatorios),
      valorCirurgias: centavos(row.valorCirurgias),
    }))
    .sort((a, b) => b.mes.localeCompare(a.mes));

  const totais = rows.reduce(
    (acc, row) => ({
      plantoes: acc.plantoes + row.plantoes,
      consultas: acc.consultas + row.consultas,
      ambulatorios: acc.ambulatorios + row.ambulatorios,
      cirurgias: acc.cirurgias + row.cirurgias,
      horasConsultas: acc.horasConsultas + row.horasConsultas,
      valorPlantoes: centavos(acc.valorPlantoes + row.valorPlantoes),
      valorConsultas: centavos(acc.valorConsultas + row.valorConsultas),
      valorAmbulatorios: centavos(acc.valorAmbulatorios + row.valorAmbulatorios),
      valorCirurgias: centavos(acc.valorCirurgias + row.valorCirurgias),
    }),
    vazio()
  );

  // Total igual ao líquido da página Finanças: plantões + consultas + ambulatórios + cirurgias.
  return {
    rows,
    totais,
    totalGeral: centavos(
      totais.valorPlantoes + totais.valorConsultas + totais.valorAmbulatorios + totais.valorCirurgias
    ),
  };
};