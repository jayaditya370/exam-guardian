import api from './config';

interface RawSession {
  _id: string;
  examId: string;
  student: string; // ObjectId string
  status: string;
  startTime: string;
  endTime?: string;
}

interface Session {
  id: string;
  examId: string;
  studentId: string;
  status: string;
  startTime: string;
  endTime?: string;
}

const mapSession = (raw: RawSession): Session => ({
  id: raw._id,
  examId: raw.examId,
  studentId: (raw as any).student && (typeof (raw as any).student === 'object') ? (raw as any).student._id || (raw as any).student.id : raw.student,
  status: raw.status,
  startTime: raw.startTime,
  endTime: raw.endTime
});

export const sessionApi = {
  startSession: async (examId: string): Promise<Session> => {
    const res = await api.post('/api/sessions', { examId });
    return mapSession((res.data as any).data);
  },

  getCurrentSession: async (): Promise<Session> => {
    const res = await api.get('/api/sessions/current');
    return mapSession((res.data as any).data);
  },

  endSession: async (sessionId: string): Promise<Session> => {
    const res = await api.put(`/api/sessions/${sessionId}/end`);
    return mapSession((res.data as any).data);
  },

  getExamSessions: async (examId: string): Promise<Session[]> => {
    const res = await api.get(`/api/sessions/exam/${examId}`);
    return ((res.data as any).data || []).map(mapSession);
  },

  // Fetch answers associated with a session (used by Instructor dashboard)
  getSessionAnswers: async (sessionId: string): Promise<any[]> => {
    const res = await api.get('/api/answers/reports', { params: { sessionId } });
    return ((res.data as any).data) || [];
  },

  // Get all active sessions (for instructor dashboard)
  getActiveSessions: async (): Promise<Session[]> => {
    const res = await api.get('/api/sessions/active');
    return ((res.data as any).data || []).map(mapSession);
  },

  updateSessionStatus: async (sessionId: string, status: Session['status']): Promise<Session> => {
    const res = await api.put(`/api/sessions/${sessionId}/status`, { status });
    return mapSession((res.data as any).data);
  },
};