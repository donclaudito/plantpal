import React from 'react';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { dataLegivel } from '@/lib/conciliacaoPix';

const money = (value) => (Number(value) || 0).toFixed(2);

function Field({ label, children }) {
  return (
    <div>
      <label className="block text-xs font-black text-slate-600 uppercase mb-2">{label}</label>
      {children}
    </div>
  );
}

export default function PixReceiptReview({
  form,
  onChange,
  doctors,
  hospitals,
  competencias,
  matched,
  candidatos = [],
  sugestoes = [],
  textoRecibo = '',
  formatMonth,
  recebidoAnterior = 0,
  duplicata = null,
}) {
  const competenceOptions = Array.from(new Set([...(competencias || []), form.mes_competencia].filter(Boolean)));
  const expected = matched ? matched.valorLiquido ?? matched.valor_liquido ?? 0 : null;
  const totalRecebido = Math.round(((Number(recebidoAnterior) || 0) + (Number(form.valor_pago) || 0)) * 100) / 100;
  const difference = expected === null ? 0 : Math.round((totalRecebido - expected) * 100) / 100;
  const saldoRestante = expected === null ? 0 : Math.max(Math.round((expected - totalRecebido) * 100) / 100, 0);
  const nomeHospital = (deposit) =>
    deposit.hospitalName || deposit.hospital_name ||
    hospitals.find((hospital) => hospital.id === (deposit.hospitalId || deposit.hospital_id))?.name ||
    'hospital não informado';
  const hospitalSugerido = sugestoes.find((hospital) => hospital.id === form.hospital_id);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Field label="Valor recebido (R$)">
          <Input
            type="number"
            step="0.01"
            min="0"
            value={form.valor_pago}
            onChange={(e) => onChange({ valor_pago: e.target.value })}
          />
        </Field>

        <Field label="Data do depósito (Pix)">
          <Input
            type="date"
            value={form.data_pagamento}
            onChange={(e) => onChange({ data_pagamento: e.target.value })}
            className={form.data_pagamento ? '' : 'border-amber-400'}
          />
          {!form.data_pagamento && (
            <p className="mt-1 text-[11px] font-bold text-amber-700">
              Data não identificada no comprovante. Confira o recibo e informe antes de salvar.
            </p>
          )}
        </Field>

        <Field label="Mês de depósito">
          <Input
            type="month"
            value={form.mes_deposito}
            onChange={(e) => onChange({ mes_deposito: e.target.value })}
          />
          <p className="mt-1 text-[11px] text-slate-500">
            Data exata do Pix: {form.data_pagamento ? dataLegivel(form.data_pagamento) : 'não identificada'}
          </p>
        </Field>

        <Field label="Médico">
          <Select value={form.doctor_id} onValueChange={(value) => onChange({ doctor_id: value })}>
            <SelectTrigger>
              <SelectValue placeholder="Selecione o médico" />
            </SelectTrigger>
            <SelectContent>
              {doctors.map((doctor) => (
                <SelectItem key={doctor.id} value={doctor.id}>{doctor.full_name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field label="Hospital">
          <Select value={form.hospital_id} onValueChange={(value) => onChange({ hospital_id: value })}>
            <SelectTrigger>
              <SelectValue placeholder="Selecione o hospital" />
            </SelectTrigger>
            <SelectContent>
              {hospitals.map((hospital) => (
                <SelectItem key={hospital.id} value={hospital.id}>{hospital.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field label="Mês de competência">
          <Select value={form.mes_competencia} onValueChange={(value) => onChange({ mes_competencia: value })}>
            <SelectTrigger>
              <SelectValue placeholder="Selecione a competência" />
            </SelectTrigger>
            <SelectContent>
              {competenceOptions.map((competencia) => (
                <SelectItem key={competencia} value={competencia}>{formatMonth(competencia)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field label="Identificador da transação (opcional)">
          <Input
            value={form.identificador || ''}
            onChange={(e) => onChange({ identificador: e.target.value })}
            placeholder="ID / end-to-end do comprovante"
          />
        </Field>

        <Field label="Tipo de Pix">
          <select
            value={form.tipo || ''}
            onChange={(e) => onChange({ tipo: e.target.value })}
            className="w-full h-9 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="recebido">Recebido (entra na receita)</option>
            <option value="enviado">Enviado (não é receita)</option>
            <option value="">Não confirmado</option>
          </select>
        </Field>
      </div>

      {duplicata && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p className="text-sm font-black text-amber-800 flex items-center gap-2">
            <AlertTriangle size={16} className="text-amber-600" />
            Possível Pix duplicado
          </p>
          <p className="mt-1 text-sm text-amber-800">
            Já existe um recebimento com {duplicata.identificador ? 'o mesmo identificador' : 'o mesmo médico, hospital, competência, valor e data'}
            {duplicata.data_pagamento ? ` (${duplicata.data_pagamento})` : ''}. Confirme abaixo apenas se for um recebimento diferente.
          </p>
        </div>
      )}

      {(form.pagador || form.recebedor) && (
        <p className="text-xs text-slate-500 flex items-center gap-2">
          <Info size={14} />
          Recibo: {form.pagador || 'pagador não identificado'} → {form.recebedor || 'recebedor não identificado'}
        </p>
      )}

      {hospitalSugerido && (
        <p className="text-xs text-slate-500 flex items-center gap-2">
          <Info size={14} />
          Hospital definido pelo nome do comprovante: {hospitalSugerido.name}. Confirme se estiver correto.
        </p>
      )}

      {matched ? (
        <div className={`rounded-xl border p-4 space-y-1 ${difference === 0 ? 'bg-green-50 border-green-200' : 'bg-yellow-50 border-yellow-200'}`}>
          <p className="text-sm font-black text-slate-900 flex items-center gap-2">
            {difference === 0 ? <CheckCircle2 size={16} className="text-green-600" /> : <AlertTriangle size={16} className="text-yellow-600" />}
            Depósito: {formatMonth(matched.mesCompetencia || matched.mes_competencia)} · previsto R$ {money(expected)}
          </p>
          <p className="text-xs font-bold text-slate-500">
            Data do depósito (Pix): {form.data_pagamento ? dataLegivel(form.data_pagamento) : 'não identificada'}
          </p>
          <p className="text-sm text-slate-600">
            Já recebido: R$ {money(recebidoAnterior)} · este Pix: R$ {money(form.valor_pago)}
          </p>
          <p className="text-sm text-slate-600">
            Total recebido: <strong className="text-slate-800">R$ {money(totalRecebido)}</strong>
            {difference === 0
              ? ' · pago conforme previsto'
              : ` · ${difference > 0 ? 'recebido a mais' : 'recebido a menos'} de R$ ${money(Math.abs(difference))}`}
          </p>
          {saldoRestante > 0 && (
            <p className="text-xs font-bold text-amber-700">Saldo restante a receber: R$ {money(saldoRestante)}</p>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {!form.hospital_id && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-2">
              <p className="text-sm font-black text-amber-800 flex items-center gap-2">
                <AlertTriangle size={16} className="text-amber-600" />
                Hospital não identificado
              </p>
              <p className="text-sm text-amber-800">
                Sem o hospital não é possível concluir se existe depósito correspondente. Os depósitos abaixo são apenas possibilidades.
              </p>
              {sugestoes.length > 0 && (
                <div>
                  <p className="text-xs font-black uppercase text-amber-800">
                    Nome no comprovante: {textoRecibo}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {sugestoes.map((hospital) => (
                      <Button
                        key={hospital.id}
                        size="sm"
                        variant="outline"
                        onClick={() => onChange({ hospital_id: hospital.id })}
                      >
                        Usar {hospital.name}
                      </Button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {candidatos.length > 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-sm font-black text-slate-900">
                Depósitos deste médico em {formatMonth(form.mes_competencia)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Não são vinculados automaticamente: só o hospital confirma a correspondência.
              </p>
              <ul className="mt-3 divide-y divide-slate-200">
                {candidatos.map((deposit, indice) => (
                  <li key={indice} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                    <span className="font-bold text-slate-800">{nomeHospital(deposit)}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${deposit.status === 'Pago' ? 'bg-green-100 text-green-700' : 'bg-blue-100 text-blue-700'}`}>
                      {deposit.status === 'Pago' ? 'Pago' : 'Pendente'}
                    </span>
                    <span className="text-xs text-slate-500">
                      líquido R$ {money(deposit.valorLiquido ?? deposit.valor_liquido ?? 0)}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      className="ml-auto"
                      onClick={() => onChange({ hospital_id: deposit.hospitalId || deposit.hospital_id })}
                    >
                      Relacionar a este depósito
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            form.hospital_id && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-sm text-slate-600">
                  Nenhum depósito calculado para este médico, hospital e competência. Será criado um novo registro com o valor recebido — confirme abaixo antes de salvar.
                </p>
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
}