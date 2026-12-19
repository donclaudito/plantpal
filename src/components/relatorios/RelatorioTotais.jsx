import React from 'react';
import { formatarHoras } from '@/lib/shiftHours';
import QuantidadePlantoes from '@/components/relatorios/QuantidadePlantoes';
import AmbulatorioCard from '@/components/relatorios/AmbulatorioCard';

const brl = (valor) => Number(valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const Card = ({ titulo, quantidade, valor, horas, tom, detalhePlantoes }) => (
  <div className="min-w-0 bg-white p-4 rounded-2xl border border-slate-200 shadow-md">
    <p className="text-[10px] font-black text-slate-600 uppercase leading-tight break-words">{titulo}</p>
    {valor === undefined ? (
      <p className={`mt-1 break-words text-xl font-black tabular-nums sm:text-2xl ${tom}`}>{quantidade}</p>
    ) : (
      <p className={`mt-1 break-words text-xl font-black tabular-nums sm:text-2xl ${tom}`}>{brl(valor)}</p>
    )}
    {detalhePlantoes ? (
      <div className="mt-1"><QuantidadePlantoes quantidade={quantidade} seis={detalhePlantoes.seis} doze={detalhePlantoes.doze} /></div>
    ) : (
      <p className="text-xs font-bold text-slate-500 mt-1">
        {quantidade} {quantidade === 1 ? 'registro' : 'registros'}
        {horas > 0 ? ` · ${formatarHoras(horas)}h` : ''}
      </p>
    )}
  </div>
);

export default function RelatorioTotais({ plantoes, consultas, ambulatoriosSus, ambulatoriosConvenio, cirurgias, total, periodo }) {
  return (
    <div className="space-y-3">
      <p className="text-xs font-black text-slate-500 uppercase">Total em {periodo}</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <Card titulo="Plantões" quantidade={plantoes.quantidade} valor={plantoes.valor} detalhePlantoes={plantoes} tom="text-slate-900" />
        <Card titulo="Consultas" quantidade={consultas.quantidade} valor={consultas.valor} horas={consultas.horas} tom="text-green-600" />
        <AmbulatorioCard titulo="Ambulatório SUS" tom="text-blue-600" dados={ambulatoriosSus} />
        <AmbulatorioCard titulo="Ambulatório Convênio" tom="text-purple-600" dados={ambulatoriosConvenio} />
        <Card titulo="Cirurgias" quantidade={cirurgias.quantidade} valor={cirurgias.valor} tom="text-amber-600" />
        <Card
          titulo="Total Líquido"
          quantidade={(plantoes.registros || 0) + consultas.quantidade + ambulatoriosSus.quantidade + ambulatoriosConvenio.quantidade + cirurgias.quantidade}
          valor={total}
          tom="text-blue-600"
        />
      </div>
    </div>
  );
}