import React, { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';

const CHAVE = 'refuacatan-tema';

const aplicaTema = (tema) => {
  document.documentElement.classList.toggle('dark', tema === 'escuro');
};

export default function ThemeToggle() {
  const [tema, setTema] = useState(() => localStorage.getItem(CHAVE) || 'claro');

  useEffect(() => {
    aplicaTema(tema);
    localStorage.setItem(CHAVE, tema);
  }, [tema]);

  const alternar = () => setTema(tema === 'escuro' ? 'claro' : 'escuro');

  return (
    <Button variant="ghost" size="sm" onClick={alternar} className="gap-2" title="Alternar modo dia/noite">
      {tema === 'escuro' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
      {tema === 'escuro' ? 'Dia' : 'Noite'}
    </Button>
  );
}