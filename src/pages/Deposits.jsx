import React, { useState, useMemo } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Upload, MessageSquare } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import jsPDF from 'jspdf';
import { formatQuantity } from '@/lib/quantity';
import PixReceiptImport from '@/components/deposits/PixReceiptImport';
import DepositoLinha from '@/components/deposits/DepositoLinha';
import PixSemDeposito from '@/components/deposits/PixSemDeposito';
import { chaveDeposito, conciliarDeposito, pagamentosSemDeposito } from '@/lib/conciliacaoPix';
import { MEDICO_PADRAO } from '@/lib/defaultDoctor';

// Filtro pelo status da conciliação entre o líquido previsto e os Pix recebidos.
const FILTROS_STATUS = [
  { valor: 'all', rotulo: 'Todos' },
  { valor: 'pendente', rotulo: 'Pendentes' },
  { valor: 'parcial', rotulo: 'Parciais' },
  { valor: 'pago', rotulo: 'Pagos' },
  { valor: 'pago_diferenca', rotulo: 'Pagos com diferença' },
];

export default function Deposits() {
  const queryClient = useQueryClient();
  const currentDate = new Date();
  const currentMonth = currentDate.getMonth();
  const currentYear = currentDate.getFullYear();

  const [filterDoctor, setFilterDoctor] = useState(MEDICO_PADRAO);
  const [filterHospital, setFilterHospital] = useState('all');
  const [filterCompetencia, setFilterCompetencia] = useState(`${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`);
  const [filterDeposito, setFilterDeposito] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [selectedDeposit, setSelectedDeposit] = useState(null);
  const [holeritePdfUrl, setHoleritePdfUrl] = useState(null);
  const [showAdminPrompt, setShowAdminPrompt] = useState(false);
  const [adminPassword, setAdminPassword] = useState('');
  const [uploadingPix, setUploadingPix] = useState(null);
  const [comprovanteUrl, setComprovanteUrl] = useState(null);
  const [comprovanteDeposit, setComprovanteDeposit] = useState(null);
  const [showImport, setShowImport] = useState(false);

  const { data: user } = useQuery({
    queryKey: ['user'],
    queryFn: () => base44.auth.me(),
  });

  const { data: financialData, isPending: loadingFinance, error: financeError, refetch: reloadFinance } = useQuery({
    queryKey: ['finance', 'deposits', user?.email, filterDoctor, filterHospital],
    queryFn: async () => (await base44.functions.invoke('getShiftFinance', { allMonths: true, doctor: filterDoctor, hospital: filterHospital })).data,
    enabled: !!user,
  });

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

  const { data: savedDeposits = [] } = useQuery({
    queryKey: ['deposits', user?.email],
    queryFn: () => base44.entities.Deposit.list('-created_date'),
    enabled: !!user,
  });

  const { data: pagamentos = [] } = useQuery({
    queryKey: ['pagamentos-pix', user?.email],
    queryFn: () => base44.entities.PagamentoPix.list('-data_pagamento'),
    enabled: !!user,
  });

  const depositsData = useMemo(() => (financialData?.deposits || []).map(calc => {
    const saved = savedDeposits.find(s => s.doctor_id === calc.doctorId && s.hospital_id === calc.hospitalId && s.mes_competencia === calc.mesCompetencia);
    return saved ? { ...calc, ...saved, isSaved: true } : { ...calc, isSaved: false };
  }), [financialData, savedDeposits]);

  const filteredDeposits = depositsData.filter(d => (filterCompetencia === 'all' || d.mesCompetencia === filterCompetencia) && (filterDeposito === 'all' || d.mesDeposito === filterDeposito));

  const registrarPagamentoPix = async (payload) => {
    await base44.entities.PagamentoPix.create(payload);
    queryClient.invalidateQueries({ queryKey: ['pagamentos-pix'] });
  };

  const handlePixUpload = async (deposito, file) => {
    setUploadingPix(deposito);
    try {
      const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file });
      const conciliacao = conciliarDeposito(deposito, pagamentos);
      const valor = conciliacao.saldoRestante > 0 ? conciliacao.saldoRestante : conciliacao.previsto;
      await base44.entities.PagamentoPix.create({
        deposit_key: chaveDeposito(deposito),
        deposit_id: deposito.id || '',
        doctor_id: deposito.doctorId || deposito.doctor_id,
        doctor_name: deposito.doctorName || deposito.doctor_name,
        hospital_id: deposito.hospitalId || deposito.hospital_id,
        hospital_name: deposito.hospitalName || deposito.hospital_name,
        mes_competencia: deposito.mesCompetencia || deposito.mes_competencia,
        mes_deposito: deposito.mesDeposito || deposito.mes_deposito,
        valor,
        data_pagamento: new Date().toISOString().slice(0, 10),
        comprovante_url: file_uri,
        origem: 'manual',
      });
      queryClient.invalidateQueries({ queryKey: ['pagamentos-pix'] });
    } finally {
      setUploadingPix(null);
    }
  };

  const generateHolerite = (deposit) => {
    const doc = new jsPDF();

    doc.setFontSize(20);
    doc.text('HOLERITE DE PAGAMENTO', 105, 20, { align: 'center' });

    doc.setFontSize(12);
    doc.text(`Mês de Competência: ${formatMonth(deposit.mesCompetencia || deposit.mes_competencia)}`, 20, 40);
    doc.text(`Mês de Depósito: ${formatMonth(deposit.mesDeposito || deposit.mes_deposito)}`, 20, 50);

    doc.setFontSize(14);
    doc.text('DADOS DO MÉDICO', 20, 70);
    doc.setFontSize(11);
    doc.text(`Nome: ${deposit.doctorName || deposit.doctor_name}`, 20, 80);
    doc.text(`Hospital: ${deposit.hospitalName || deposit.hospital_name}`, 20, 90);

    doc.setFontSize(14);
    doc.text('RESUMO FINANCEIRO', 20, 110);
    doc.setFontSize(11);
    doc.text(`Número de Plantões: ${formatQuantity(deposit.numPlantoes || deposit.num_plantoes)}`, 20, 120);
    doc.text(`Valor Bruto: R$ ${((deposit.valorBruto ?? deposit.valor_bruto) || 0).toFixed(2)}`, 20, 130);

    let yPos = 150;
    doc.setFontSize(14);
    doc.text('DESCONTOS', 20, yPos);
    yPos += 10;
    doc.setFontSize(11);

    const descontos = deposit.descontosDetalhados || deposit.descontos_detalhados || [];
    if (descontos.length > 0) {
      descontos.forEach(desc => {
        const descText = desc.tipo === 'percentual' 
          ? `${desc.descricao} (${desc.valor_config}%): R$ ${desc.valor_calculado.toFixed(2)}`
          : `${desc.descricao}: R$ ${desc.valor_calculado.toFixed(2)}`;
        doc.text(descText, 20, yPos);
        yPos += 10;
      });
    }

    yPos += 10;
    doc.text(`Total de Descontos: R$ ${((deposit.valorDescontos ?? deposit.valor_descontos) || 0).toFixed(2)}`, 20, yPos);

    yPos += 20;
    doc.setFontSize(16);
    doc.text(`VALOR LÍQUIDO A PAGAR: R$ ${((deposit.valorLiquido ?? deposit.valor_liquido) || 0).toFixed(2)}`, 20, yPos);

    const pdfOutput = doc.output('datauristring');
    setHoleritePdfUrl(pdfOutput);
    setSelectedDeposit(deposit);
  };

  const sendWhatsApp = () => {
    if (!selectedDeposit) return;
    
    const descontos = selectedDeposit.descontosDetalhados || selectedDeposit.descontos_detalhados || [];
    let descontosText = '';
    if (descontos.length > 0) {
      descontosText = '\n\n📋 *DESCONTOS APLICADOS:*\n' + descontos.map(desc => {
        const descText = desc.tipo === 'percentual' 
          ? `  • ${desc.descricao} (${desc.valor_config}%): R$ ${desc.valor_calculado.toFixed(2)}`
          : `  • ${desc.descricao}: R$ ${desc.valor_calculado.toFixed(2)}`;
        return descText;
      }).join('\n');
    }
    
    const dataPagamento = selectedDeposit.data_pagamento 
      ? `\n📅 Data do Pagamento: ${new Date(selectedDeposit.data_pagamento).toLocaleDateString('pt-BR')}`
      : '';
    
    const message = `🏥 *HOLERITE DE PAGAMENTO*

👤 *Médico(a):* ${selectedDeposit.doctorName || selectedDeposit.doctor_name}
🏥 *Hospital:* ${selectedDeposit.hospitalName || selectedDeposit.hospital_name}
📆 *Mês de Competência:* ${formatMonth(selectedDeposit.mesCompetencia || selectedDeposit.mes_competencia)}
📆 *Mês de Depósito:* ${formatMonth(selectedDeposit.mesDeposito || selectedDeposit.mes_deposito)}

━━━━━━━━━━━━━━━━━━━━━━

💼 *RESUMO FINANCEIRO:*
  • Número de Plantões: ${formatQuantity(selectedDeposit.numPlantoes || selectedDeposit.num_plantoes)}
  • Valor Bruto: R$ ${((selectedDeposit.valorBruto ?? selectedDeposit.valor_bruto) || 0).toFixed(2)}${descontosText}

━━━━━━━━━━━━━━━━━━━━━━

📊 *Total de Descontos:* R$ ${((selectedDeposit.valorDescontos ?? selectedDeposit.valor_descontos) || 0).toFixed(2)}

💰 *VALOR LÍQUIDO A PAGAR:* R$ ${((selectedDeposit.valorLiquido ?? selectedDeposit.valor_liquido) || 0).toFixed(2)}${dataPagamento}

━━━━━━━━━━━━━━━━━━━━━━

Qualquer dúvida, estamos à disposição! 🙂`;

    const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
    
    window.open(whatsappUrl, '_blank');
    setShowAdminPrompt(false);
    setAdminPassword('');
  };

  const conciliacoes = useMemo(() => {
    const mapa = {};
    filteredDeposits.forEach((deposito) => {
      mapa[chaveDeposito(deposito)] = conciliarDeposito(deposito, pagamentos);
    });
    return mapa;
  }, [filteredDeposits, pagamentos]);

  const depositsVisiveis = useMemo(
    () => filteredDeposits.filter((deposito) => filterStatus === 'all' || conciliacoes[chaveDeposito(deposito)]?.status === filterStatus),
    [filteredDeposits, conciliacoes, filterStatus]
  );

  const rotuloStatus = FILTROS_STATUS.find((item) => item.valor === filterStatus)?.rotulo || '';

  const pixSemDeposito = useMemo(
    () => pagamentosSemDeposito(pagamentos, filteredDeposits),
    [pagamentos, filteredDeposits]
  );

  const availableCompetencias = financialData?.availableMonths || [];

  const availableDepositos = useMemo(() => {
    const depositos = new Set();
    depositsData.forEach(d => {
      depositos.add(d.mesDeposito || d.mes_deposito);
    });
    return Array.from(depositos).sort().reverse();
  }, [depositsData]);

  const monthNames = [
    "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
    "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"
  ];

  const formatMonth = (monthStr) => {
    if (!monthStr) return '';
    const [year, month] = monthStr.split('-');
    return `${monthNames[parseInt(month) - 1]} ${year}`;
  };

  if (financeError) return <div className="p-6 space-y-3"><p role="alert" className="text-destructive">Não foi possível carregar os valores: {financeError.message}</p><Button onClick={() => reloadFinance()}>Tentar novamente</Button></div>;

  if (!user || loadingFinance) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-slate-400 font-bold">A carregar depósitos...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto p-6 space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-black text-slate-900">Depósitos</h1>
        <Button onClick={() => setShowImport((value) => !value)} className="gap-2 bg-green-600 hover:bg-green-700">
          <Upload size={16} />
          Importar Recibo PIX
        </Button>
      </div>

      {showImport && (
        <PixReceiptImport
          doctors={doctors}
          hospitals={hospitals}
          competencias={availableCompetencias}
          depositsData={depositsData}
          pagamentos={pagamentos}
          formatMonth={formatMonth}
          onSave={registrarPagamentoPix}
          onClose={() => setShowImport(false)}
        />
      )}

      <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-md">
        <h2 className="text-lg font-black text-slate-900 mb-4">Filtros</h2>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          <div>
            <label className="block text-xs font-black text-slate-600 uppercase mb-2">Médico</label>
            <Select value={filterDoctor} onValueChange={setFilterDoctor}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                {doctors.map(d => (
                  <SelectItem key={d.id} value={d.id}>{d.full_name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <label className="block text-xs font-black text-slate-600 uppercase mb-2">Hospital</label>
            <Select value={filterHospital} onValueChange={setFilterHospital}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                {hospitals.map(h => (
                  <SelectItem key={h.id} value={h.id}>{h.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <label className="block text-xs font-black text-slate-600 uppercase mb-2">Mês de Competência</label>
            <Select value={filterCompetencia} onValueChange={setFilterCompetencia}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                {availableCompetencias.map(comp => (
                  <SelectItem key={comp} value={comp}>{formatMonth(comp)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <label className="block text-xs font-black text-slate-600 uppercase mb-2">Mês de Depósito</label>
            <Select value={filterDeposito} onValueChange={setFilterDeposito}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                {availableDepositos.map(dep => (
                  <SelectItem key={dep} value={dep}>{formatMonth(dep)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <label className="block text-xs font-black text-slate-600 uppercase mb-2">Status</label>
            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {FILTROS_STATUS.map(item => (
                  <SelectItem key={item.valor} value={item.valor}>{item.rotulo}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-md overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-slate-100">
              <tr>
                <th className="px-6 py-4 text-left text-xs font-black text-slate-600 uppercase">Médico</th>
                <th className="px-6 py-4 text-left text-xs font-black text-slate-600 uppercase">Hospital</th>
                <th className="px-6 py-4 text-left text-xs font-black text-slate-600 uppercase">Competência</th>
                <th className="px-6 py-4 text-left text-xs font-black text-slate-600 uppercase">Mês do depósito · data</th>
                <th className="px-6 py-4 text-right text-xs font-black text-slate-600 uppercase">Nº Plantões</th>
                <th className="px-6 py-4 text-right text-xs font-black text-slate-600 uppercase">Previsto líquido</th>
                <th className="px-6 py-4 text-right text-xs font-black text-slate-600 uppercase">Recebido líquido</th>
                <th className="px-6 py-4 text-right text-xs font-black text-slate-600 uppercase">Diferença</th>
                <th className="px-6 py-4 text-center text-xs font-black text-slate-600 uppercase">Status</th>
                <th className="px-6 py-4 text-center text-xs font-black text-slate-600 uppercase">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {depositsVisiveis.map((deposit) => (
                <DepositoLinha
                  key={chaveDeposito(deposit)}
                  deposito={deposit}
                  conciliacao={conciliacoes[chaveDeposito(deposit)]}
                  formatMonth={formatMonth}
                  onHolerite={generateHolerite}
                  onPixUpload={handlePixUpload}
                  uploading={uploadingPix === deposit}
                />
              ))}
              {depositsVisiveis.length === 0 && (
                <tr>
                  <td colSpan="10" className="px-6 py-12 text-center text-slate-500">
                    {filterStatus === 'all'
                      ? 'Nenhum depósito encontrado para os filtros selecionados'
                      : `Nenhum depósito com status “${rotuloStatus}” para os filtros selecionados`}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <PixSemDeposito pagamentos={pixSemDeposito} formatMonth={formatMonth} />

      {holeritePdfUrl && selectedDeposit && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-md p-6">
          <h2 className="text-xl font-black text-slate-900 mb-4">
            Holerite de {selectedDeposit.doctorName || selectedDeposit.doctor_name} - {formatMonth(selectedDeposit.mesCompetencia || selectedDeposit.mes_competencia)}
          </h2>
          
          <div className="flex flex-col md:flex-row gap-4 mb-4">
            {!showAdminPrompt ? (
              <Button
                onClick={() => setShowAdminPrompt(true)}
                className="gap-2 bg-green-500 hover:bg-green-600"
              >
                <MessageSquare size={16} /> Enviar por WhatsApp
              </Button>
            ) : (
              <div className="flex gap-2 items-center flex-wrap">
                <Input
                  type="password"
                  placeholder="Senha Admin"
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  className="w-48"
                />
                <Button
                  onClick={() => {
                    if (adminPassword === 'claudito') {
                      sendWhatsApp();
                    } else {
                      alert('Senha incorreta!');
                    }
                  }}
                  className="bg-blue-500 hover:bg-blue-600"
                >
                  Confirmar
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    setShowAdminPrompt(false);
                    setAdminPassword('');
                  }}
                >
                  Cancelar
                </Button>
              </div>
            )}
          </div>

          <iframe src={holeritePdfUrl} width="100%" height="600px" className="border rounded-md"></iframe>
        </div>
      )}

      {comprovanteUrl && comprovanteDeposit && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-md p-6">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-xl font-black text-slate-900">
              Comprovante PIX - {comprovanteDeposit.doctorName || comprovanteDeposit.doctor_name}
            </h2>
            <Button
              variant="outline"
              onClick={() => {
                setComprovanteUrl(null);
                setComprovanteDeposit(null);
              }}
            >
              Fechar
            </Button>
          </div>
          
          <iframe src={comprovanteUrl} width="100%" height="600px" className="border rounded-md"></iframe>
        </div>
      )}
    </div>
  );
}