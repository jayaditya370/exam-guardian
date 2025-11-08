import api from './config';

interface TypingEvent {
  timestamp: number;
  key: string;
  averageSpeed: number;
  interval?: number;
}

interface TypingPattern {
  type: 'speed-change' | 'pattern-break' | 'repetition';
  startTime: number;
  endTime: number;
  details: string;
  confidence: number;
}

interface TypingMetrics {
  averageSpeed: number;
  totalKeystrokes: number;
  patterns: TypingPattern[];
  speedVariance: number;
  consistency: number;
}

interface TypingSummary {
  sessionId: string;
  metrics: TypingMetrics;
  timestamp: number;
}

interface TypingLogResponse {
  success: boolean;
  message: string;
}

interface TypingSummaryResponse {
  success: boolean;
  summary: TypingSummary;
}

export const typingApi = {
  logTypingEvent: async (sessionId: string, event: TypingEvent): Promise<void> => {
    await api.post<TypingLogResponse>('/api/typing/log', { sessionId, event });
  },

  getTypingSummary: async (sessionId: string): Promise<TypingSummary> => {
    const { data } = await api.get<TypingSummaryResponse>(`/api/typing/summary/${sessionId}`);
    return data.summary;
  },
};