import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { CATEGORIAS, moeda, rotuloTipo } from '@/lib/descontos';

export default function DescontoDetalhe({ item }) {
  return (
    <div className="space-y-3 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
      <div>
        <p className="font-black uppercase text-slate-500">Descontos deste registo</p>
        {item.descontos.length === 0 ? (
          <p className="mt-1">
            {item.descontosInformados
              ? 'Nenhum desconto ou tributo registado neste registo.'
              : 'Descontos não informados neste registo.'}
          </p>
        ) : (
          <ul className="mt-1 space-y-1">
            {item.descontos.map((desconto, indice) => (
              <li key={indice} className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${CATEGORIAS[desconto.categoria].classe}`}>
                  {CATEGORIAS[desconto.categoria].rotulo}
                </span>
                <span className="font-bold text-slate-800">{desconto.descricao || 'não informado'}</span>
                <span>({rotuloTipo(desconto)})</span>
                <span className="ml-auto font-black text-slate-800">{moeda(desconto.valor)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {item.valorRegistado > 0 && (
        <p>Valor registado no plantão: <strong className="text-slate-800">{moeda(item.valorRegistado)}</strong></p>
      )}

      {item.faltando.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-2">
          <p className="flex items-center gap-1 font-bold text-amber-800">
            <AlertTriangle className="h-3 w-3" />
            O que falta
          </p>
          <ul className="mt-1 list-disc space-y-1 pl-4">
            {item.faltando.map((texto, indice) => <li key={indice}>{texto}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
}