import React from 'react';
import { formatMonthLabel } from '@/lib/dateKeys';
import { formatarHoras } from '@/lib/shiftHours';
import QuantidadePlantoes from '@/components/relatorios/QuantidadePlantoes';

const comHoras = (quantidade, horas) =>
  horas > 0 ? `${quantidade} · ${formatarHoras(horas)}h` : String(quantidade);

const brl = (value) => Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const CelulaQuantidade = ({ valor }) => (
  <td className="px-4 py-4 text-sm text-right text-slate-600">{valor}</td>
);

const CelulaValor = ({ valor, negrito = false }) => (
  <td className={`px-4 py-4 text-sm text-right ${negrito ? 'font-black text-slate-900' : 'text-slate-700'}`}>{brl(valor)}</td>
);

export default function GanhosMensais({ resumo, selectedMonth }) {
  const { rows = [], totais, totalGeral } = resumo || {};

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-md overflow-hidden">
      <div className="px-6 py-4 bg-slate-100 border-b border-slate-200">
        <h2 className="text-lg font-black text-slate-900">Ganhos por Mês</h2>
        <p className="text-xs font-bold text-slate-500 uppercase mt-1">
          Plantões em equivalentes de 12h (6h = 0,5); demais categorias por quantidade, com os filtros aplicados
        </p>
      </div>
      {rows.length === 0 ? (
        <p className="px-6 py-8 text-sm text-slate-500">Sem cirurgias ou plantões para os filtros selecionados.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-50">
              <tr className="border-b border-slate-200">
                <th rowSpan={2} className="px-6 py-3 text-left text-xs font-black text-slate-600 uppercase align-middle">Mês</th>
                <th colSpan={2} className="px-6 pt-3 pb-1 text-center text-xs font-black text-slate-900 uppercase">Plantões</th>
                <th colSpan={2} className="px-6 pt-3 pb-1 text-center text-xs font-black text-green-700 uppercase">Consultas</th>
                <th colSpan={2} className="px-6 pt-3 pb-1 text-center text-xs font-black text-blue-700 uppercase">Ambulatório SUS</th>
                <th colSpan={2} className="px-6 pt-3 pb-1 text-center text-xs font-black text-purple-700 uppercase">Ambulatório Convênio</th>
                <th colSpan={2} className="px-6 pt-3 pb-1 text-center text-xs font-black text-amber-700 uppercase">Cirurgias</th>
                <th rowSpan={2} className="px-4 py-3 text-right text-xs font-black text-muted-foreground uppercase align-middle">Valor Bruto</th>
                <th rowSpan={2} className="px-4 py-3 text-right text-xs font-black text-muted-foreground uppercase align-middle">Descontos</th>
                <th rowSpan={2} className="px-6 py-3 text-right text-xs font-black text-blue-700 uppercase align-middle">Total Líquido</th>
              </tr>
              <tr>
                {Array.from({ length: 10 }, (_, indice) => (
                  <th key={indice} className="px-4 pb-3 pt-1 text-right text-[10px] font-black text-slate-500 uppercase">
                    {indice % 2 === 0 ? 'Quantidade' : 'Líquido'}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {rows.map((row) => (
                <tr key={row.mes} className={row.mes === selectedMonth ? 'bg-blue-50' : 'hover:bg-slate-50'}>
                  <td className="px-6 py-4 text-sm font-bold text-slate-900">{formatMonthLabel(row.mes)}</td>
                  <td className="px-6 py-4 text-sm text-right text-slate-600"><QuantidadePlantoes quantidade={row.plantoes} seis={row.plantoes6h} doze={row.plantoes12h} /></td>
                  <CelulaValor valor={row.valorPlantoes} />
                  <td className="px-6 py-4 text-sm text-right text-slate-600">{comHoras(row.consultas, row.horasConsultas)}</td>
                  <CelulaValor valor={row.valorConsultas} />
                  <CelulaQuantidade valor={row.ambulatoriosSus || 0} />
                  <CelulaValor valor={row.valorAmbulatoriosSus} />
                  <CelulaQuantidade valor={row.ambulatoriosConvenio || 0} />
                  <CelulaValor valor={row.valorAmbulatoriosConvenio} />
                  <CelulaQuantidade valor={row.cirurgias} />
                  <CelulaValor valor={row.valorCirurgias} />
                  <td className="px-4 py-4 text-sm text-right text-foreground">{brl(row.valorBruto)}</td>
                  <td className="px-4 py-4 text-sm text-right text-foreground">{brl(row.valorDescontos)}</td>
                  <td className="px-6 py-4 text-sm text-right font-black text-blue-600">{brl(row.valorLiquido)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-slate-50 border-t-2 border-slate-200">
              <tr>
                <td className="px-6 py-4 text-sm font-black text-slate-900 uppercase">Total</td>
                <td className="px-6 py-4 text-sm text-right font-black text-slate-900"><QuantidadePlantoes quantidade={totais.plantoes} seis={totais.plantoes6h} doze={totais.plantoes12h} /></td>
                <CelulaValor valor={totais.valorPlantoes} negrito />
                <td className="px-6 py-4 text-sm text-right font-black text-slate-900">{comHoras(totais.consultas, totais.horasConsultas)}</td>
                <CelulaValor valor={totais.valorConsultas} negrito />
                <td className="px-4 py-4 text-sm text-right font-black text-slate-900">{totais.ambulatoriosSus || 0}</td>
                <CelulaValor valor={totais.valorAmbulatoriosSus} negrito />
                <td className="px-4 py-4 text-sm text-right font-black text-slate-900">{totais.ambulatoriosConvenio || 0}</td>
                <CelulaValor valor={totais.valorAmbulatoriosConvenio} negrito />
                <td className="px-4 py-4 text-sm text-right font-black text-slate-900">{totais.cirurgias}</td>
                <CelulaValor valor={totais.valorCirurgias} negrito />
                <td className="px-4 py-4 text-sm text-right font-black text-foreground">{brl(totais.valorBruto)}</td>
                <td className="px-4 py-4 text-sm text-right font-black text-foreground">{brl(totais.valorDescontos)}</td>
                <td className="px-6 py-4 text-sm text-right font-black text-blue-700">{brl(totalGeral)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}