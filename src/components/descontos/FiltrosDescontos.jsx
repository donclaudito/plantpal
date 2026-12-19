import React from 'react';
import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const ORIGENS = [
  ['todos', 'Plantões, procedimentos e depósitos'],
  ['plantoes', 'Só plantões'],
  ['procedimentos', 'Só procedimentos'],
  ['depositos', 'Só depósitos'],
];

const rotuloMes = (chave) => {
  const [ano, mes] = String(chave).split('-');
  return mes && ano ? `${mes}/${ano}` : chave;
};

const Campo = ({ rotulo, children }) => (
  <div>
    <label className="mb-2 block text-xs font-black uppercase text-slate-500">{rotulo}</label>
    {children}
  </div>
);

export default function FiltrosDescontos({ mes, onMes, origem, onOrigem, hospital, onHospital, meses, fontes, onAtualizar, atualizando }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Campo rotulo="Mês">
          <Select value={mes} onValueChange={onMes}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {meses.map((chave) => <SelectItem key={chave} value={chave}>{rotuloMes(chave)}</SelectItem>)}
            </SelectContent>
          </Select>
        </Campo>
        <Campo rotulo="Origem dos valores">
          <Select value={origem} onValueChange={onOrigem}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {ORIGENS.map(([valor, texto]) => <SelectItem key={valor} value={valor}>{texto}</SelectItem>)}
            </SelectContent>
          </Select>
        </Campo>
        <Campo rotulo="Fonte pagadora">
          <Select value={hospital} onValueChange={onHospital}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas</SelectItem>
              {fontes.map((nome) => <SelectItem key={nome} value={nome}>{nome}</SelectItem>)}
            </SelectContent>
          </Select>
        </Campo>
        <div className="flex items-end">
          <Button variant="outline" onClick={onAtualizar} disabled={atualizando} className="w-full gap-2">
            <RefreshCw className={`h-4 w-4 ${atualizando ? 'animate-spin' : ''}`} />
            Atualizar
          </Button>
        </div>
      </div>
    </div>
  );
}