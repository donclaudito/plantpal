import React from 'react';

const brl = (value) => Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export default function CelulasAmbulatorioSus({ row }) {
  const rates = row.valoresConsultaAmbulatorioSus || [];
  return (
    <>
      <td className="px-4 py-4 text-right text-sm text-foreground">
        <span className="font-bold">{row.consultasAtendidasSus || 0}</span>
        <p className="mt-1 whitespace-nowrap text-xs text-muted-foreground">{row.ambulatoriosSus || 0} registros</p>
      </td>
      <td className="px-4 py-4 text-right text-sm text-foreground">
        <p className="whitespace-nowrap font-bold">Bruto: {brl(row.valorBrutoAmbulatoriosSus)}</p>
        {rates.length === 1 && <p className="mt-1 whitespace-nowrap text-xs text-muted-foreground">{row.consultasAtendidasSus || 0} × {brl(rates[0])}</p>}
        <p className="mt-1 whitespace-nowrap text-xs text-muted-foreground">Líquido: {brl(row.valorAmbulatoriosSus)}</p>
      </td>
    </>
  );
}