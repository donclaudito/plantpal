import React from 'react';

const brl = (value) => Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export default function ConferenciaFinanceira({ totais }) {
  const values = [
    ['Valor Bruto', totais.valorBruto],
    ['Descontos', totais.valorDescontos],
    ['Valor Líquido', totais.valorLiquido],
  ];
  return (
    <div className="rounded-2xl border border-border bg-card p-6">
      <p className="mb-4 text-xs font-black uppercase text-muted-foreground">Mesmos filtros e cálculo de Finanças</p>
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {values.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs font-bold uppercase text-muted-foreground">{label}</dt>
            <dd className="mt-1 text-2xl font-black text-foreground">{brl(value)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}