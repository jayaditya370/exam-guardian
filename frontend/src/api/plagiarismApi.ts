import api from './config';

// Legacy types for old endpoints
interface PlagiarismCheck {
  sessionId: string;
  content: string;
}

interface PlagiarismMatch {
  source: string;
  text: string;
  similarity: number;
  url?: string;
}

interface PlagiarismResult {
  success: boolean;
  data: {
    sessionId: string;
    similarity: number;
    matches: PlagiarismMatch[];
    timestamp: number;
  };
}

interface PlagiarismResponse {
  success: boolean;
  data: PlagiarismResult;
}

interface PlagiarismSummaryResponse {
  success: boolean;
  results: PlagiarismResult[];
}

// New answer submission and plagiarism check types
interface AnswerSubmission {
  studentId: string;
  questionId: string;
  answerText: string;
  sessionId?: string;
}

interface MatchedSource {
  url: string;
  excerpt: string;
}

interface AnswerResult {
  id: string;
  plagiarismScore: number;
  aiScore?: number;
  matchedSources: MatchedSource[];
  timestamp: string;
}

interface AnswerResponse {
  success: boolean;
  data: AnswerResult;
}

export const plagiarismApi = {
  // Legacy methods
  checkPlagiarism: async (data: PlagiarismCheck): Promise<PlagiarismResult> => {
    const response = await api.post<PlagiarismResult>('/api/plagiarism/check', data);
    return response.data;
  },

  getPlagiarismSummary: async (sessionId: string): Promise<PlagiarismResult[]> => {
    const { data } = await api.get<PlagiarismSummaryResponse>(`/api/plagiarism/summary/${sessionId}`);
    return data.results;
  },

  // New methods
  submitAnswer: async (params: AnswerSubmission): Promise<AnswerResult> => {
    const response = await api.post<AnswerResponse>('/api/answers', params);
    return response.data.data;
  }
};