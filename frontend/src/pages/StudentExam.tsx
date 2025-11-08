import { useState, useEffect, useRef, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Camera, Clock, AlertTriangle, Eye, Shield, FileCheck } from "lucide-react";
import { useParams, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/hooks/use-toast";
import api from '@/api/config';
import { sessionApi } from '@/api/sessionApi';
import { plagiarismApi } from '@/api/plagiarismApi';

type AlertType = 'multiple_faces' | 'no_face' | 'phone_detected' | 'looking_away' | 'high_plagiarism';

interface DetectionAlert {
  type: AlertType;
  message: string;
  timestamp: string; // ISO string for easier JSON
  confidence?: number;
  imageData?: string;
}

interface ExamQuestion {
  id: number;
  question: string;
  maxLength: number;
}

interface PlagiarismScore {
  score: number;
  matchedSources: Array<{ url: string, excerpt: string }>;
  timestamp: string;
}

interface AnswerState {
  text: string;
  plagiarism?: PlagiarismScore;
  lastCheck?: number;
}

interface DetectorResponse {
  success: boolean;
  data: {
    cheat_status: string;
    phone_detected: boolean;
    detections: Array<{
      label: string;
      confidence: number;
      box: { x: number; y: number; w: number; h: number; }
    }>;
    annotated_image_base64?: string;
  };
}

type ApiWrapper<T> = { success: boolean; data: T };

const StudentExam = () => {
  const { examId } = useParams() as { examId?: string };
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [timeLeft, setTimeLeft] = useState(3600);
  const [answers, setAnswers] = useState<{ [key: number]: AnswerState }>({});
  const [alerts, setAlerts] = useState<DetectionAlert[]>([]);
  const [isMonitoring, setIsMonitoring] = useState(true);
  const [sessionIdState, setSessionIdState] = useState<string | null>(null);
  const checkTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isProcessingRef = useRef(false);
  const monitoringIntervalRef = useRef<number | null>(null);
  const lastKeySentRef = useRef<number>(0);

  const examQuestions: ExamQuestion[] = [
    { id: 1, question: "Explain the concept of object-oriented programming and its main principles.", maxLength: 500 },
    { id: 2, question: "Describe the differences between procedural and functional programming paradigms.", maxLength: 400 },
    { id: 3, question: "What are the advantages and disadvantages of using cloud computing for enterprise applications?", maxLength: 600 }
  ];

  const processFrame = useCallback(async () => {
    if (!videoRef.current || !canvasRef.current) return;
    if (isProcessingRef.current) return;
    if (!sessionIdState) return;

    try {
      isProcessingRef.current = true;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

  const frameData = canvas.toDataURL('image/jpeg', 0.95);

  // Use axios api client so requests go to backend baseURL (not the Vite dev server)
  const response = await api.post('/api/video/stream', { sessionId: sessionIdState, frame: frameData });
      const result = response.data as ApiWrapper<DetectorResponse['data']>;

      if (result && result.data) {
        const { cheat_status, phone_detected, detections } = result.data;
        const faceCount = detections.filter(d => d.label === 'person').length;

        if (phone_detected || faceCount !== 1) {
          const alert: DetectionAlert = {
            type: phone_detected ? 'phone_detected' : faceCount === 0 ? 'no_face' : 'multiple_faces',
            message: cheat_status,
            timestamp: new Date().toISOString(),
            imageData: result.data.annotated_image_base64
          };

          setAlerts(prev => [...prev.slice(-4), alert]);
          toast({ variant: 'destructive', title: 'Monitoring Alert', description: alert.message });
        }
      }
    } catch (err) {
      console.error('processFrame error', err);
      setIsMonitoring(false);
    } finally {
      isProcessingRef.current = false;
    }
  }, [sessionIdState, toast]);

  const startMonitoring = useCallback(async () => {
    try {
      // Ensure we have a valid session id (prefer an existing active session,
      // otherwise attempt to start a new session for this exam)
      if (!sessionIdState) {
        try {
          const session = await sessionApi.getCurrentSession();
          setSessionIdState(session.id);
        } catch (err: any) {
          // If there's no active session, start one (requires examId)
          if (examId) {
            try {
              const newSession = await sessionApi.startSession(examId);
              setSessionIdState(newSession.id);
            } catch (e) {
              console.error('Failed to start session:', e);
            }
          }
        }
      }

      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' } });
      if (videoRef.current) videoRef.current.srcObject = stream;
      monitoringIntervalRef.current = window.setInterval(() => processFrame(), 3000);
      setIsMonitoring(true);
    } catch (err) {
      toast({ variant: 'destructive', title: 'Camera Required', description: 'Camera access is required for exam monitoring.' });
      setIsMonitoring(false);
    }
  }, [processFrame, toast]);

  // Send typing event to backend (throttled for keypresses)
  const sendTypingEvent = useCallback(async (event: any) => {
    if (!sessionIdState) return;
    try {
      await api.post('/api/typing/log', { sessionId: sessionIdState, event });
    } catch (err) {
      // don't block monitoring UI on typing post failures
      console.debug('typing log failed', err);
    }
  }, [sessionIdState]);

  // Attach global listeners to block paste/copy/cut and capture typing events
  useEffect(() => {
    if (!isMonitoring || !sessionIdState) return;

    const onPaste = (e: ClipboardEvent) => {
      // Prevent paste into the exam
      e.preventDefault();
      const text = e.clipboardData ? e.clipboardData.getData('text') : '';
      sendTypingEvent({ type: 'paste', contentLength: (text || '').length });
      // Notify user locally
      toast({ variant: 'destructive', title: 'Paste blocked', description: 'Copy/paste is disabled during the exam.' });
    };

    const onCopyCut = (e: ClipboardEvent) => {
      // Prevent copy/cut
      e.preventDefault();
      sendTypingEvent({ type: 'copy_cut_attempt' });
      toast({ variant: 'destructive', title: 'Copy/Cut blocked', description: 'Copy/cut is disabled during the exam.' });
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      // Block common paste/cut via keyboard shortcuts
      if ((e.ctrlKey || e.metaKey) && (e.key === 'v' || e.key === 'V' || e.key === 'x' || e.key === 'X' || e.key === 'c' || e.key === 'C')) {
        e.preventDefault();
        const attemptType = (e.key === 'v' || e.key === 'V') ? 'paste_attempt' : 'copy_cut_attempt';
        sendTypingEvent({ type: attemptType });
        toast({ variant: 'destructive', title: 'Action blocked', description: 'Keyboard copy/paste is disabled during the exam.' });
        return;
      }

      // Throttle keypress reporting to at most one every 150ms
      const now = Date.now();
      if (now - lastKeySentRef.current > 150) {
        lastKeySentRef.current = now;
        // For character keys and backspace report a keypress event
        if (e.key.length === 1 || e.key === 'Backspace') {
          sendTypingEvent({ type: 'keypress', key: e.key, ctrlKey: e.ctrlKey || false });
        }
      }
    };

    document.addEventListener('paste', onPaste as any);
    document.addEventListener('copy', onCopyCut as any);
    document.addEventListener('cut', onCopyCut as any);
    document.addEventListener('contextmenu', onContextMenu);
    document.addEventListener('keydown', onKeyDown as any);

    return () => {
      document.removeEventListener('paste', onPaste as any);
      document.removeEventListener('copy', onCopyCut as any);
      document.removeEventListener('cut', onCopyCut as any);
      document.removeEventListener('contextmenu', onContextMenu);
      document.removeEventListener('keydown', onKeyDown as any);
    };
  }, [isMonitoring, sessionIdState, sendTypingEvent, toast]);

  const stopMonitoring = useCallback(() => {
    if (monitoringIntervalRef.current) {
      clearInterval(monitoringIntervalRef.current);
      monitoringIntervalRef.current = null;
    }
    if (videoRef.current && videoRef.current.srcObject) {
      const s = videoRef.current.srcObject as MediaStream;
      s.getTracks().forEach(t => t.stop());
      videoRef.current.srcObject = null;
    }
    setIsMonitoring(false);
  }, []);

  useEffect(() => {
    // start monitoring
    startMonitoring();

    const timer = window.setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          // submit exam automatically
          // handleSubmitExam(); // avoid calling here to prevent closure issues
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      clearInterval(timer);
      stopMonitoring();
      // Clear any pending timeouts
      if (checkTimeoutRef.current) {
        clearTimeout(checkTimeoutRef.current);
      }
    };
  }, [startMonitoring, stopMonitoring]);

  // Nothing needed here, removed Socket.io setup

  const checkPlagiarism = useCallback(async (questionId: number, text: string) => {
    if (!sessionIdState || !user?.id || text.length < 50) return; // Skip very short answers
    
    try {
      const response = await plagiarismApi.checkPlagiarism({
        sessionId: sessionIdState,
        content: text
      });

      const result = response.data;

      // Only update if we got a valid score back
      if (result && typeof result.similarity === 'number') {
        setAnswers(prev => ({
          ...prev,
          [questionId]: {
            ...prev[questionId],
            plagiarism: {
              score: Math.round(result.similarity * 100), // Convert 0-1 to percentage
              matchedSources: (result.matches || []).map(m => ({
                url: m.source || m.url || '',
                excerpt: m.text || ''
              })),
              timestamp: new Date().toISOString()
            },
            lastCheck: Date.now()
          }
        }));

        // Show alert for high similarity
        if (result.similarity > 0.1) { // 10%
          setAlerts(prev => [...prev, {
            type: 'high_plagiarism',
            message: `High similarity detected (${Math.round(result.similarity * 100)}%) in question ${questionId}`,
            timestamp: new Date().toISOString()
          }]);
          toast({
            variant: 'destructive',
            title: 'High Similarity Detected',
            description: `Similarity score: ${Math.round(result.similarity * 100)}%`
          });
        }
      }
    } catch (err) {
      console.error('Plagiarism check failed:', err);
      toast({
        variant: 'destructive',
        title: 'Plagiarism Check Failed',
        description: 'Could not check answer for plagiarism'
      });
    }
  }, [sessionIdState, user?.id, toast]);

  const handleAnswerChange = (questionId: number, value: string) => {
    setAnswers(prev => ({
      ...prev,
      [questionId]: {
        ...prev[questionId],
        text: value
      }
    }));

    // Debounced plagiarism check (2 seconds after last keystroke)
    if (checkTimeoutRef.current) {
      clearTimeout(checkTimeoutRef.current);
    }
    checkTimeoutRef.current = setTimeout(() => {
      checkPlagiarism(questionId, value);
    }, 2000);
  };

  const handleSubmitExam = async () => {
    const alertsSummary = alerts.map(a => ({ type: a.type, message: a.message, timestamp: a.timestamp, confidence: a.confidence }));
    const formattedAnswers = Object.entries(answers).reduce((acc, [id, answer]) => ({
      ...acc,
      [id]: answer.text
    }), {});
    const payload = { 
      examId, 
      studentId: user?.id, 
      answers: formattedAnswers,
      plagiarismScores: Object.entries(answers).reduce((acc, [id, answer]) => ({
        ...acc,
        [id]: answer.plagiarism?.score
      }), {}),
      monitoringAlerts: alertsSummary, 
      timeSpent: 3600 - timeLeft 
    };
    console.log('Submitting exam:', payload);
    toast({ title: 'Exam Submitted Successfully', description: 'Your answers have been recorded and will be reviewed.' });
    stopMonitoring();
    navigate('/');
  };

  const formatTime = (seconds: number) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  if (!user || user.role !== 'student') {
    navigate('/student/login');
    return null;
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card/50 backdrop-blur">
        <div className="container flex h-16 items-center justify-between">
          <div className="flex items-center space-x-4">
            <Shield className="h-6 w-6 text-primary" />
            <div>
              <h1 className="font-semibold">Computer Science Exam</h1>
              <p className="text-sm text-muted-foreground">Student: {user.username}</p>
            </div>
          </div>

          <div className="flex items-center space-x-4">
            <Badge variant={timeLeft > 300 ? 'default' : 'destructive'} className="text-sm">
              <Clock className="mr-1 h-4 w-4" />
              {formatTime(timeLeft)}
            </Badge>

            <Badge variant={isMonitoring ? 'default' : 'secondary'} className="text-sm">
              <Eye className="mr-1 h-4 w-4" />
              {isMonitoring ? 'Monitoring Active' : 'Monitoring Paused'}
            </Badge>
          </div>
        </div>
      </header>

      <div className="container py-6">
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          <div className="lg:col-span-3 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Exam Instructions</CardTitle>
              </CardHeader>
              <CardContent className="prose prose-sm max-w-none">
                <ul className="space-y-2 text-sm text-muted-foreground">
                  <li>• Answer all questions to the best of your ability</li>
                  <li>• Stay within the character limits for each question</li>
                  <li>• Keep your face visible to the camera at all times</li>
                  <li>• Do not switch tabs or leave the exam window</li>
                  <li>• You have {formatTime(3600)} to complete the exam</li>
                </ul>
              </CardContent>
            </Card>

            {examQuestions.map((question, index) => (
              <Card key={question.id}>
                <CardHeader>
                  <CardTitle className="text-lg">Question {index + 1} of {examQuestions.length}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className="text-foreground">{question.question}</p>
                  <div className="space-y-2">
                    <Textarea
                      placeholder="Type your answer here..."
                      value={answers[question.id]?.text || ''}
                      onChange={(e) => handleAnswerChange(question.id, e.target.value)}
                      onPaste={(e: any) => {
                        e.preventDefault();
                        toast({ variant: 'destructive', title: 'Paste blocked', description: 'Copy/paste is disabled during the exam.' });
                        // log paste attempt
                        sendTypingEvent({ type: 'paste_attempt' });
                      }}
                      className={`min-h-[150px] resize-none ${answers[question.id]?.plagiarism?.score > 30 ? 'border-destructive' : ''}`}
                      maxLength={question.maxLength}
                    />
                    {answers[question.id]?.plagiarism && (
                      <div className="mt-2">
                        <div className="flex items-center gap-2 mb-1">
                          <FileCheck className="h-4 w-4" />
                          <span className="text-sm font-medium">Similarity Score:</span>
                        </div>
                        <Progress 
                          value={answers[question.id].plagiarism.score}
                          className={answers[question.id].plagiarism.score > 30 ? 'text-destructive' : ''}
                        />
                        <p className="text-xs mt-1 text-muted-foreground">
                          {answers[question.id].plagiarism.score > 30 
                            ? 'Warning: High similarity detected'
                            : 'Analysis complete'}
                        </p>
                        {answers[question.id].plagiarism.matchedSources.length > 0 && (
                          <div className="mt-2 space-y-1">
                            <p className="text-xs font-medium">Similar Sources:</p>
                            {answers[question.id].plagiarism.matchedSources.map((source, i) => (
                              <p key={i} className="text-xs text-muted-foreground truncate">
                                • {source.url || source.excerpt}
                              </p>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                    <div className="flex justify-between items-center text-sm text-muted-foreground">
                      <span>Character limit: {question.maxLength}</span>
                      <span>{answers[question.id]?.text?.length || 0}/{question.maxLength}</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}

            <div className="flex justify-center">
              <Button size="lg" onClick={handleSubmitExam} className="bg-gradient-to-r from-primary to-primary-dark">Submit Exam</Button>
            </div>
          </div>

          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm flex items-center gap-2"><Camera className="h-4 w-4" />Live Monitoring</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <video ref={videoRef} autoPlay muted className="w-full rounded border aspect-video object-cover" />
                <canvas ref={canvasRef} className="hidden" />
                <div className="flex items-center justify-between">
                  <p className="text-xs text-muted-foreground">{isMonitoring ? 'Monitoring Active' : 'Monitoring Paused'}</p>
                  {!isMonitoring && <Button variant="outline" size="sm" onClick={() => startMonitoring()}>Resume</Button>}
                </div>
              </CardContent>
            </Card>

            {alerts.length > 0 && (
              <Card className="border-warning/50">
                <CardHeader>
                  <CardTitle className="text-sm flex items-center gap-2 text-warning"><AlertTriangle className="h-4 w-4" />Recent Alerts</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {alerts.slice(-3).map((a, i) => (
                    <Alert key={i} className={a.type === 'phone_detected' ? 'border-destructive/30 bg-destructive/5' : 'border-warning/30 bg-warning/5'}>
                      <AlertDescription className="text-xs space-y-1">
                        <p>{a.message}</p>
                        <p className="text-muted-foreground">{new Date(a.timestamp).toLocaleTimeString()}</p>
                      </AlertDescription>
                    </Alert>
                  ))}
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Exam Status</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="flex justify-between"><span>Questions Answered:</span><span>{Object.keys(answers).length}/{examQuestions.length}</span></div>
                <div className="flex justify-between"><span>Time Remaining:</span><span className={timeLeft < 300 ? 'text-danger' : ''}>{formatTime(timeLeft)}</span></div>
                <div className="flex justify-between"><span>Alerts Triggered:</span><span className={alerts.length > 0 ? 'text-warning' : 'text-success'}>{alerts.length}</span></div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
};

export default StudentExam;