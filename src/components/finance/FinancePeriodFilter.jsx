import React from 'react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const options = [
  ['all', 'Todos'], ['consultas', 'Período de consultas'], ['cirurgias', 'Cirurgias do convênio'],
  ...['1h', '2h', '3h', '4h', '5h', '12h', '6h'].map((period) => [period, period]),
  ['retaguarda', 'Retaguarda'], ['coordenador', 'Coordenador'], ['professor', 'Professor'],
];

export default function FinancePeriodFilter({ value, onChange }) {
  return (
    <div>
      <label className="block text-xs font-black text-muted-foreground uppercase mb-2">Período</label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger><SelectValue /></SelectTrigger>
        <SelectContent>
          {options.map(([key, label]) => <SelectItem key={key} value={key}>{label}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}