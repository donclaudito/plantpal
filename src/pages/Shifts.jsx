import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';
import { base44 } from '@/api/base44Client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Filter, X, Download, FileSpreadsheet } from 'lucide-react';
import CalendarView from '@/components/shifts/CalendarView';
import ShiftModal from '@/components/shifts/ShiftModal';
import ShiftDetailsModal from '@/components/shifts/ShiftDetailsModal';
import SurgeryModal from '@/components/shifts/SurgeryModal';
import AlertasAgenda from '@/components/shifts/AlertasAgenda';
import GoogleCalendarSync from '@/components/shifts/GoogleCalendarSync';
import WhatsAppTeste from '@/components/shifts/WhatsAppTeste';
import ImportarPlantoesSheets from '@/components/shifts/ImportarPlantoesSheets';
import ResumoPlantaoHoje from '@/components/shifts/ResumoPlantaoHoje';
import CirurgiasDoDia from '@/components/shifts/CirurgiasDoDia';
import { dataHoje } from '@/lib/shiftConflicts';
import DeleteConfirmation from '@/components/common/DeleteConfirmation';
import Toast from '@/components/common/Toast';
import { normalizarHospital, normalizarNome } from '@/lib/shiftFilters';
import { equivalenteDozeHoras, formatarHoras, detalharHoras } from '@/lib/shiftHours';
import { categoriaDoPlantao } from '@/lib/categoriaPlantao';
import { proximoPlantao, ordemDoTurno } from '@/lib/proximoPlantao';
import { MEDICO_PADRAO, medicoDoUsuario } from '@/lib/defaultDoctor';
import useCalendarSync from '@/lib/useCalendarSync';

const monthNames = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"
];

const specialties = [
  "CIRURGIA GERAL", "CLÍNICA MÉDICA", "PEDIATRIA", "GINECOLOGIA", "ORTOPEDIA", "ANESTESIA", "GASTROENTEROLOGIA", "CIRURGIA DIGESTIVA", "OUTRA"
];

export default function Shifts() {
  const [currentMonth, setCurrentMonth] = useState(new Date().getMonth());
  const [currentYear, setCurrentYear] = useState(new Date().getFullYear());
  const [filterSpecialty, setFilterSpecialty] = useState('TODAS');
  const [filterDoctor, setFilterDoctor] = useState(MEDICO_PADRAO);
  const [filterWeek, setFilterWeek] = useState('TODAS');
  const [filterHospital, setFilterHospital] = useState('TODOS');
  const [filterDuracao, setFilterDuracao] = useState('TODAS');
  const [filterTipo, setFilterTipo] = useState('TODOS');
  const [filterPagamento, setFilterPagamento] = useState('TODOS');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState(null);
  const [message, setMessage] = useState(null);
  const [deleteConfirmation, setDeleteConfirmation] = useState({ isOpen: false, id: '', name: '' });
  const [selectedShifts, setSelectedShifts] = useState([]);
  const [viewDetailsShift, setViewDetailsShift] = useState(null);
  const [editingShift, setEditingShift] = useState(null);
  const [viewSurgery, setViewSurgery] = useState(null);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [modoAgenda, setModoAgenda] = useState(() => (typeof window !== 'undefined' && window.innerWidth >= 1024 ? 'mes' : 'lista'));

  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const { data: user, isLoading: isLoadingUser, error: userError } = useQuery({
    queryKey: ['user'],
    queryFn: () => base44.auth.me(),
  });

  console.log('Current user:', user, 'Is Loading User:', isLoadingUser, 'User Error:', userError);

  const { sincronizando, ultimaSincronizacao, resumo, erro, sincronizar } = useCalendarSync({
    enabled: user?.role === 'admin',
  });

  React.useEffect(() => {
    if (userError && !isLoadingUser) {
      base44.auth.redirectToLogin();
    }
  }, [userError, isLoadingUser]);

  const { data: shifts = [] } = useQuery({
    queryKey: ['shifts', user?.email, 'origem-por-ano-v2'],
    queryFn: async () => {
      const fetchedShifts = await base44.entities.Shift.list('-date');
      console.log('Shifts fetched for user:', user?.email, fetchedShifts);
      return fetchedShifts;
    },
    enabled: !!user,
    staleTime: 1000 * 60 * 5,
    cacheTime: 1000 * 60 * 10,
  });

  const { data: cirurgias = [] } = useQuery({
    queryKey: ['cirurgias-agenda', currentYear, currentMonth, user?.email],
    queryFn: async () => {
      const mes = String(currentMonth + 1).padStart(2, '0');
      const ultimoDia = String(new Date(currentYear, currentMonth + 1, 0).getDate()).padStart(2, '0');
      const page = await base44.entities.Procedimento.filter(
        { tipo: 'Cirurgia', data: { $gte: `${currentYear}-${mes}-01`, $lte: `${currentYear}-${mes}-${ultimoDia}` } },
        { limit: 200 }
      );
      return page.items || [];
    },
    enabled: !!user,
  });

  const { data: cirurgiasHoje = [] } = useQuery({
    queryKey: ['cirurgias-hoje', user?.email],
    queryFn: async () => {
      const page = await base44.entities.Procedimento.filter(
        { tipo: 'Cirurgia', data: dataHoje() },
        { limit: 200 }
      );
      return page.items || [];
    },
    enabled: !!user,
  });

  const { data: doctors = [] } = useQuery({
    queryKey: ['doctors', user?.email],
    queryFn: () => base44.entities.Doctor.list('full_name'),
    enabled: !!user,
    staleTime: 1000 * 60 * 30,
    cacheTime: 1000 * 60 * 60,
  });

  const { data: hospitals = [] } = useQuery({
    queryKey: ['hospitals', user?.email],
    queryFn: () => base44.entities.Hospital.list('name'),
    enabled: !!user,
    staleTime: 1000 * 60 * 30,
    cacheTime: 1000 * 60 * 60,
  });

  // Médico do utilizador com sessão iniciada e filtro "só os meus".
  const meuMedico = useMemo(() => medicoDoUsuario(user, doctors), [user, doctors]);
  const soMeus = !!meuMedico && normalizarNome(filterDoctor) === normalizarNome(meuMedico);

  // Ao abrir a agenda, o filtro de médico passa a ser o do utilizador com sessão
  // iniciada, para o calendário e os avisos mostrarem só os seus plantões.
  const filtroPessoalAplicado = React.useRef(false);
  React.useEffect(() => {
    if (filtroPessoalAplicado.current || !meuMedico) return;
    filtroPessoalAplicado.current = true;
    setFilterDoctor(meuMedico);
  }, [meuMedico]);

  const createShiftMutation = useMutation({
    mutationFn: (data) => base44.entities.Shift.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['shifts'] });
      queryClient.invalidateQueries({ queryKey: ['finance'] });
      setIsModalOpen(false);
      showToast('Plantão registado!');
      sincronizar();
    },
  });

  const bulkCreateShiftMutation = useMutation({
    mutationFn: (dataArray) => base44.entities.Shift.bulkCreate(dataArray),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['shifts'] });
      queryClient.invalidateQueries({ queryKey: ['finance'] });
      setIsModalOpen(false);
      showToast(`${Array.isArray(result) ? result.length : 'Vários'} plantões criados!`);
      sincronizar();
    },
  });

  const updateShiftMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Shift.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['shifts'] });
      queryClient.invalidateQueries({ queryKey: ['finance'] });
      showToast('Plantão atualizado!');
      sincronizar();
    },
  });

  const deleteShiftMutation = useMutation({
    mutationFn: (id) => base44.entities.Shift.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['shifts'] });
      queryClient.invalidateQueries({ queryKey: ['finance'] });
      setDeleteConfirmation({ isOpen: false, id: '', name: '' });
      showToast('Plantão removido!');
      sincronizar();
    },
  });

  const updateSurgeryMutation = useMutation({
    mutationFn: ({ id, data }) => base44.entities.Procedimento.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cirurgias-agenda'] });
      queryClient.invalidateQueries({ queryKey: ['cirurgias-data'] });
      queryClient.invalidateQueries({ queryKey: ['procedimentos'] });
      queryClient.invalidateQueries({ queryKey: ['finance'] });
      showToast('Cirurgia atualizada!');
    },
  });

  const deleteSurgeryMutation = useMutation({
    mutationFn: (id) => base44.entities.Procedimento.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cirurgias-agenda'] });
      queryClient.invalidateQueries({ queryKey: ['cirurgias-data'] });
      queryClient.invalidateQueries({ queryKey: ['procedimentos'] });
      queryClient.invalidateQueries({ queryKey: ['finance'] });
      setDeleteConfirmation({ isOpen: false, id: '', name: '' });
      showToast('Cirurgia removida!');
    },
  });

  const bulkDeleteMutation = useMutation({
    mutationFn: async (ids) => {
      const results = await Promise.allSettled(ids.map(id => base44.entities.Shift.delete(id)));
      const successful = results.filter(r => r.status === 'fulfilled').length;
      const failed = results.filter(r => r.status === 'rejected').length;
      return { successful, failed, total: ids.length };
    },
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ['shifts'] });
      queryClient.invalidateQueries({ queryKey: ['finance'] });
      setSelectedShifts([]);
      if (result.failed > 0) {
        showToast(`${result.successful} plantões removidos (${result.failed} já não existiam)`);
      } else {
        showToast(`${result.successful} plantões removidos!`);
      }
      sincronizar();
    },
  });

  const showToast = (text, type = 'success') => {
    setMessage({ text, type });
    setTimeout(() => setMessage(null), 3000);
  };

  const sincronizarConsultaNoProcedimento = async (shift) => {
    if (!shift || shift.period !== 'consultas') return;

    const rotulo = `Consultas · ${shift.shift_type || ''}`.trim();
    const mesmoMedico = (procedimento) =>
      String(procedimento.doctor_name || '').trim().toUpperCase() === String(shift.doctor_name || '').trim().toUpperCase();

    const page = await base44.entities.Procedimento.filter(
      { tipo: 'Consulta', data: shift.date },
      { limit: 100 }
    );
    const candidatos = (page.items || []).filter(
      (p) => mesmoMedico(p) && normalizarHospital(p.hospital_name) === normalizarHospital(shift.hospital)
    );
    const existente = candidatos.find((p) => (p.descricao || '').trim() === rotulo)
      || candidatos.find((p) => !p.descricao || p.descricao === '-');

    const dados = {
      tipo: 'Consulta',
      doctor_id: shift.doctor_id || '',
      doctor_name: shift.doctor_name || '',
      hospital_id: hospitals.find(h => normalizarHospital(h.name) === normalizarHospital(shift.hospital))?.id || '',
      hospital_name: shift.hospital || '',
      data: shift.date,
      tipo_pagamento: existente?.tipo_pagamento
        || (normalizarHospital(shift.hospital).includes('SUS') ? 'SUS' : 'Convenio'),
      descricao: existente?.descricao && existente.descricao !== '-' ? existente.descricao : rotulo,
      especialidade: shift.specialty || existente?.especialidade || '',
      quantidade: Number(shift.quantidade_consultas) || 0,
      valor: Number(shift.valor_consulta) || 0,
    };

    if (existente) {
      await base44.entities.Procedimento.update(existente.id, dados);
    } else {
      await base44.entities.Procedimento.create(dados);
    }
  };

  const handlePreviousMonth = () => {
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear(currentYear - 1);
    } else {
      setCurrentMonth(currentMonth - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear(currentYear + 1);
    } else {
      setCurrentMonth(currentMonth + 1);
    }
  };

  const handleToday = () => {
    setCurrentMonth(new Date().getMonth());
    setCurrentYear(new Date().getFullYear());
  };

  // Filtros comuns aos dias do mês e à prévia do mês seguinte. A semana só se
  // aplica ao mês em exibição, por isso fica de fora da prévia.
  const passaFiltros = (s, comSemana = true) => {
    if (!s.date) return false;

    const dateParts = s.date.split('-').map(Number);
    if (dateParts.length < 2) return false;

    const normalizedFilterDoctor = filterDoctor === 'TODOS' ? 'TODOS' : filterDoctor.trim().toUpperCase();
    const normalizedDoctorName = (s.doctor_name || '').trim().toUpperCase();
    const matchDoctor = normalizedFilterDoctor === 'TODOS' || normalizedDoctorName === normalizedFilterDoctor;

    const matchSpecialty = filterSpecialty === 'TODAS' || (s.specialty || '').toUpperCase() === filterSpecialty.toUpperCase();

    const normalizedFilterHospital = filterHospital === 'TODOS' ? 'TODOS' : normalizarHospital(filterHospital);
    const normalizedHospital = normalizarHospital(s.hospital);
    const matchHospital = normalizedFilterHospital === 'TODOS' || normalizedHospital === normalizedFilterHospital;

    let matchWeek = true;
    if (comSemana && filterWeek !== 'TODAS') {
      const weekNum = parseInt(filterWeek);
      const [, , day] = dateParts;
      const firstDayOfMonth = new Date(currentYear, currentMonth, 1).getDay();
      const adjustedFirstDay = firstDayOfMonth === 0 ? 6 : firstDayOfMonth - 1;
      const weekOfMonth = Math.ceil((day + adjustedFirstDay) / 7);
      matchWeek = weekOfMonth === weekNum;
    }

    const duracao = (s.period || '12h').trim().toLowerCase();
    const matchDuracao = filterDuracao === 'TODAS' || duracao === filterDuracao;

    const matchTipo = filterTipo === 'TODOS' || normalizarNome(s.shift_type) === normalizarNome(filterTipo);

    const textoPagamento = normalizarNome(`${s.hospital || ''} ${s.shift_type || ''}`);
    const matchPagamento = filterPagamento === 'TODOS'
      || (filterPagamento === 'SUS' ? textoPagamento.includes('SUS') : textoPagamento.includes('CONVENIO'));

    return matchDoctor && matchSpecialty && matchWeek && matchHospital && matchDuracao && matchTipo && matchPagamento;
  };

  const filteredShifts = useMemo(() => {
    return shifts.filter(s => {
      if (!s.date) return false;
      const [year, month] = s.date.split('-').map(Number);
      const matchMonth = month === currentMonth + 1 && year === currentYear;
      return matchMonth && passaFiltros(s);
    }).sort((a, b) => b.date.localeCompare(a.date));
  }, [shifts, currentMonth, currentYear, filterDoctor, filterSpecialty, filterWeek, filterHospital, filterDuracao, filterTipo, filterPagamento]);

  const filteredSurgeries = useMemo(() => {
    if (!filterDoctor || filterDoctor === 'TODOS') return cirurgias;
    const medico = normalizarNome(filterDoctor);
    return cirurgias.filter((c) => normalizarNome(c.doctor_name) === medico);
  }, [cirurgias, filterDoctor]);

  const tiposDePlantao = useMemo(() => {
    const tipos = new Set(shifts.map(s => (s.shift_type || '').trim()).filter(Boolean));
    return Array.from(tipos).sort((a, b) => a.localeCompare(b, 'pt'));
  }, [shifts]);

  const resumoHoras = useMemo(() => equivalenteDozeHoras(filteredShifts), [filteredShifts]);

  // Só plantões (sem consultas), separados por duração: quantos de 6h e de 12h.
  const contaPlantoes = useMemo(() => {
    const plantoes = filteredShifts.filter(s => categoriaDoPlantao(s) !== 'consultas');
    const porDuracao = detalharHoras(plantoes);
    const contar = (horas) => porDuracao.find(item => item.horasUnitarias === horas)?.quantidade || 0;
    const seis = contar(6);
    const doze = contar(12);

    // Equivalente em plantões de 12h: cada plantão de 6h vale meio de 12h.
    return { seis, doze, equivalente: (seis * 6 + doze * 12) / 12 };
  }, [filteredShifts]);

  const contagemDoMes = useMemo(() => filteredShifts.reduce((acc, shift) => {
    if (categoriaDoPlantao(shift) === 'consultas') acc.consultas += 1;
    else acc.plantoes += 1;
    return acc;
  }, { plantoes: 0, consultas: 0 }), [filteredShifts]);

  const calendarDays = useMemo(() => {
    const firstDay = new Date(currentYear, currentMonth, 1);
    const dayOfWeek = firstDay.getDay();
    const adjustedFirstDay = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    const days = [];

    for (let i = 0; i < adjustedFirstDay; i++) {
      days.push({ day: null, date: null, shifts: [] });
    }

    for (let i = 1; i <= daysInMonth; i++) {
      const dateStr = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
      const dayShifts = filteredShifts.filter(s => s.date === dateStr);
      days.push({ day: i, date: dateStr, shifts: dayShifts });
    }

    // Prévia do mês seguinte: completa a última semana com os primeiros dias do
    // mês seguinte, para ver logo se há plantão sem mudar de mês.
    const proximo = new Date(currentYear, currentMonth + 1, 1);
    const proximoAno = proximo.getFullYear();
    const proximoMes = proximo.getMonth() + 1;
    const diasNoProximo = new Date(proximoAno, proximoMes, 0).getDate();
    let diaProximo = 1;

    while (days.length % 7 !== 0 && diaProximo <= diasNoProximo) {
      const dateStr = `${proximoAno}-${String(proximoMes).padStart(2, '0')}-${String(diaProximo).padStart(2, '0')}`;
      days.push({
        day: diaProximo,
        date: dateStr,
        preview: true,
        shifts: shifts.filter(s => s.date === dateStr && passaFiltros(s, false)),
      });
      diaProximo += 1;
    }

    return days;
  }, [currentMonth, currentYear, filteredShifts, shifts, filterDoctor, filterSpecialty, filterHospital, filterDuracao, filterTipo, filterPagamento]);

  const handleDayClick = (date) => {
    if (sincronizando) {
      showToast('Sincronização em curso. As edições voltam assim que terminar.', 'error');
      return;
    }
    setSelectedDate(date);
    setIsModalOpen(true);
  };

  const handleDeleteShift = (id, name) => {
    setDeleteConfirmation({ isOpen: true, id, name, kind: 'shift' });
  };

  const handleDeleteSurgery = (surgery) => {
    setDeleteConfirmation({
      isOpen: true,
      id: surgery.id,
      name: `Cirurgia • ${surgery.hospital_name || ''}${surgery.paciente ? ` • ${surgery.paciente}` : ''}`,
      kind: 'surgery'
    });
  };

  const handleUpdateSurgeryDate = (surgery, newDate) => {
    updateSurgeryMutation.mutate({ id: surgery.id, data: { data: newDate } });
  };

  const handleSaveSurgery = async (payload) => {
    await updateSurgeryMutation.mutateAsync({ id: viewSurgery.id, data: payload });
    setViewSurgery(null);
  };

  const handleTogglePaid = (id, paid) => {
    updateShiftMutation.mutate({ id, data: { paid } });
  };

  const handleUpdateShiftDate = (id, newDate) => {
    updateShiftMutation.mutate({ id, data: { date: newDate } });
  };

  const toggleSelectShift = (id) => {
    setSelectedShifts(prev => 
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedShifts.length === filteredShifts.length) {
      setSelectedShifts([]);
    } else {
      setSelectedShifts(filteredShifts.map(s => s.id));
    }
  };

  const handleBulkDelete = () => {
    if (selectedShifts.length === 0) return;
    if (confirm(`Tem certeza que deseja eliminar ${selectedShifts.length} plantões selecionados?`)) {
      bulkDeleteMutation.mutate(selectedShifts);
    }
  };

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-slate-400 dark:text-slate-500 font-bold">A carregar plantões...</p>
        </div>
      </div>
    );
  }

  const todayStr = dataHoje();
  const todayShifts = filteredShifts.filter(s => s.date === todayStr);
  const upcomingShifts = filteredShifts.filter(s => s.date > todayStr).sort((a, b) => a.date.localeCompare(b.date));
  const nextShift = upcomingShifts[0];

  const ultimoPlantaoDeHoje = [...todayShifts].sort((a, b) => ordemDoTurno(a) - ordemDoTurno(b)).pop();
  const proximoDoDia = ultimoPlantaoDeHoje ? proximoPlantao(filteredShifts, ultimoPlantaoDeHoje) : null;
  const proximoDoDetalhe = viewDetailsShift ? proximoPlantao(shifts, viewDetailsShift) : null;

  const isViewer = user?.role === 'viewer';

  const exportToCSV = () => {
    const headers = ['Data', 'Hospital', 'Médico', 'Especialidade', 'Tipo', 'Horas', 'Valor', 'Status'];
    const rows = filteredShifts.map(s => [
      new Date(s.date + 'T00:00:00').toLocaleDateString('pt-PT'),
      s.hospital,
      s.doctor_name,
      s.shift_type,
      s.shift_type,
      '-',
      `R$ ${s.value.toFixed(2)}`,
      s.status
    ]);
    
    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `plantoes_${monthNames[currentMonth]}_${currentYear}.csv`;
    link.click();
  };

  return (
    <div className="animate-in fade-in duration-300">
      <Toast message={message?.text} type={message?.type} />

      {todayShifts.length > 0 ? (
        <div className="bg-gradient-to-r from-red-500 to-rose-600 dark:from-red-600 dark:to-rose-700 text-white p-4 rounded-2xl mb-6 shadow-lg dark:shadow-red-900/30 animate-pulse">
          <div className="flex items-center gap-3">
            <div className="w-3 h-3 bg-white rounded-full animate-ping"></div>
            <div className="flex-1">
              <p className="font-black text-sm uppercase tracking-wide">Hoje está de plantão!</p>
              <p className="text-xs opacity-90 mt-1">Médicos de serviço:</p>
              <div className="divide-y divide-white/25">
                {todayShifts.map((s) => (
                  <ResumoPlantaoHoje key={s.id} shift={s} />
                ))}
              </div>
              {proximoDoDia && (
                <p className="text-xs mt-2 bg-white/15 rounded-xl px-3 py-2">
                  Passagem de plantão · próximo: <strong>{proximoDoDia.doctor_name}</strong> • {proximoDoDia.shift_type} • {proximoDoDia.hospital} •{' '}
                  {new Date(proximoDoDia.date + 'T00:00:00').toLocaleDateString('pt-PT', { day: 'numeric', month: 'long' })}
                </p>
              )}
              <CirurgiasDoDia cirurgias={cirurgiasHoje} medico={filterDoctor} />
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-gradient-to-r from-blue-500 to-indigo-600 dark:from-blue-600 dark:to-indigo-700 text-white p-4 rounded-2xl mb-6 shadow-lg dark:shadow-blue-900/30">
          <div className="flex items-center gap-3">
            <div className="w-3 h-3 bg-white rounded-full"></div>
            <div className="flex-1">
              <p className="font-black text-sm uppercase tracking-wide">
                {filterDoctor !== 'TODOS' ? `${filterDoctor} está de folga hoje.` : 'Hoje está de folga!'}
              </p>
              {nextShift && (
                <p className="text-xs opacity-90 mt-2">
                  Próximo plantão: {new Date(nextShift.date + 'T00:00:00').toLocaleDateString('pt-PT', { day: 'numeric', month: 'long' })} • <strong>{nextShift.doctor_name}</strong> em {nextShift.hospital} ({nextShift.shift_type})
                </p>
              )}
              <CirurgiasDoDia cirurgias={cirurgiasHoje} medico={filterDoctor} />
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-4 mb-8">
        <div className="flex items-center gap-3 bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-md">
          <button
            onClick={handlePreviousMonth}
            className="p-2 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl transition-colors"
          >
            <svg className="w-6 h-6 text-slate-700 dark:text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          
          <div className="flex flex-1 min-w-0 flex-col items-start text-left">
            <h2 className="text-2xl font-black text-slate-900 dark:text-white uppercase tracking-wide">
              {monthNames[currentMonth]} {currentYear}
            </h2>
            <span className="mt-1 px-3 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 text-xs font-black uppercase tracking-widest">
              {contagemDoMes.plantoes} {contagemDoMes.plantoes === 1 ? 'plantão' : 'plantões'}
              {contagemDoMes.consultas > 0 ? ` · ${contagemDoMes.consultas} consultas` : ''}
              <span className="ml-1 font-bold normal-case tracking-normal text-blue-600/80 dark:text-blue-300/80">
                ({formatarHoras(resumoHoras.horas)}h)
              </span>
            </span>
            {(contaPlantoes.seis > 0 || contaPlantoes.doze > 0) && (
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700 text-[10px] font-black uppercase tracking-wide text-slate-600 dark:text-slate-300">
                  {contaPlantoes.seis} {contaPlantoes.seis === 1 ? 'plantão' : 'plantões'} de 6h
                </span>
                <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700 text-[10px] font-black uppercase tracking-wide text-slate-600 dark:text-slate-300">
                  {contaPlantoes.doze} {contaPlantoes.doze === 1 ? 'plantão' : 'plantões'} de 12h
                </span>
                <span className="px-2.5 py-1 rounded-md bg-blue-600 dark:bg-blue-500 text-white text-sm font-black uppercase tracking-wide">
                  = {formatarHoras(contaPlantoes.equivalente)} {contaPlantoes.equivalente === 1 ? 'plantão' : 'plantões'} de 12h
                </span>
              </div>
            )}
          </div>
          
          <div className="flex gap-2 items-center">
            <div className="flex gap-1 bg-slate-100 dark:bg-slate-700 p-1 rounded-xl">
              {[
                { valor: 'mes', rotulo: 'Mês completo' },
                { valor: 'lista', rotulo: 'Lista' },
              ].map(opcao => (
                <button
                  key={opcao.valor}
                  onClick={() => setModoAgenda(opcao.valor)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-black uppercase tracking-widest transition-colors ${
                    modoAgenda === opcao.valor
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600'
                  }`}
                >
                  {opcao.rotulo}
                </button>
              ))}
            </div>
            <button
              onClick={handleToday}
              className="px-4 py-2 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 rounded-xl font-bold text-sm hover:bg-blue-200 dark:hover:bg-blue-900/50 transition-colors"
            >
              Hoje
            </button>
            <button
              onClick={handleNextMonth}
              className="p-2 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl transition-colors"
            >
              <svg className="w-6 h-6 text-slate-700 dark:text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </div>
        </div>

        <div className="flex gap-2 items-center flex-wrap">
            {!isViewer && selectedShifts.length > 0 && (
              <button
                onClick={handleBulkDelete}
                className="flex items-center gap-2 bg-red-600 dark:bg-red-500 text-white px-4 py-2 rounded-xl font-bold text-xs uppercase hover:bg-red-700 dark:hover:bg-red-600 transition-colors shadow-md"
              >
                <X size={16} /> Eliminar {selectedShifts.length}
              </button>
            )}
            {!isViewer && (
              <button
                onClick={exportToCSV}
                className="flex items-center gap-2 bg-green-600 dark:bg-green-500 text-white px-4 py-2 rounded-xl font-bold text-xs uppercase hover:bg-green-700 dark:hover:bg-green-600 transition-colors shadow-md"
              >
                <Download size={16} /> Exportar CSV
              </button>
            )}
            {!isViewer && (
              <button
                onClick={() => setIsImportOpen(true)}
                className="flex items-center gap-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 px-4 py-2 rounded-xl font-bold text-xs uppercase hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors shadow-md"
              >
                <FileSpreadsheet size={16} /> Importar do Sheets
              </button>
            )}
          
          <div className="flex gap-1 bg-slate-100 dark:bg-slate-800 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-700 w-fit">
            {[
              { valor: 'TODAS', rotulo: 'Todos' },
              { valor: '6h', rotulo: '6h' },
              { valor: '12h', rotulo: '12h' },
            ].map(opcao => (
              <button
                key={opcao.valor}
                onClick={() => setFilterDuracao(opcao.valor)}
                className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-colors ${
                  filterDuracao === opcao.valor
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {opcao.rotulo}
              </button>
            ))}
          </div>

          {meuMedico && (
            <div className="flex gap-1 bg-slate-100 dark:bg-slate-800 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-700 w-fit">
              {[
                { valor: meuMedico, rotulo: 'Só os meus' },
                { valor: 'TODOS', rotulo: 'Todos' },
              ].map(opcao => (
                <button
                  key={opcao.rotulo}
                  onClick={() => setFilterDoctor(opcao.valor)}
                  className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-widest transition-colors ${
                    (opcao.valor === 'TODOS' ? !soMeus : soMeus)
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {opcao.rotulo}
                </button>
              ))}
            </div>
          )}

          <div className="flex gap-2 bg-slate-100 dark:bg-slate-800 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-700 w-fit">
            <div className="p-2 text-slate-400 dark:text-slate-500"><Filter size={16}/></div>
            <select 
              value={filterDoctor} 
              onChange={e => setFilterDoctor(e.target.value)}
              className="bg-transparent text-xs font-black uppercase tracking-widest border-none focus:ring-0 cursor-pointer text-slate-600 dark:text-slate-300 pr-8"
            >
              <option value="TODOS">TODOS MÉDICOS</option>
              {doctors.map(d => <option key={d.id} value={d.full_name}>{d.full_name}</option>)}
            </select>
          </div>
          
          <div className="flex gap-2 bg-slate-100 dark:bg-slate-800 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-700 w-fit">
            <div className="p-2 text-slate-400 dark:text-slate-500"><Filter size={16}/></div>
            <select 
              value={filterWeek} 
              onChange={e => setFilterWeek(e.target.value)}
              className="bg-transparent text-xs font-black uppercase tracking-widest border-none focus:ring-0 cursor-pointer text-slate-600 dark:text-slate-300 pr-8"
            >
              <option value="TODAS">TODAS SEMANAS</option>
              <option value="1">SEMANA 1</option>
              <option value="2">SEMANA 2</option>
              <option value="3">SEMANA 3</option>
              <option value="4">SEMANA 4</option>
              <option value="5">SEMANA 5</option>
            </select>
          </div>
          
          <div className="flex gap-2 bg-slate-100 dark:bg-slate-800 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-700 w-fit">
            <div className="p-2 text-slate-400 dark:text-slate-500"><Filter size={16}/></div>
            <select 
              value={filterHospital} 
              onChange={e => setFilterHospital(e.target.value)}
              className="bg-transparent text-xs font-black uppercase tracking-widest border-none focus:ring-0 cursor-pointer text-slate-600 dark:text-slate-300 pr-8"
            >
              <option value="TODOS">TODOS HOSPITAIS</option>
              {hospitals.map(h => <option key={h.id} value={h.name}>{h.name}</option>)}
            </select>
          </div>

          <div className="flex gap-2 bg-slate-100 dark:bg-slate-800 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-700 w-fit">
            <div className="p-2 text-slate-400 dark:text-slate-500"><Filter size={16}/></div>
            <select 
              value={filterSpecialty} 
              onChange={e => setFilterSpecialty(e.target.value)}
              className="bg-transparent text-xs font-black uppercase tracking-widest border-none focus:ring-0 cursor-pointer text-slate-600 dark:text-slate-300 pr-8"
            >
              <option value="TODAS">TODAS ESPECIALIDADES</option>
              {specialties.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>

          <div className="flex gap-2 bg-slate-100 dark:bg-slate-800 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-700 w-fit">
            <div className="p-2 text-slate-400 dark:text-slate-500"><Filter size={16}/></div>
            <select
              value={filterTipo}
              onChange={e => setFilterTipo(e.target.value)}
              className="bg-transparent text-xs font-black uppercase tracking-widest border-none focus:ring-0 cursor-pointer text-slate-600 dark:text-slate-300 pr-8"
            >
              <option value="TODOS">TODOS OS TIPOS</option>
              {tiposDePlantao.map(tipo => <option key={tipo} value={tipo}>{tipo}</option>)}
            </select>
          </div>

          <div className="flex gap-2 bg-slate-100 dark:bg-slate-800 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-700 w-fit">
            <div className="p-2 text-slate-400 dark:text-slate-500"><Filter size={16}/></div>
            <select
              value={filterPagamento}
              onChange={e => setFilterPagamento(e.target.value)}
              className="bg-transparent text-xs font-black uppercase tracking-widest border-none focus:ring-0 cursor-pointer text-slate-600 dark:text-slate-300 pr-8"
            >
              <option value="TODOS">SUS E CONVÊNIO</option>
              <option value="SUS">SUS</option>
              <option value="CONVENIO">CONVÊNIO</option>
            </select>
          </div>
        </div>
      </div>

      {!isViewer && (
        <div className="mb-6">
          <GoogleCalendarSync
            sincronizando={sincronizando}
            ultimaSincronizacao={ultimaSincronizacao}
            resumo={resumo}
            erro={erro}
            onSincronizar={sincronizar}
          />
        </div>
      )}

      {user?.role === 'admin' && <WhatsAppTeste />}

      <AlertasAgenda
        shifts={shifts}
        cirurgiasHoje={cirurgiasHoje}
        medico={filterDoctor}
      />

      {sincronizando && (
        <div className="mb-4 flex items-center gap-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-200 px-4 py-3 rounded-2xl">
          <div className="w-3 h-3 border-2 border-amber-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-black uppercase tracking-widest">
            Sincronização em curso — as edições da agenda estão temporariamente bloqueadas
          </p>
        </div>
      )}

      <div className={sincronizando ? 'pointer-events-none opacity-60 transition-opacity' : ''}>
      <CalendarView 
        calendarDays={calendarDays}
        currentMonth={currentMonth}
        currentYear={currentYear}
        onDayClick={isViewer ? null : handleDayClick}
        onDeleteShift={isViewer ? null : handleDeleteShift}
        onUpdateShiftDate={isViewer ? null : handleUpdateShiftDate}
        selectedShifts={selectedShifts}
        onToggleSelect={isViewer ? null : toggleSelectShift}
        onToggleSelectAll={isViewer ? null : toggleSelectAll}
        onViewShiftDetails={(shift) => setViewDetailsShift(shift)}
        surgeries={filteredSurgeries}
        onDeleteSurgery={handleDeleteSurgery}
        onUpdateSurgeryDate={handleUpdateSurgeryDate}
        onViewSurgery={setViewSurgery}
        isViewer={isViewer}
        modoAgenda={modoAgenda}
      />
      </div>


      <ShiftModal 
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingShift(null);
        }}
        onSave={async (data) => {
          const sincronizados = [];
          if (editingShift) {
            const atualizado = await updateShiftMutation.mutateAsync({ id: editingShift.id, data });
            sincronizados.push({ ...data, ...(atualizado || {}) });
          } else if (Array.isArray(data)) {
            const criados = await bulkCreateShiftMutation.mutateAsync(data);
            const lista = Array.isArray(criados) ? criados : data;
            sincronizados.push(...lista);
          } else {
            const criado = await createShiftMutation.mutateAsync(data);
            sincronizados.push(criado || data);
          }

          for (const shift of sincronizados) {
            await sincronizarConsultaNoProcedimento(shift);
          }
          if (sincronizados.some(s => s.period === 'consultas')) {
            queryClient.invalidateQueries({ queryKey: ['procedimentos'] });
          }
          setEditingShift(null);
        }}
        onSaveProcedure={async (data) => {
          await base44.entities.Procedimento.create(data);
          queryClient.invalidateQueries({ queryKey: ['procedimentos'] });
          queryClient.invalidateQueries({ queryKey: ['cirurgias-data'] });
          queryClient.invalidateQueries({ queryKey: ['cirurgias-agenda'] });
          queryClient.invalidateQueries({ queryKey: ['finance'] });
          setIsModalOpen(false);
          setEditingShift(null);
          showToast('Cirurgia guardada na agenda!');
        }}
        doctors={doctors}
        hospitals={hospitals}
        initialDate={selectedDate}
        editingShift={editingShift}
      />

      <SurgeryModal
        surgery={viewSurgery}
        isOpen={!!viewSurgery}
        onClose={() => setViewSurgery(null)}
        doctors={doctors}
        hospitals={hospitals}
        onSave={handleSaveSurgery}
        onDelete={(surgery) => {
          setViewSurgery(null);
          handleDeleteSurgery(surgery);
        }}
        onGoToProcedimentos={() => navigate(createPageUrl('Procedimentos'))}
        isViewer={isViewer}
      />

      <DeleteConfirmation 
        isOpen={deleteConfirmation.isOpen}
        name={deleteConfirmation.name}
        onConfirm={() => (
          deleteConfirmation.kind === 'surgery'
            ? deleteSurgeryMutation.mutate(deleteConfirmation.id)
            : deleteShiftMutation.mutate(deleteConfirmation.id)
        )}
        onCancel={() => setDeleteConfirmation({ isOpen: false, id: '', name: '' })}
      />

      <ShiftDetailsModal 
        shift={viewDetailsShift}
        isOpen={!!viewDetailsShift}
        onClose={() => setViewDetailsShift(null)}
        onEdit={(shift) => {
          setEditingShift(shift);
          setIsModalOpen(true);
        }}
        onDelete={handleDeleteShift}
        isViewer={isViewer}
        proximo={proximoDoDetalhe}
      />

      <ImportarPlantoesSheets
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        hospitals={hospitals}
        mes={`${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`}
        onImportado={async (resultado) => {
          const mesExibido = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`;
          const meses = resultado.meses || [];
          const mesDestino = meses.includes(mesExibido) ? mesExibido : meses[0];
          if (mesDestino) {
            const [ano, mes] = mesDestino.split('-').map(Number);
            setCurrentYear(ano);
            setCurrentMonth(mes - 1);
          }
          await queryClient.invalidateQueries({ queryKey: ['shifts'] }, { throwOnError: true });
          queryClient.invalidateQueries({ queryKey: ['finance'] });
          const { criados = 0, atualizados = 0, removidos = 0 } = resultado;
          showToast(criados || atualizados || removidos
            ? `${criados} criados · ${atualizados} atualizados · ${removidos} removidos da escala.`
            : 'A escala já estava atualizada; exibindo o mês da planilha.');
        }}
      />
    </div>
  );
}