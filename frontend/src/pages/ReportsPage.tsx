import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Shield, FileText, LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/context/AuthContext';
import { Link } from 'react-router-dom';
import { sessionApi } from '@/api/sessionApi';

interface Report {
  studentId: string;
  questionId: string;
  answerText: string;
  plagiarismScore: number;
  matchedSources: Array<{
    source: string;
    similarity: number;
    matchedText: string;
  }>;
  createdAt: string;
  metadata?: {
    timeSpent: number;
    keystrokes: number;
  };
}

export default function ReportsPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState({
    studentId: '',
    sessionId: '',
  });

  useEffect(() => {
    if (!user || user.role !== 'instructor') {
      navigate('/instructor/login');
      return;
    }

    const fetchReports = async () => {
      try {
        setLoading(true);
        const params = new URLSearchParams();
        if (filter.studentId) params.append('studentId', filter.studentId);
        if (filter.sessionId) params.append('sessionId', filter.sessionId);
        
        const response = await fetch(`${import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000'}/api/reports?${params}`, {
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('token')}`
          }
        });

        if (!response.ok) {
          throw new Error('Failed to fetch reports');
        }

        const data = await response.json();
        setReports(data.data || []);
        setError(null);
      } catch (err) {
        console.error('Error fetching reports:', err);
        setError('Failed to load reports. Please try again later.');
      } finally {
        setLoading(false);
      }
    };

    fetchReports();
  }, [user, filter, navigate]);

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
            <span className="text-sm text-muted-foreground">Reports</span>
          </div>
          
          <div className="flex items-center space-x-4">
            <Button variant="ghost" asChild>
              <Link to="/instructor/dashboard">
                <FileText className="mr-2 h-4 w-4" />
                Dashboard
              </Link>
            </Button>
            <Button variant="outline" size="sm" onClick={logout}>
              <LogOut className="mr-2 h-4 w-4" />
              Logout
            </Button>
          </div>
        </div>
      </header>

      <div className="container py-6">
        {/* Filters */}
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Filters</CardTitle>
          </CardHeader>
          <CardContent className="flex gap-4">
            <Input
              placeholder="Student ID"
              value={filter.studentId}
              onChange={(e) => setFilter(prev => ({ ...prev, studentId: e.target.value }))}
            />
            <Input
              placeholder="Session ID"
              value={filter.sessionId}
              onChange={(e) => setFilter(prev => ({ ...prev, sessionId: e.target.value }))}
            />
          </CardContent>
        </Card>

        {/* Reports List */}
        {loading ? (
          <div>Loading...</div>
        ) : error ? (
          <div className="text-red-500">{error}</div>
        ) : (
          <div className="grid gap-6">
            {reports.map((report, index) => (
              <Card key={index}>
                <CardHeader>
                  <CardTitle className="text-sm font-medium">
                    Student: {report.studentId} | Question: {report.questionId}
                  </CardTitle>
                  <div className="text-sm text-muted-foreground">
                    Submitted: {new Date(report.createdAt).toLocaleString()}
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="mb-4">
                    <div className="font-semibold mb-2">Answer:</div>
                    <div className="whitespace-pre-wrap text-sm">
                      {report.answerText}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <span className="font-semibold">Plagiarism Score:</span>{' '}
                      {report.plagiarismScore}%
                    </div>
                    {report.metadata && (
                      <>
                        <div>
                          <span className="font-semibold">Time Spent:</span>{' '}
                          {Math.round(report.metadata.timeSpent / 60)} minutes
                        </div>
                        <div>
                          <span className="font-semibold">Keystrokes:</span>{' '}
                          {report.metadata.keystrokes}
                        </div>
                      </>
                    )}
                  </div>
                  {report.matchedSources && report.matchedSources.length > 0 && (
                    <div className="mt-4">
                      <div className="font-semibold mb-2">Matched Sources:</div>
                      <ul className="list-disc list-inside text-sm">
                        {report.matchedSources.map((match, idx) => (
                          <li key={idx}>
                            {match.source} ({match.similarity}% similar)
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
            {reports.length === 0 && (
              <div className="text-center text-muted-foreground">
                No reports found matching your filters.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}