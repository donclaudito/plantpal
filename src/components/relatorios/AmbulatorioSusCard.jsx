import React from 'react';

const brl = (value) => Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export default function AmbulatorioSusCard({ dados }) {
  const rates = dados.valoresConsulta || [];
  return (
    <div className="min-w-0 rounded-2xl border border-border bg-card p-4 shadow-md">
      <h3 className="mb-2 text-xs font-black uppercase text-muted-foreground">Ambulatório SUS</h3>
      <p className="text-xs font-bold text-muted-foreground">Valor bruto</p>
      <p className="break-words text-2xl font-black tabular-nums text-foreground">{brl(dados.bruto)}</p>
      <p className="mt-2 text-xs font-semibold text-foreground">
        {dados.consultas || 0} consultas{rates.length === 1 ? ` × ${brl(rates[0])}` : ' atendidas'}
      </p>
      {rates.length > 0 && <p className="mt-1 text-xs text-muted-foreground">Valor configurado: {rates.map(brl).join(' / ')}</p>}
      <p className="mt-2 text-xs text-muted-foreground">Descontos: {brl(dados.descontos)}</p>
      <p className="mt-1 text-sm font-bold text-foreground">Líquido: {brl(dados.valor)}</p>
      <p className="mt-1 text-xs text-muted-foreground">{dados.quantidade || 0} registros</p>
    </div>
  );
}