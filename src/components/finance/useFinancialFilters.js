import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { MEDICO_PADRAO } from '@/lib/defaultDoctor';

const initialFilters = () => {
  const now = new Date();
  return { doctor: MEDICO_PADRAO, hospital: 'all', period: 'all', year: now.getFullYear(), month: now.getMonth() + 1, allMonths: false };
};

export default function useFinancialFilters(email, monthlyOnly = false) {
  const queryClient = useQueryClient();
  const queryKey = ['financial-filter-selection', email];
  const { data: filters } = useQuery({
    queryKey, queryFn: initialFilters, initialData: initialFilters,
    enabled: false, staleTime: Infinity, gcTime: Infinity,
  });
  const setFilters = (patch) => queryClient.setQueryData(queryKey, (current) => ({ ...current, ...patch }));

  useEffect(() => {
    if (monthlyOnly && filters.allMonths) {
      queryClient.setQueryData(['financial-filter-selection', email], (current) => ({ ...current, allMonths: false }));
    }
  }, [email, monthlyOnly, filters.allMonths, queryClient]);

  return [filters, setFilters];
}