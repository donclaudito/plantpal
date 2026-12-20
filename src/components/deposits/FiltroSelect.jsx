import React from 'react';

// Selector nativo: abre sempre, funciona por teclado e mantém a aparência nos dois temas.
export default function FiltroSelect({ label, value, onChange, options }) {
  return (
    <div>
      <label className="block text-xs font-black text-slate-600 uppercase mb-2">{label}</label>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full h-9 rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
      >
        {options.map((option) => (
          <option key={option.valor} value={option.valor}>
            {option.rotulo}
          </option>
        ))}
      </select>
    </div>
  );
}