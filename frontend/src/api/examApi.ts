import api from './config';

export interface Exam {
  id: string;
  title: string;
  date: string;
  duration: number;
  status: 'scheduled' | 'active' | 'completed';
  studentsEnrolled: number;
  instructor: string;
  createdAt: string;
}

export interface CreateExamRequest {
  title: string;
  date: string;
  duration: number;
}

interface ExamResponse {
  success: boolean;
  exam: Exam;
}

interface ExamsListResponse {
  success: boolean;
  exams: Exam[];
}

export const examApi = {
  createExam: async (data: CreateExamRequest): Promise<Exam> => {
    const { data: response } = await api.post<ExamResponse>('/api/exams', data);
    return response.exam;
  },

  getExams: async (): Promise<Exam[]> => {
    const { data: response } = await api.get<ExamsListResponse>('/api/exams');
    return response.exams;
  },

  getActiveExams: async (): Promise<Exam[]> => {
    const { data: response } = await api.get<ExamsListResponse>('/api/exams/active');
    return response.exams;
  },

  updateExamStatus: async (examId: string, status: 'scheduled' | 'active' | 'completed'): Promise<Exam> => {
    const { data: response } = await api.put<ExamResponse>(`/api/exams/${examId}/status`, { status });
    return response.exam;
  },

  getAvailableExams: async (): Promise<Exam[]> => {
    const { data: response } = await api.get<ExamsListResponse>('/api/exams/available');
    return response.exams;
  },
};