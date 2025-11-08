import { useState, useEffect } from "react";
import { io as socketIO } from 'socket.io-client';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { 
  Users, 
  Plus, 
  Calendar, 
  AlertTriangle, 
  Shield, 
  Eye, 
  FileText,
  Clock,
  Camera,
  LogOut
} from "lucide-react";
import { examApi, type Exam } from "@/api/examApi";
import { sessionApi } from "@/api/sessionApi";
import { alertApi } from "@/api/alertApi";
import { typingApi } from "@/api/typingApi";
import { videoApi } from "@/api/videoApi";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/hooks/use-toast";

import { type Exam as ExamType } from "@/api/examApi";

interface KeystrokeMetrics {
  totalKeystrokes: number;
  typingSpeed: number;
  suspiciousPatterns: Array<{
    pattern: string;
    timestamp: Date;
    description: string;
  }>;
  pausePatterns: Array<{
    duration: number;
    frequency: number;
  }>;
}

interface PlagiarismData {
  score: number;
  matches: Array<{
    source: string;
    similarity: number;
    matchedText: string;
  }>;
  revisionCount: number;
  lastCheck: Date;
}

interface Student {
  id: string;
  username: string;
  sessionId: string;
  status: 'online' | 'away' | 'suspicious';
  alertCount: number;
  examProgress: number;
  lastActivity: Date;
  keystrokeMetrics?: KeystrokeMetrics;
  plagiarismData?: PlagiarismData;
  answers?: Array<{
    questionId: number;
    content: string;
    plagiarismScore: number;
    characterCount: number;
    timeSpent: number;
    lastModified: Date;
  }>;
}

const formatTimeAgo = (date: Date) => {
  const now = new Date();
  const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);

  if (diffInSeconds < 60) return `${diffInSeconds} secs ago`;
  if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)} mins ago`;
  if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)} hours ago`;
  return date.toLocaleDateString();
};

const InstructorDashboard = () => {
  const { user, logout } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exams, setExams] = useState<ExamType[]>([]);
  const [activeStudents, setActiveStudents] = useState<Student[]>([]);
  const [recentAlerts, setRecentAlerts] = useState<{ sessionId: string; message: string; timestamp: Date; }[]>([]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        setError(null);
        
        // Fetch all exams
        const examsData = await examApi.getExams();
        setExams(examsData);

  // Fetch active sessions
  const activeSessions = await sessionApi.getActiveSessions();
        
        // For each active session, fetch student details and monitoring data
        const studentsData = await Promise.all(
          activeSessions.map(async (session) => {
            const [typing, alerts, answers] = await Promise.all([
              typingApi.getTypingSummary(session.id),
              alertApi.getAlertsSummary(session.id),
              sessionApi.getSessionAnswers(session.id),
            ]);

            // Calculate plagiarism data from answers
            const plagiarismData = {
              score: Math.max(...answers.map(a => a.plagiarismScore || 0)),
              matches: answers.flatMap(a => a.matchedSources || []),
              revisionCount: answers.reduce((sum, a) => sum + (a.revisionHistory?.length || 0), 0),
              lastCheck: new Date(Math.max(...answers.map(a => new Date(a.lastModified).getTime())))
            };

            return {
              id: session.studentId,
              username: session.studentId,
              sessionId: session.id,
              status: (alerts.unacknowledged > 0 ? 'suspicious' : 'online') as 'online' | 'away' | 'suspicious',
              alertCount: alerts.unacknowledged,
              examProgress: session.status === 'completed' ? 100 : 
                Math.round(answers.reduce((sum, a) => sum + a.characterCount, 0) / 2000 * 100),
              lastActivity: new Date(typing.timestamp),
              keystrokeMetrics: {
                totalKeystrokes: typing.metrics.totalKeystrokes,
                typingSpeed: typing.metrics.averageSpeed,
                suspiciousPatterns: typing.metrics.patterns || [],
                pausePatterns: typing.metrics.patterns ? typing.metrics.patterns.filter((p: any) => p.type === 'pattern-break') : []
              },
              plagiarismData,
              answers: answers.map(a => ({
                questionId: parseInt(a.questionId),
                content: a.answerText,
                plagiarismScore: a.plagiarismScore,
                characterCount: a.characterCount || a.answerText.length,
                timeSpent: a.metadata?.timeSpent || 0,
                lastModified: new Date(a.metadata?.lastModified || a.createdAt)
              }))
            };
          })
        );
        
       // setActiveStudents(studentsData);

        // Fetch recent alerts
        const alertsPromises = activeSessions.map(session => alertApi.getSessionAlerts(session.id));
        const allAlerts = await Promise.all(alertsPromises);
        const recentAlertsList = allAlerts
          .flat()
          .sort((a, b) => b.timestamp - a.timestamp)
          .slice(0, 5)
          .map(alert => ({
            sessionId: alert.sessionId,
            message: alert.details,
            timestamp: new Date(alert.timestamp)
          }));
        
        setRecentAlerts(recentAlertsList);

      } catch (err) {
        console.error('Error fetching dashboard data:', err);
        setError('Failed to load dashboard data. Please try again later.');
      } finally {
        setLoading(false);
      }
    };

    // Initial fetch
    fetchData();

    // Set up polling every 30 seconds
    const interval = setInterval(fetchData, 30000);
    return () => clearInterval(interval);
  }, []);

  // Socket.io real-time updates for instructors
  useEffect(() => {
    if (!user || user.role !== 'instructor') return;

    const SERVER = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000';

    // init socket (pass JWT token if present)
    const token = localStorage.getItem('token');
    const socket = socketIO(SERVER, {
      auth: {
        token: token ? `Bearer ${token}` : undefined
      },
      transports: ['websocket', 'polling']
    });

    const onAnswerCreated = (payload: any) => {
      // payload: { id, studentId, questionId, plagiarismScore, aiScore, matchedSources, timestamp }
      setActiveStudents(prev => {
        const idx = prev.findIndex(s => s.id === payload.studentId);
        if (idx === -1) return prev;

        const student = { ...prev[idx] };
        // update or add answer entry
        const existing = (student.answers || []).slice();
        const qid = parseInt(payload.questionId as any);
        const aiPlag = payload.plagiarismScore != null ? payload.plagiarismScore : 0;
        const foundIndex = existing.findIndex(a => a.questionId === qid);
        const answerEntry = {
          questionId: qid,
          content: payload.answerText || '',
          plagiarismScore: aiPlag,
          characterCount: payload.characterCount || (payload.answerText ? payload.answerText.length : 0),
          timeSpent: payload.timeSpent || 0,
          lastModified: new Date(payload.timestamp || Date.now())
        };

        if (foundIndex === -1) {
          existing.push(answerEntry);
        } else {
          existing[foundIndex] = answerEntry;
        }

        student.answers = existing;

        // If plagiarism score is high, update alerts and status
        if (aiPlag > 30) {
          student.alertCount = (student.alertCount || 0) + 1;
          student.status = 'suspicious';
          setRecentAlerts(prevAlerts => [{ sessionId: student.sessionId, message: `High plagiarism detected (${Math.round(aiPlag)}%)`, timestamp: new Date() }, ...prevAlerts].slice(0, 10));
        }

        const out = prev.slice();
        out[idx] = student;
        return out;
      });
    };

    const onPlagiarismAlert = (payload: any) => {
      // payload: { studentId, score, message }
      setRecentAlerts(prev => [{ sessionId: payload.studentId, message: payload.message || `Plagiarism alert (${payload.score})`, timestamp: new Date() }, ...prev].slice(0, 10));
      setActiveStudents(prev => prev.map(s => s.id === payload.studentId ? { ...s, alertCount: (s.alertCount || 0) + 1, status: 'suspicious' } : s));
    };

    socket.on('connect', () => {
      // console.log('Instructor dashboard connected to socket', socket.id);
    });

    socket.on('answer:created', onAnswerCreated);
    socket.on('plagiarism:alert', onPlagiarismAlert);

    socket.on('disconnect', () => {
      // console.log('socket disconnected');
    });

    return () => {
      socket.off('answer:created', onAnswerCreated);
      socket.off('plagiarism:alert', onPlagiarismAlert);
      socket.disconnect();
    };
  }, [user]);

  const [newExam, setNewExam] = useState({
    title: '',
    date: '',
    duration: 60
  });

  useEffect(() => {
    // Simulate real-time updates
    const interval = setInterval(() => {
      setActiveStudents(prev => prev.map(student => ({
        ...student,
        examProgress: Math.min(100, student.examProgress + Math.floor(Math.random() * 3)),
        alertCount: student.status === 'suspicious' ? 
          student.alertCount + (Math.random() < 0.3 ? 1 : 0) : 
          student.alertCount
      })));
    }, 5000);

    return () => clearInterval(interval);
  }, []);

  if (!user || user.role !== 'instructor') {
    navigate('/instructor/login');
    return null;
  }

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newExam.title || !newExam.date) {
      toast({
        variant: "destructive",
        title: "Missing Information",
        description: "Please fill in all required fields.",
      });
      return;
    }

    try {
      setLoading(true);
      const exam = await examApi.createExam({
        title: newExam.title,
        date: newExam.date,
        duration: newExam.duration
      });

      setExams(prev => [...prev, exam]);
      setNewExam({ title: '', date: '', duration: 60 });
      
      toast({
        title: "Exam Created",
        description: `${exam.title} has been scheduled successfully.`,
      });
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Error",
        description: "Failed to create exam. Please try again.",
      });
    } finally {
      setLoading(false);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'online': return 'success';
      case 'suspicious': return 'destructive';
      case 'away': return 'secondary';
      default: return 'default';
    }
  };

  const getExamStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'success';
      case 'scheduled': return 'default';
      case 'completed': return 'secondary';
      default: return 'default';
    }
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card/50 backdrop-blur">
        <div className="container flex h-16 items-center justify-between">
          <div className="flex items-center space-x-4">
            <Link to="/" className="flex items-center space-x-2">
              <Shield className="h-6 w-6 text-primary" />
              <span className="font-bold text-lg">ExamGuard</span>
            </Link>
            <span className="text-muted-foreground">|</span>
            <span className="text-sm text-muted-foreground">Instructor Dashboard</span>
          </div>
          
          <div className="flex items-center space-x-4">
            <span className="text-sm text-muted-foreground">Welcome, {user.username}</span>
            <Button variant="outline" size="sm" onClick={logout}>
              <LogOut className="mr-2 h-4 w-4" />
              Logout
            </Button>
          </div>
        </div>
      </header>

      <div className="container py-6">
        {error ? (
          <Alert variant="destructive" className="mb-6">
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        <Tabs defaultValue="monitoring" className="space-y-6">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="monitoring">Real-time Monitoring</TabsTrigger>
            <TabsTrigger value="exams">Exam Management</TabsTrigger>
            <TabsTrigger value="reports">
              <Link to="/instructor/reports" className="flex items-center gap-2">
                <FileText className="h-4 w-4" />
                Reports
              </Link>
            </TabsTrigger>
          </TabsList>

          {loading && (
            <div className="flex items-center justify-center py-8">
              <Progress value={undefined} className="w-[60%]" />
            </div>
          )}

          <TabsContent value="monitoring" className="space-y-6">
            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Active Students</CardTitle>
                  <Users className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-primary">{activeStudents.length}</div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Alerts Today</CardTitle>
                  <AlertTriangle className="h-4 w-4 text-warning" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-warning">
                    {activeStudents.reduce((sum, student) => sum + student.alertCount, 0)}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Active Exams</CardTitle>
                  <Clock className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-success">
                    {exams.filter(exam => exam.status === 'active').length}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Avg. Progress</CardTitle>
                  <FileText className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold">
                    {Math.round(activeStudents.reduce((sum, student) => sum + student.examProgress, 0) / activeStudents.length)}%
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Active Students Monitoring */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Eye className="h-5 w-5" />
                  Real-time Student Monitoring
                </CardTitle>
                <CardDescription>
                  Monitor student activity and detect suspicious behavior during active exams
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {activeStudents.map((student) => (
                    <Card key={student.id} className="mb-4">
                      <CardHeader className="pb-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-4">
                            <Camera className="h-8 w-8 text-muted-foreground" />
                            <div>
                              <h4 className="font-medium">{student.username}</h4>
                              <p className="text-sm text-muted-foreground">
                                Last activity: {formatTimeAgo(student.lastActivity)}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center space-x-2">
                            <Badge variant={getStatusColor(student.status) as any}>
                              {student.status}
                            </Badge>
                            {student.alertCount > 0 && (
                              <Badge variant="destructive">
                                {student.alertCount} alerts
                              </Badge>
                            )}
                          </div>
                        </div>
                      </CardHeader>
                      <CardContent>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                          {/* Progress and Typing Metrics */}
                          <div className="space-y-4">
                            <div>
                              <h5 className="text-sm font-medium mb-2">Exam Progress</h5>
                              <Progress value={student.examProgress} className="mb-2" />
                              <p className="text-sm text-muted-foreground">{student.examProgress}% Complete</p>
                            </div>
                            
                            {student.keystrokeMetrics && (
                              <div>
                                <h5 className="text-sm font-medium mb-2">Typing Metrics</h5>
                                <div className="grid grid-cols-2 gap-2 text-sm">
                                  <div>
                                    <p className="text-muted-foreground">Speed</p>
                                    <p className="font-medium">{student.keystrokeMetrics.typingSpeed} WPM</p>
                                  </div>
                                  <div>
                                    <p className="text-muted-foreground">Keystrokes</p>
                                    <p className="font-medium">{student.keystrokeMetrics.totalKeystrokes}</p>
                                  </div>
                                </div>
                                {student.keystrokeMetrics.suspiciousPatterns.length > 0 && (
                                  <Alert variant="destructive" className="mt-2">
                                    <AlertDescription>
                                      {student.keystrokeMetrics.suspiciousPatterns.length} suspicious patterns detected
                                    </AlertDescription>
                                  </Alert>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Plagiarism Data */}
                          {student.plagiarismData && (
                            <div className="space-y-4">
                              <h5 className="text-sm font-medium mb-2">Plagiarism Analysis</h5>
                              <div className="grid grid-cols-2 gap-2 text-sm">
                                <div>
                                  <p className="text-muted-foreground">Highest Score</p>
                                  <Progress 
                                    value={student.plagiarismData.score * 100} 
                                    className={student.plagiarismData.score > 0.2 ? "text-destructive" : ""} 
                                  />
                                </div>
                                <div>
                                  <p className="text-muted-foreground">Revisions</p>
                                  <p className="font-medium">{student.plagiarismData.revisionCount}</p>
                                </div>
                              </div>
                              {student.plagiarismData.matches.length > 0 && (
                                <div className="mt-2">
                                  <p className="text-sm font-medium">Recent Matches:</p>
                                  {student.plagiarismData.matches.slice(0, 2).map((match, idx) => (
                                    <p key={idx} className="text-xs text-muted-foreground truncate">
                                      • {match.source}: {Math.round(match.similarity * 100)}% match
                                    </p>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}

                          {/* Answer Stats */}
                          {student.answers && (
                            <div className="space-y-4">
                              <h5 className="text-sm font-medium mb-2">Answer Statistics</h5>
                              <div className="space-y-2">
                                {student.answers.map((answer) => (
                                  <div key={answer.questionId} className="text-sm">
                                    <div className="flex justify-between">
                                      <span className="text-muted-foreground">Q{answer.questionId}</span>
                                      <span>{Math.floor(answer.timeSpent / 60)}m spent</span>
                                    </div>
                                    <Progress 
                                      value={Math.min(100, (answer.characterCount / 500) * 100)} 
                                      className="h-1 mt-1" 
                                    />
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="flex justify-end mt-4 space-x-2">
                          <Button variant="outline" size="sm">View Details</Button>
                          <Button variant="outline" size="sm">View Feed</Button>
                          {student.status === 'suspicious' && (
                            <Button variant="destructive" size="sm">Review Alerts</Button>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Recent Alerts */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5" />
                  Recent Security Alerts
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {loading ? (
                  <>
                    <Skeleton className="h-[56px] w-full" />
                    <Skeleton className="h-[56px] w-full" />
                    <Skeleton className="h-[56px] w-full" />
                  </>
                ) : recentAlerts.length > 0 ? (
                  recentAlerts.map((alert, index) => (
                    <Alert key={index} className="border-warning/50 bg-warning/5">
                      <AlertTriangle className="h-4 w-4" />
                      <AlertDescription>
                        <strong>{alert.sessionId}:</strong> {alert.message} - {formatTimeAgo(alert.timestamp)}
                      </AlertDescription>
                    </Alert>
                  ))
                ) : (
                  <Alert>
                    <AlertDescription>
                      No recent alerts to display.
                    </AlertDescription>
                  </Alert>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="exams" className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Create New Exam */}
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Plus className="h-5 w-5" />
                    Create New Exam
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleCreateExam} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="title">Exam Title</Label>
                      <Input
                        id="title"
                        value={newExam.title}
                        onChange={(e) => setNewExam(prev => ({ ...prev, title: e.target.value }))}
                        placeholder="Enter exam title"
                        required
                      />
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="date">Exam Date</Label>
                      <Input
                        id="date"
                        type="datetime-local"
                        value={newExam.date}
                        onChange={(e) => setNewExam(prev => ({ ...prev, date: e.target.value }))}
                        required
                      />
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="duration">Duration (minutes)</Label>
                      <Input
                        id="duration"
                        type="number"
                        value={newExam.duration}
                        onChange={(e) => setNewExam(prev => ({ ...prev, duration: parseInt(e.target.value) }))}
                        min="15"
                        max="300"
                      />
                    </div>
                    
                    <Button type="submit" className="w-full">
                      Create Exam
                    </Button>
                  </form>
                </CardContent>
              </Card>

              {/* Existing Exams */}
              <div className="lg:col-span-2 space-y-4">
                <h3 className="text-lg font-semibold">Existing Exams</h3>
                {exams.map((exam) => (
                  <Card key={exam.id}>
                    <CardHeader>
                      <div className="flex justify-between items-start">
                        <div>
                          <CardTitle className="text-lg">{exam.title}</CardTitle>
                          <CardDescription className="flex items-center gap-4 mt-2">
                            <span className="flex items-center gap-1">
                              <Calendar className="h-4 w-4" />
                              {new Date(exam.date).toLocaleDateString()}
                            </span>
                            <span className="flex items-center gap-1">
                              <Clock className="h-4 w-4" />
                              {exam.duration} minutes
                            </span>
                            <span className="flex items-center gap-1">
                              <Users className="h-4 w-4" />
                              {exam.studentsEnrolled} students
                            </span>
                          </CardDescription>
                        </div>
                        <Badge variant={getExamStatusColor(exam.status) as any}>
                          {exam.status}
                        </Badge>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="flex gap-2">
                        <Button variant="outline" size="sm">
                          Edit Exam
                        </Button>
                        <Button variant="outline" size="sm">
                          View Results
                        </Button>
                        {exam.status === 'active' && (
                          <Button size="sm">
                            Monitor Live
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
};

export default InstructorDashboard;
