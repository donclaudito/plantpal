import React from 'react';

const brl = (value) => Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export default function CelulasAmbulatorio({ row, tipo }) {
  const atendidas = row[`consultasAtendidas${tipo}`] || 0;
  const registros = row[`ambulatorios${tipo}`] || 0;
  const bruto = row[`valorBrutoAmbulatorios${tipo}`] || 0;
  const liquido = row[`valorAmbulatorios${tipo}`] || 0;
  const rates = row[`valoresConsultaAmbulatorio${tipo}`] || [];
  return (
    <>
      <td className="px-4 py-4 text-right text-sm text-foreground">
        <span className="font-bold">{atendidas}</span>
        <p className="mt-1 whitespace-nowrap text-xs text-muted-foreground">{registros} registros</p>
      </td>
      <td className="px-4 py-4 text-right text-sm text-foreground">
        <p className="whitespace-nowrap font-bold">Bruto: {brl(bruto)}</p>
        {rates.length === 1 && <p className="mt-1 whitespace-nowrap text-xs text-muted-foreground">{atendidas} × {brl(rates[0])}</p>}
        <p className="mt-1 whitespace-nowrap text-xs text-muted-foreground">Líquido: {brl(liquido)}</p>
      </td>
    </>
  );
}