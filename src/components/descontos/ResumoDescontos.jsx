import React from 'react';
import { moeda } from '@/lib/descontos';

const Cartao = ({ rotulo, valor, nota, destaque }) => (
  <div className={`rounded-2xl border p-3 ${destaque ? 'border-blue-200 bg-blue-50' : 'border-slate-200 bg-white'}`}>
    <p className="text-[11px] font-black uppercase text-slate-500">{rotulo}</p>
    <p className="mt-1 text-lg font-black text-slate-900">{valor}</p>
    {nota && <p className="mt-1 text-[11px] leading-tight text-slate-500">{nota}</p>}
  </div>
);

export default function ResumoDescontos({ resumo, periodo }) {
  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-black uppercase text-slate-500">Resumo de {periodo.rotulo}</h2>
        <p className="text-xs text-slate-500">
          {resumo.registros} registo(s) · {resumo.comPendencia} com informação em falta
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Cartao
          rotulo="Bruto"
          valor={resumo.registros > 0 && resumo.semValor === resumo.registros ? 'não informado' : moeda(resumo.bruto)}
          nota={resumo.semValor ? `${resumo.semValor} registo(s) sem bruto informado` : 'Soma dos brutos informados'}
        />
        <Cartao rotulo="Tributos" valor={moeda(resumo.tributos)} nota="Itens cuja descrição indica imposto ou retenção" />
        <Cartao rotulo="Outros descontos" valor={moeda(resumo.outros)} nota="Demais descontos registados" />
        <Cartao rotulo="Total descontado" valor={moeda(resumo.totalDescontado)} nota="Tributos + outros + não identificados" />
        <Cartao
          rotulo="Líquido"
          valor={resumo.registros > 0 && resumo.semLiquido === resumo.registros ? 'não informado' : moeda(resumo.liquido)}
          nota="Só os líquidos informados nos registos"
          destaque
        />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Cartao rotulo="Previsto" valor={moeda(resumo.previsto)} nota="Ainda não marcado como pago" />
        <Cartao rotulo="Recebido (líquido)" valor={moeda(resumo.recebido)} nota="Registos marcados como pagos" />
        <Cartao rotulo="Recebido efetivo" valor={resumo.recebidoEfetivo ? moeda(resumo.recebidoEfetivo) : 'não informado'} nota="Valor pago registado nos depósitos" />
        <Cartao rotulo="Descontos não identificados" valor={moeda(resumo.naoIdentificados)} nota="Sem descrição que permita classificar" />
      </div>
    </section>
  );
}