import React from 'react';
import { formatQuantity } from '@/lib/quantity';

const Stat = ({ titulo, quantidade, detalhe, tom }) => (
  <div className="rounded-xl border border-border bg-card px-4 py-3">
    <p className="text-[10px] font-black uppercase text-muted-foreground">{titulo}</p>
    <p className={`mt-1 text-xl font-black ${tom}`}>{formatQuantity(quantidade)}</p>
    {detalhe && <p className="text-[11px] font-bold text-muted-foreground">{detalhe}</p>}
  </div>
);

export default function FinanceCategoryTotals({ totals }) {
  const registros = totals.plantoes || 0;
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
      <Stat
        titulo="Plantões (12h)"
        quantidade={totals.plantoesEquivalentes12h || 0}
        detalhe={`${formatQuantity(registros)} ${registros === 1 ? 'registro' : 'registros'}`}
        tom="text-foreground"
      />
      <Stat titulo="Consultas" quantidade={totals.consultas || 0} tom="text-green-600 dark:text-green-400" />
      <Stat titulo="Ambulatório SUS" quantidade={totals.ambulatoriosSus || 0} tom="text-blue-600 dark:text-blue-400" />
      <Stat titulo="Ambulatório Convênio" quantidade={totals.ambulatoriosConvenio || 0} tom="text-purple-600 dark:text-purple-400" />
      <Stat titulo="Cirurgias" quantidade={totals.cirurgias || 0} tom="text-amber-600 dark:text-amber-400" />
    </div>
  );
}