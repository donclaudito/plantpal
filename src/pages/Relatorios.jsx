import React, { useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Download } from 'lucide-react';
import { formatMonthLabel, monthKeyFromDate } from '@/lib/dateKeys';
import { normalizarNome, normalizarHospital } from '@/lib/shiftFilters';
import { resumirPorMes, resumoDoMes } from '@/lib/relatorioMensal';
import RelatorioFiltros from '@/components/relatorios/RelatorioFiltros';
import RelatorioTotais from '@/components/relatorios/RelatorioTotais';
import GanhosMensais from '@/components/relatorios/GanhosMensais';
import DetalhamentoFinanceiro from '@/components/relatorios/DetalhamentoFinanceiro';
import ConferenciaFinanceira from '@/components/relatorios/ConferenciaFinanceira';
import useFinancialFilters from '@/components/finance/useFinancialFilters';

// Os dados só mudam quando o utilizador os edita: não vale a pena voltar a
// pedir tudo a cada foco da janela (era o que esgotava o limite de leituras).
const CACHE = { staleTime: 5 * 60 * 1000, refetchOnWindowFocus: false };

export default function Relatorios() {

  const { data: user } = useQuery({
    queryKey: ['user'],
    queryFn: () => base44.auth.me(),
  });
  const [filters, setFilters] = useFinancialFilters(user?.email);
  const { doctor: selectedDoctor, hospital: selectedHospital, period: selectedPeriod } = filters;
  const selectedMonth = filters.allMonths ? 'all' : `${filters.year}-${String(filters.month).padStart(2, '0')}`;
  const setSelectedMonth = (value) => {
    if (value === 'all') return setFilters({ allMonths: true });
    const [year, month] = value.split('-').map(Number);
    setFilters({ year, month, allMonths: false });
  };

  // A página lê apenas os plantões de consultas (para as horas). Médicos,
  // hospitais, meses e valores vêm do cálculo no servidor, o que evita
  // descarregar a base inteira a cada visita.
  const { data: consultaShifts = [], isPending: loadingShifts } = useQuery({
    queryKey: ['shifts', 'consultas', 'relatorios', user?.email],
    queryFn: async () => (
      await base44.entities.Shift.filter({ period: 'consultas' }, { sort: '-date', limit: 500 })
    ).items,
    enabled: !!user,
    ...CACHE,
  });

  const { data: consultas = [], isPending: loadingConsultas } = useQuery({
    queryKey: ['consultas', 'relatorios', user?.email],
    queryFn: async () => (
      await base44.entities.Procedimento.filter({ tipo: 'Consulta' }, { sort: '-data', limit: 500 })
    ).items,
    enabled: !!user,
    ...CACHE,
  });

  const mesSelecionado = selectedMonth !== 'all';

  // O erro do servidor traz o motivo real; sem isto a página mostrava apenas
  // "Request failed with status code 500".
  const pedirFinanceiro = async (payload) => {
    try {
      return (await base44.functions.invoke('getShiftFinance', payload)).data;
    } catch (erro) {
      throw new Error(erro?.response?.data?.error || erro.message);
    }
  };

  // Mesmo cálculo da página Finanças, agora para todos os meses de uma vez e já
  // com o detalhe do mês escolhido: uma só leitura serve a página toda, o que
  // evita estourar o limite de leituras do servidor.
  const { data: financeiroMensal, isPending: loadingFinanceiroMensal, error: erroFinanceiroMensal, refetch: recarregarFinanceiroMensal } = useQuery({
    queryKey: ['finance', 'mensal', 'conferencia', 'ambulatorios-bruto-consultas', user?.email, selectedDoctor, selectedHospital, selectedPeriod, selectedMonth],
    queryFn: () => pedirFinanceiro({
      allMonths: true,
      detailMonth: mesSelecionado ? selectedMonth : '',
      doctor: selectedDoctor,
      hospital: selectedHospital,
      period: selectedPeriod,
    }),
    enabled: !!user,
    ...CACHE,
  });

  const reports = financeiroMensal?.reports || { totals: { bruto: 0, descontos: 0, liquido: 0, numShifts: 0 }, byHospital: [], byDoctor: [], byDoctorHospital: [] };

  const mesmoMedico = (nome) => selectedDoctor === 'all' || normalizarNome(nome) === normalizarNome(selectedDoctor);
  const mesmoHospital = (nome) => selectedHospital === 'all' || normalizarHospital(nome) === normalizarHospital(selectedHospital);
  const noMes = (data) => selectedMonth === 'all' || monthKeyFromDate(data) === selectedMonth;

  const plantoesFiltrados = useMemo(
    () => consultaShifts.filter((s) => mesmoMedico(s.doctor_name) && mesmoHospital(s.hospital) && noMes(s.date)),
    [consultaShifts, selectedDoctor, selectedHospital, selectedMonth]
  );

  const consultasFiltradas = useMemo(
    () => consultas.filter((p) => mesmoMedico(p.doctor_name) && mesmoHospital(p.hospital_name) && noMes(p.data)),
    [consultas, selectedDoctor, selectedHospital, selectedMonth]
  );

  // As opções dos filtros vêm do cálculo no servidor (todos os médicos e
  // hospitais dos registos), sem descarregar os plantões no navegador.
  const opcoesMedico = useMemo(
    () => (financeiroMensal?.doctorOptions || []).map((o) => ({ id: o.value, full_name: o.label })),
    [financeiroMensal]
  );
  const opcoesHospital = useMemo(
    () => (financeiroMensal?.hospitalOptions || []).map((o) => ({ id: o.value, name: o.label })),
    [financeiroMensal]
  );

  // Horas das consultas continuam a vir dos registos; os valores e as
  // quantidades vêm do cálculo financeiro, para baterem com Finanças.
  const resumoHoras = useMemo(
    () => resumirPorMes({ shifts: plantoesFiltrados, consultas: consultasFiltradas }),
    [plantoesFiltrados, consultasFiltradas]
  );

  const resumo = useMemo(() => {
    const base = financeiroMensal?.monthlyReport || { rows: [], totais: {}, totalGeral: 0 };
    const horasPorMes = new Map(resumoHoras.rows.map((row) => [row.mes, row.horasConsultas]));
    return {
      rows: base.rows.map((row) => ({ ...row, horasConsultas: row.consultas > 0 ? horasPorMes.get(row.mes) || 0 : 0 })),
      totais: { ...base.totais, horasConsultas: base.totais.consultas > 0 ? resumoHoras.totais.horasConsultas : 0 },
      totalGeral: base.totalGeral,
    };
  }, [financeiroMensal, resumoHoras]);

  const totaisDoMes = resumoDoMes(resumo, selectedMonth);

  const meses = useMemo(() => {
    const chaves = new Set([
      ...(financeiroMensal?.monthlyReport?.rows || []).map((row) => row.mes),
      ...(financeiroMensal?.availableMonths || []),
    ]);
    return Array.from(chaves).filter(Boolean).sort().reverse();
  }, [financeiroMensal]);

  const periodoLabel = selectedMonth === 'all' ? 'todos os meses' : formatMonthLabel(selectedMonth);

  const exportCSV = () => {
    let csv = 'RELATÓRIO DE PLANTÕES E CIRURGIAS\n';
    csv += `Período: ${periodoLabel}\n`;
    csv += `Médico: ${selectedDoctor === 'all' ? 'Todos' : selectedDoctor}\n`;
    csv += `Hospital: ${selectedHospital === 'all' ? 'Todos' : selectedHospital}\n`;
    csv += `Período financeiro: ${selectedPeriod === 'all' ? 'Todos' : selectedPeriod}\n\n`;

    csv += '--- GANHOS POR MÊS ---\n';
    csv += 'Mês,Plantões equivalentes (12h),Líquido Plantões,Consultas,Líquido Consultas,Registros Ambulatório SUS,Consultas atendidas SUS,Valores unitários SUS,Bruto Ambulatório SUS,Descontos Ambulatório SUS,Líquido Ambulatório SUS,Registros Ambulatório Convênio,Consultas atendidas Convênio,Valores unitários Convênio,Bruto Ambulatório Convênio,Descontos Ambulatório Convênio,Líquido Ambulatório Convênio,Cirurgias,Líquido Cirurgias,Valor Bruto,Descontos,Total Líquido\n';
    const linhaMensal = (row, label) => [
      `"${label}"`, row.plantoes, Number(row.valorPlantoes || 0).toFixed(2),
      row.consultas, Number(row.valorConsultas || 0).toFixed(2),
      row.ambulatoriosSus || 0, row.consultasAtendidasSus || 0,
      `"${(row.valoresConsultaAmbulatorioSus || []).map(value => Number(value).toFixed(2)).join(' / ')}"`,
      Number(row.valorBrutoAmbulatoriosSus || 0).toFixed(2), Number(row.valorDescontosAmbulatoriosSus || 0).toFixed(2), Number(row.valorAmbulatoriosSus || 0).toFixed(2),
      row.ambulatoriosConvenio || 0, row.consultasAtendidasConvenio || 0,
      `"${(row.valoresConsultaAmbulatorioConvenio || []).map(value => Number(value).toFixed(2)).join(' / ')}"`,
      Number(row.valorBrutoAmbulatoriosConvenio || 0).toFixed(2), Number(row.valorDescontosAmbulatoriosConvenio || 0).toFixed(2), Number(row.valorAmbulatoriosConvenio || 0).toFixed(2),
      row.cirurgias, Number(row.valorCirurgias || 0).toFixed(2),
      Number(row.valorBruto || 0).toFixed(2), Number(row.valorDescontos || 0).toFixed(2),
      Number(row.valorLiquido || 0).toFixed(2),
    ].join(',');
    resumo.rows.forEach((row) => { csv += `${linhaMensal(row, formatMonthLabel(row.mes))}\n`; });
    csv += `${linhaMensal(resumo.totais, 'TOTAL')}\n`;

    if (mesSelecionado) {
      csv += '\n--- POR HOSPITAL ---\n';
      csv += 'Hospital,Nº Médicos,Nº Registros,Valor Bruto,Descontos,Valor Líquido\n';
      reports.byHospital.forEach((h) => {
        csv += `"${h.name}",${h.doctorCount},${h.numPlantoes},${h.valorBruto.toFixed(2)},${h.valorDescontos.toFixed(2)},${h.valorLiquido.toFixed(2)}\n`;
      });

      csv += '\n--- POR MÉDICO ---\n';
      csv += 'Médico,Nº Hospitais,Nº Registros,Valor Bruto,Descontos,Valor Líquido\n';
      reports.byDoctor.forEach((d) => {
        csv += `"${d.name}",${d.hospitalCount},${d.numPlantoes},${d.valorBruto.toFixed(2)},${d.valorDescontos.toFixed(2)},${d.valorLiquido.toFixed(2)}\n`;
      });

      csv += '\n--- POR MÉDICO E HOSPITAL ---\n';
      csv += 'Médico,Hospital,Nº Registros,Valor Bruto,Descontos,Valor Líquido\n';
      reports.byDoctorHospital.forEach((dh) => {
        csv += `"${dh.doctor}","${dh.hospital}",${dh.numPlantoes},${dh.valorBruto.toFixed(2)},${dh.valorDescontos.toFixed(2)},${dh.valorLiquido.toFixed(2)}\n`;
      });
    }

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `relatorio_${selectedMonth === 'all' ? 'todos-os-meses' : selectedMonth}.csv`;
    link.click();
  };

  if (erroFinanceiroMensal) {
    return <div className="p-6 space-y-3"><p role="alert" className="text-destructive">Não foi possível carregar os relatórios: {erroFinanceiroMensal.message}</p><Button onClick={() => recarregarFinanceiroMensal()}>Tentar novamente</Button></div>;
  }

  if (!user || loadingShifts || loadingConsultas || loadingFinanceiroMensal) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-slate-400 font-bold">A carregar relatórios...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto p-6 space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-black text-slate-900">Relatórios</h1>
          <p className="text-sm text-slate-600 mt-1">
            Total de plantões e cirurgias por mês — {periodoLabel}
          </p>
        </div>
        <Button onClick={exportCSV} className="gap-2 bg-green-600 hover:bg-green-700">
          <Download size={16} />
          Exportar CSV
        </Button>
      </div>

      <RelatorioFiltros
        months={meses}
        month={selectedMonth}
        onMonthChange={setSelectedMonth}
        doctors={opcoesMedico}
        doctor={selectedDoctor}
        onDoctorChange={(doctor) => setFilters({ doctor })}
        hospitals={opcoesHospital}
        hospital={selectedHospital}
        onHospitalChange={(hospital) => setFilters({ hospital })}
        period={selectedPeriod}
        onPeriodChange={(period) => setFilters({ period })}
      />

      <ConferenciaFinanceira totais={totaisDoMes} />

      <RelatorioTotais
        plantoes={{ quantidade: totaisDoMes.plantoes, registros: totaisDoMes.registrosPlantoes, seis: totaisDoMes.plantoes6h, doze: totaisDoMes.plantoes12h, valor: totaisDoMes.valorPlantoes }}
        consultas={{
          quantidade: totaisDoMes.consultas,
          valor: totaisDoMes.valorConsultas,
          horas: totaisDoMes.horasConsultas,
        }}
        ambulatoriosSus={{ quantidade: totaisDoMes.ambulatoriosSus || 0, consultas: totaisDoMes.consultasAtendidasSus || 0, valoresConsulta: totaisDoMes.valoresConsultaAmbulatorioSus || [], bruto: totaisDoMes.valorBrutoAmbulatoriosSus || 0, descontos: totaisDoMes.valorDescontosAmbulatoriosSus || 0, valor: totaisDoMes.valorAmbulatoriosSus || 0 }}
        ambulatoriosConvenio={{ quantidade: totaisDoMes.ambulatoriosConvenio || 0, consultas: totaisDoMes.consultasAtendidasConvenio || 0, valoresConsulta: totaisDoMes.valoresConsultaAmbulatorioConvenio || [], bruto: totaisDoMes.valorBrutoAmbulatoriosConvenio || 0, descontos: totaisDoMes.valorDescontosAmbulatoriosConvenio || 0, valor: totaisDoMes.valorAmbulatoriosConvenio || 0 }}
        cirurgias={{ quantidade: totaisDoMes.cirurgias, valor: totaisDoMes.valorCirurgias }}
        total={totaisDoMes.valorLiquido || 0}
        periodo={periodoLabel}
      />

      <GanhosMensais resumo={resumo} selectedMonth={selectedMonth} />

      {mesSelecionado ? (
        <DetalhamentoFinanceiro
          reports={reports}
          loading={false}
          error={null}
          onRetry={recarregarFinanceiroMensal}
        />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-md p-6">
          <h2 className="text-lg font-black text-slate-900">Detalhamento financeiro dos plantões</h2>
          <p className="text-sm text-slate-500 mt-2">
            Selecione um mês para ver o detalhamento por hospital, por médico e por médico e hospital.
          </p>
        </div>
      )}
    </div>
  );
}