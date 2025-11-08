import api from './config';

interface VideoStreamRequest {
  sessionId: string;
  frame: string; // base64 encoded image
  timestamp: number;
}

interface VideoFlag {
  type: 'multiple-faces' | 'no-face' | 'looking-away' | 'object-detected' | 'unknown';
  timestamp: number;
  details: string;
  confidence: number;
  frameRef?: string;
}

interface VideoSummary {
  sessionId: string;
  flags: VideoFlag[];
  totalFrames: number;
  flaggedFrames: number;
  lastProcessed: number;
}

interface VideoStreamResponse {
  success: boolean;
  message: string;
  flags?: VideoFlag[];
}

interface VideoSummaryResponse {
  success: boolean;
  summary: VideoSummary;
}

export const videoApi = {
  streamFrame: async (data: VideoStreamRequest): Promise<VideoFlag[] | undefined> => {
    const { data: response } = await api.post<VideoStreamResponse>('/api/video/stream', data);
    return response.flags;
  },

  getVideoSummary: async (sessionId: string): Promise<VideoSummary> => {
    const { data } = await api.get<VideoSummaryResponse>(`/api/video/summary/${sessionId}`);
    return data.summary;
  },
};