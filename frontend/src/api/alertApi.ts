import api from './config';

interface Alert {
  id: string;
  sessionId: string;
  type: 'webcam' | 'typing' | 'plagiarism' | 'system';
  timestamp: number;
  details: string;
  acknowledged: boolean;
}

interface AlertListResponse {
  success: boolean;
  alerts: Alert[];
}

interface AlertSummary {
  total: number;
  byType: Record<Alert['type'], number>;
  acknowledged: number;
  unacknowledged: number;
}

interface AlertSummaryResponse {
  success: boolean;
  summary: AlertSummary;
}

interface AcknowledgeResponse {
  success: boolean;
  message: string;
}

export const alertApi = {
  getSessionAlerts: async (sessionId: string): Promise<Alert[]> => {
    const { data } = await api.get<AlertListResponse>(`/api/alerts/${sessionId}`);
    return data.alerts;
  },

  acknowledgeAlert: async (sessionId: string, alertId: string): Promise<void> => {
    await api.put<AcknowledgeResponse>(`/api/alerts/${sessionId}/${alertId}`);
  },

  getAlertsSummary: async (sessionId: string): Promise<AlertSummary> => {
    const { data } = await api.get<AlertSummaryResponse>(`/api/alerts/summary/${sessionId}`);
    return data.summary;
  },
};