import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import DescontoDetalhe from './DescontoDetalhe';
import { ORIGENS, moeda, rotuloData } from '@/lib/descontos';

const Celula = ({ children, className = '' }) => (
  <td className={`px-3 py-2 align-top ${className}`}>{children}</td>
);

export default function TabelaDescontos({ itens }) {
  const [aberto, setAberto] = useState(null);

  if (itens.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
        Nenhum registo neste mês com os filtros escolhidos.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
      <table className="w-full min-w-[900px] text-sm">
        <thead className="bg-slate-50 text-left text-[11px] uppercase text-slate-500">
          <tr>
            <th className="px-3 py-2">Data</th>
            <th className="px-3 py-2">Origem</th>
            <th className="px-3 py-2">Registo</th>
            <th className="px-3 py-2">Fonte pagadora</th>
            <th className="px-3 py-2 text-right">Bruto</th>
            <th className="px-3 py-2 text-right">Descontado</th>
            <th className="px-3 py-2 text-right">Líquido</th>
            <th className="px-3 py-2">Situação</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {itens.map((item) => (
            <React.Fragment key={item.id}>
              <tr
                onClick={() => setAberto(aberto === item.id ? null : item.id)}
                onKeyDown={(evento) => {
                  if (evento.key === 'Enter' || evento.key === ' ') {
                    evento.preventDefault();
                    setAberto(aberto === item.id ? null : item.id);
                  }
                }}
                tabIndex={0}
                aria-expanded={aberto === item.id}
                className={`cursor-pointer align-top hover:bg-slate-50 dark:hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 ${aberto === item.id ? 'bg-slate-50 dark:bg-slate-700/70' : ''}`}
              >
                <Celula className="whitespace-nowrap text-slate-600">
                  <span className="flex items-center gap-1">
                    {aberto === item.id ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                    {rotuloData(item)}
                  </span>
                </Celula>
                <Celula>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-black uppercase text-slate-600">
                    {ORIGENS[item.origem]}
                  </span>
                </Celula>
                <Celula>
                  <p className="font-bold text-slate-800">{item.descricao || 'não informado'}</p>
                  <p className="text-xs text-slate-500">{[item.doctor, item.detalhe].filter(Boolean).join(' · ')}</p>
                </Celula>
                <Celula className="text-slate-600">{item.fontePagadora || 'não informado'}</Celula>
                <Celula className="text-right font-bold text-slate-800">{moeda(item.bruto)}</Celula>
                <Celula className="text-right font-bold text-amber-700">
                  {item.descontosInformados ? moeda(item.totalDescontado) : 'não informado'}
                </Celula>
                <Celula className="text-right font-bold text-slate-800">{moeda(item.liquido)}</Celula>
                <Celula>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${item.situacao === 'recebido' ? 'bg-green-100 text-green-700' : 'bg-blue-100 text-blue-700'}`}>
                    {item.situacao === 'recebido' ? 'Recebido' : 'Previsto'}
                  </span>
                  {item.valorRecebido !== null && item.valorRecebido !== item.liquido && (
                    <p className="mt-1 text-[11px] text-slate-500">pago: {moeda(item.valorRecebido)}</p>
                  )}
                </Celula>
              </tr>
              {aberto === item.id && (
                <tr>
                  <td colSpan={8} className="px-3 pb-3">
                    <DescontoDetalhe item={item} />
                  </td>
                </tr>
              )}
            </React.Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}