import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { Percent } from 'lucide-react';
import { Button } from '@/components/ui/button';
import FiltrosDescontos from '@/components/descontos/FiltrosDescontos';
import ResumoDescontos from '@/components/descontos/ResumoDescontos';
import TabelaDescontos from '@/components/descontos/TabelaDescontos';
import DescontosFixos from '@/components/descontos/DescontosFixos';
import PerguntasDescontos from '@/components/descontos/PerguntasDescontos';

const mesAtual = () => {
  const hoje = new Date();
  return `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}`;
};

export default function Descontos() {
  const [mes, setMes] = useState(mesAtual);
  const [origem, setOrigem] = useState('todos');
  const [hospital, setHospital] = useState('all');
  const [soComValores, setSoComValores] = useState(true);

  const { data, isPending, isFetching, error, refetch } = useQuery({
    queryKey: ['descontos', mes, origem, hospital],
    queryFn: async () => {
      const [ano, numeroMes] = mes.split('-').map(Number);
      const resposta = await base44.functions.invoke('getDescontos', { year: ano, month: numeroMes, origem, hospital });
      return resposta.data;
    },
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const falha = error || (data && data.error);
  const meses = data?.meses?.length ? data.meses : [mesAtual()];
  const comValores = (data?.itens || []).filter(item => item.bruto !== null || item.liquido !== null || item.descontos.length > 0);
  const itensVisiveis = soComValores ? comValores : (data?.itens || []);
  const ocultos = soComValores ? (data?.itens || []).length - comValores.length : 0;

  return (
    <div className="min-h-screen bg-slate-50 p-4 sm:p-6">
      <div className="mx-auto max-w-7xl space-y-4">
        <header className="flex items-start gap-3">
          <div className="rounded-xl bg-blue-100 p-2">
            <Percent className="h-5 w-5 text-blue-600" />
          </div>
          <div>
            <h1 className="text-xl font-black text-slate-900">Descontos</h1>
            <p className="text-sm text-slate-600">
              Descontos e tributos dos plantões, procedimentos e depósitos, por mês e fonte pagadora.
            </p>
          </div>
        </header>

        <FiltrosDescontos
          mes={mes}
          onMes={setMes}
          origem={origem}
          onOrigem={setOrigem}
          hospital={hospital}
          onHospital={setHospital}
          meses={meses}
          fontes={data?.fontes || []}
          onAtualizar={() => refetch()}
          atualizando={isFetching}
        />

        {isPending && (
          <div className="flex justify-center rounded-2xl border border-slate-200 bg-white p-10">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-blue-600" />
          </div>
        )}

        {!isPending && falha && (
          <div className="space-y-3 rounded-2xl border border-red-200 bg-red-50 p-4">
            <p role="alert" className="text-sm text-red-700">
              {falha.message || falha.error || 'Não foi possível carregar os descontos.'}
            </p>
            <Button variant="outline" onClick={() => refetch()}>Tentar novamente</Button>
          </div>
        )}

        {!isPending && !falha && data && (
          <>
            <ResumoDescontos resumo={data.resumo} periodo={data.periodo} />

            <div className="rounded-2xl border border-blue-200 bg-blue-50 p-3 text-xs text-blue-800">
              <p>
                <strong>Previsto</strong> = valor calculado pela tabela de valores e pelos descontos configurados, ainda não pago.
                <strong> Recebido</strong> = registo marcado como Pago; nos depósitos é usado o valor efetivamente pago.
              </p>
              <p className="mt-1">
                Nada é calculado por conta própria: quando o bruto, o desconto ou o líquido não estão nos dados, aparece
                <strong> não informado</strong> com a indicação do que falta. Períodos de consultas entram pelos procedimentos, para não contar duas vezes.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
              <label className="flex items-center gap-2 font-bold">
                <input
                  type="checkbox"
                  checked={soComValores}
                  onChange={(evento) => setSoComValores(evento.target.checked)}
                  className="h-4 w-4 rounded border-slate-300"
                />
                Ocultar registos sem valores informados
              </label>
              {ocultos > 0 && (
                <span>{ocultos} registo(s) oculto(s): sem bruto, líquido ou desconto informado.</span>
              )}
            </div>

            <TabelaDescontos itens={itensVisiveis} />
            <DescontosFixos fixos={data.fixos} />
            <PerguntasDescontos />
          </>
        )}
      </div>
    </div>
  );
}