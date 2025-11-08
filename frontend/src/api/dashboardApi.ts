import api from './config';
import { Student, DashboardSummaryResponse } from '@/types/dashboard';

interface DashboardSummaryResponse {
  success: boolean;
  summaries: Student[];
}

export const dashboardApi = {
  getAiSummary: async (): Promise<Student[]> => {
    const { data } = await api.get<DashboardSummaryResponse>('/api/dashboard/summary');
    return data.summaries;
  }
};