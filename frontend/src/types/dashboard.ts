export interface KeystrokePattern {
  pattern: string;
  timestamp: Date;
  description: string;
}

export interface PausePattern {
  duration: number;
  frequency: number;
}

export interface KeystrokeMetrics {
  totalKeystrokes: number;
  typingSpeed: number;
  suspiciousPatterns: KeystrokePattern[];
  pausePatterns: PausePattern[];
}

export interface PlagiarismMatch {
  source: string;
  similarity: number;
  matchedText: string;
}

export interface PlagiarismData {
  score: number;
  matches: PlagiarismMatch[];
  revisionCount: number;
  lastCheck: Date;
}

export interface Answer {
  questionId: number;
  content: string;
  plagiarismScore: number;
  characterCount: number;
  timeSpent: number;
  lastModified: Date;
}

export interface Student {
  id: string;
  username: string;
  sessionId: string;
  status: 'online' | 'away' | 'suspicious';
  alertCount: number;
  examProgress: number;
  lastActivity: Date;
  keystrokeMetrics: KeystrokeMetrics;
  plagiarismData: PlagiarismData;
  answers: Answer[];
}

export interface DashboardSummaryResponse {
  success: boolean;
  summaries: Student[];
}