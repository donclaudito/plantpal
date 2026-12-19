import React from 'react';
import { moeda } from '@/lib/descontos';

export default function DescontosFixos({ fixos }) {
  if (!fixos || fixos.length === 0) return null;
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <p className="text-sm font-black text-slate-800">Descontos fixos configurados</p>
      <p className="mt-1 text-xs text-slate-500">
        Valem uma vez por mês em cada fonte pagadora, não por registo. Ficam fora das somas acima para não duplicar valores.
      </p>
      <ul className="mt-3 space-y-1 text-sm text-slate-700">
        {fixos.map((fixo, indice) => (
          <li key={indice} className="flex flex-wrap items-baseline gap-2">
            <span className="font-bold">{fixo.descricao || 'não informado'}</span>
            <span className="text-xs text-slate-500">{fixo.fontePagadora || 'todas as fontes'}</span>
            {fixo.doctor && <span className="text-xs text-slate-500">· {fixo.doctor}</span>}
            <span className="ml-auto font-black text-amber-700">{moeda(fixo.valor)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}