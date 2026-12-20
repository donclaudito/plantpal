import React from 'react';
import { Info } from 'lucide-react';
import BotaoComprovante from './BotaoComprovante';

const moeda = (valor) => `R$ ${(Number(valor) || 0).toFixed(2)}`;

const dataLegivel = (iso) => {
  const partes = String(iso || '').slice(0, 10).split('-');
  if (partes.length !== 3 || partes[0].length !== 4) return 'data não informada';
  return `${partes[2]}/${partes[1]}/${partes[0]}`;
};

export default function PixSemDeposito({ pagamentos, formatMonth }) {
  if (!pagamentos.length) return null;
  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
      <p className="flex items-center gap-2 text-sm font-black text-amber-800">
        <Info size={16} />
        Pix recebidos sem depósito previsto correspondente
      </p>
      <p className="mt-1 text-xs text-amber-800">
        Estes recebimentos foram confirmados, mas não existe depósito previsto com o mesmo médico, hospital e competência.
        Não foram somados às linhas da tabela.
      </p>
      <ul className="mt-3 divide-y divide-amber-200">
        {pagamentos.map((pagamento) => (
          <li key={pagamento.id} className="flex flex-wrap items-baseline gap-2 py-2 text-sm text-slate-700">
            <span className="font-black text-slate-900">{moeda(pagamento.valor)}</span>
            <span>{pagamento.doctor_name}</span>
            <span className="text-xs text-slate-500">· {pagamento.hospital_name}</span>
            <span className="text-xs text-slate-500">· competência {formatMonth(pagamento.mes_competencia)}</span>
            <span className="text-xs text-slate-500">· Pix em {dataLegivel(pagamento.data_pagamento)}</span>
            {pagamento.identificador && <span className="text-xs text-slate-500">· ID {pagamento.identificador}</span>}
            {pagamento.comprovante_url && (
              <BotaoComprovante valor={pagamento.comprovante_url} className="ml-auto text-xs font-bold text-blue-600 underline">
                Ver comprovante
              </BotaoComprovante>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}