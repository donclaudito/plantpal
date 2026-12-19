import React, { useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Download } from 'lucide-react';
import { formatMonthLabel, monthKeyFromDate } from '@/lib/dateKeys';
import { normalizarNome, normalizarHospital, opcoesMedicos, opcoesHospitais } from '@/lib/shiftFilters';
import { resumirPorMes, resumoDoMes } from '@/lib/relatorioMensal';
import RelatorioFiltros from '@/components/relatorios/RelatorioFiltros';
import RelatorioTotais from '@/components/relatorios/RelatorioTotais';
import GanhosMensais from '@/components/relatorios/GanhosMensais';
import DetalhamentoFinanceiro from '@/components/relatorios/DetalhamentoFinanceiro';
import ConferenciaFinanceira from '@/components/relatorios/ConferenciaFinanceira';
import useFinancialFilters from '@/components/finance/useFinancialFilters';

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

  const { data: doctors = [] } = useQuery({
    queryKey: ['doctors', user?.email],
    queryFn: () => base44.entities.Doctor.list('full_name'),
    enabled: !!user,
  });

  const { data: hospitals = [] } = useQuery({
    queryKey: ['hospitals', user?.email],
    queryFn: () => base44.entities.Hospital.list('name'),
    enabled: !!user,
  });

  const { data: shifts = [], isPending: loadingShifts } = useQuery({
    queryKey: ['shifts', 'relatorios', user?.email],
    queryFn: async () => {
      const todos = [];
      let cursor = null;
      do {
        const page = await base44.entities.Shift.filter({}, { sort: '-date', limit: 200, ...(cursor ? { cursor } : {}) });
        todos.push(...page.items);
        cursor = page.has_more ? page.next_cursor : null;
      } while (cursor);
      return todos;
    },
    enabled: !!user,
  });

  const { data: cirurgias = [], isPending: loadingCirurgias } = useQuery({
    queryKey: ['cirurgias', 'relatorios', user?.email],
    queryFn: async () => {
      const todas = [];
      let cursor = null;
      do {
        const page = await base44.entities.Procedimento.filter({ tipo: 'Cirurgia' }, { sort: '-data', limit: 200, ...(cursor ? { cursor } : {}) });
        todas.push(...page.items);
        cursor = page.has_more ? page.next_cursor : null;
      } while (cursor);
      return todas;
    },
    enabled: !!user,
  });

  const { data: consultas = [], isPending: loadingConsultas } = useQuery({
    queryKey: ['consultas', 'relatorios', user?.email],
    queryFn: async () => {
      const todas = [];
      let cursor = null;
      do {
        const page = await base44.entities.Procedimento.filter({ tipo: 'Consulta' }, { sort: '-data', limit: 200, ...(cursor ? { cursor } : {}) });
        todas.push(...page.items);
        cursor = page.has_more ? page.next_cursor : null;
      } while (cursor);
      return todas;
    },
    enabled: !!user,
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

  const { data: financialData, isPending: loadingFinance, error: financeError, refetch: reloadFinance } = useQuery({
    queryKey: ['finance', user?.email, filters.year, filters.month, selectedDoctor, selectedHospital, selectedPeriod, 'conferencia'],
    queryFn: () => {
      const [year, month] = selectedMonth.split('-').map(Number);
      return pedirFinanceiro({ year, month, doctor: selectedDoctor, hospital: selectedHospital, period: selectedPeriod });
    },
    enabled: !!user && mesSelecionado,
  });

  const reports = financialData?.reports || { totals: { bruto: 0, descontos: 0, liquido: 0, numShifts: 0 }, byHospital: [], byDoctor: [], byDoctorHospital: [] };

  // Mesmo cálculo da página Finanças, agora para todos os meses de uma vez:
  // é daqui que saem os valores de cada mês no relatório.
  const { data: financeiroMensal, isPending: loadingFinanceiroMensal, error: erroFinanceiroMensal, refetch: recarregarFinanceiroMensal } = useQuery({
    queryKey: ['finance', 'mensal', 'conferencia', user?.email, selectedDoctor, selectedHospital, selectedPeriod],
    queryFn: () => pedirFinanceiro({
      allMonths: true,
      doctor: selectedDoctor,
      hospital: selectedHospital,
      period: selectedPeriod,
    }),
    enabled: !!user,
  });

  const mesmoMedico = (nome) => selectedDoctor === 'all' || normalizarNome(nome) === normalizarNome(selectedDoctor);
  const mesmoHospital = (nome) => selectedHospital === 'all' || normalizarHospital(nome) === normalizarHospital(selectedHospital);
  const noMes = (data) => selectedMonth === 'all' || monthKeyFromDate(data) === selectedMonth;

  const plantoesFiltrados = useMemo(
    () => shifts.filter((s) => mesmoMedico(s.doctor_name) && mesmoHospital(s.hospital) && noMes(s.date)),
    [shifts, selectedDoctor, selectedHospital, selectedMonth]
  );

  const cirurgiasFiltradas = useMemo(
    () => cirurgias.filter((p) => mesmoMedico(p.doctor_name) && mesmoHospital(p.hospital_name) && noMes(p.data)),
    [cirurgias, selectedDoctor, selectedHospital, selectedMonth]
  );

  const consultasFiltradas = useMemo(
    () => consultas.filter((p) => mesmoMedico(p.doctor_name) && mesmoHospital(p.hospital_name) && noMes(p.data)),
    [consultas, selectedDoctor, selectedHospital, selectedMonth]
  );

  // As opções dos filtros saem dos nomes que existem nos registos, para que
  // escolher um médico ou hospital realmente encontre os plantões.
  const opcoesMedico = useMemo(
    () => opcoesMedicos(doctors, shifts).map((o) => ({ id: o.value, full_name: o.label })),
    [doctors, shifts]
  );
  const opcoesHospital = useMemo(
    () => opcoesHospitais(hospitals, shifts).map((o) => ({ id: o.value, name: o.label })),
    [hospitals, shifts]
  );

  // Horas das consultas continuam a vir dos registos; os valores e as
  // quantidades vêm do cálculo financeiro, para baterem com Finanças.
  const resumoHoras = useMemo(
    () => resumirPorMes({ shifts: plantoesFiltrados, procedimentos: cirurgiasFiltradas, consultas: consultasFiltradas }),
    [plantoesFiltrados, cirurgiasFiltradas, consultasFiltradas]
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
      ...shifts.map((s) => monthKeyFromDate(s.date)),
      ...cirurgias.map((p) => monthKeyFromDate(p.data)),
      ...consultas.map((p) => monthKeyFromDate(p.data)),
      ...(financialData?.availableMonths || []),
      ...(financeiroMensal?.availableMonths || []),
    ]);
    return Array.from(chaves).filter(Boolean).sort().reverse();
  }, [shifts, cirurgias, consultas, financialData, financeiroMensal]);

  const periodoLabel = selectedMonth === 'all' ? 'todos os meses' : formatMonthLabel(selectedMonth);

  const exportCSV = () => {
    let csv = 'RELATÓRIO DE PLANTÕES E CIRURGIAS\n';
    csv += `Período: ${periodoLabel}\n`;
    csv += `Médico: ${selectedDoctor === 'all' ? 'Todos' : selectedDoctor}\n`;
    csv += `Hospital: ${selectedHospital === 'all' ? 'Todos' : selectedHospital}\n`;
    csv += `Período financeiro: ${selectedPeriod === 'all' ? 'Todos' : selectedPeriod}\n\n`;

    csv += '--- GANHOS POR MÊS ---\n';
    csv += 'Mês,Plantões equivalentes (12h),Líquido Plantões,Consultas,Líquido Consultas,Ambulatório SUS,Líquido Ambulatório SUS,Ambulatório Convênio,Líquido Ambulatório Convênio,Cirurgias,Líquido Cirurgias,Valor Bruto,Descontos,Total Líquido\n';
    const linhaMensal = (row, label) => [
      `"${label}"`, row.plantoes, Number(row.valorPlantoes || 0).toFixed(2),
      row.consultas, Number(row.valorConsultas || 0).toFixed(2),
      row.ambulatoriosSus || 0, Number(row.valorAmbulatoriosSus || 0).toFixed(2),
      row.ambulatoriosConvenio || 0, Number(row.valorAmbulatoriosConvenio || 0).toFixed(2),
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
    const repetir = () => { recarregarFinanceiroMensal(); if (mesSelecionado) reloadFinance(); };
    return <div className="p-6 space-y-3"><p role="alert" className="text-destructive">Não foi possível carregar os relatórios: {erroFinanceiroMensal.message}</p><Button onClick={repetir}>Tentar novamente</Button></div>;
  }

  if (!user || loadingShifts || loadingCirurgias || loadingConsultas || loadingFinanceiroMensal) {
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
        ambulatoriosSus={{ quantidade: totaisDoMes.ambulatoriosSus || 0, valor: totaisDoMes.valorAmbulatoriosSus || 0 }}
        ambulatoriosConvenio={{ quantidade: totaisDoMes.ambulatoriosConvenio || 0, valor: totaisDoMes.valorAmbulatoriosConvenio || 0 }}
        cirurgias={{ quantidade: totaisDoMes.cirurgias, valor: totaisDoMes.valorCirurgias }}
        total={totaisDoMes.valorLiquido || 0}
        periodo={periodoLabel}
      />

      <GanhosMensais resumo={resumo} selectedMonth={selectedMonth} />

      {mesSelecionado ? (
        <DetalhamentoFinanceiro
          reports={reports}
          loading={loadingFinance}
          error={financeError}
          onRetry={reloadFinance}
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