import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Shield, Camera, AlertCircle, CheckCircle, Calendar } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import api from "@/api/config";
import { examApi, Exam } from "@/api/examApi";
import { ScrollArea } from "@/components/ui/scroll-area";

interface DetectionBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Detection {
  label: string;
  confidence: number;
  box: DetectionBox;
}

interface DetectorResult {
  success: boolean;
  detections?: Detection[];
  phone_detected?: boolean;
  cheat_status?: string;
  annotated_image_base64?: string | null;
  error?: string;
}

interface DetectorResponse {
  success: boolean;
  data: DetectorResult;
  message?: string;
}
import { formatDate } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/hooks/use-toast";

const StudentLogin = () => {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [faceVerified, setFaceVerified] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [showCamera, setShowCamera] = useState(false);
  const [availableExams, setAvailableExams] = useState<Exam[]>([]);
  const videoRef = useRef<HTMLVideoElement>(null);
  const { login } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    const fetchExams = async () => {
      try {
        const exams = await examApi.getAvailableExams();
        setAvailableExams(exams);
      } catch (error) {
        toast({
          variant: "destructive",
          title: "Error",
          description: "Failed to fetch available exams.",
        });
      }
    };
    fetchExams();
  }, [toast]);

  const startFaceVerification = async () => {
    setShowCamera(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }

      // Capture frames periodically and send to backend detector endpoint
      const canvas = document.createElement('canvas');
      const video = videoRef.current as HTMLVideoElement | null;
      let stopped = false;

      const stopAndCleanup = () => {
        stopped = true;
        setShowCamera(false);
        stream.getTracks().forEach(track => track.stop());
      };

      let processingFrame = false;
      const sendFrame = async () => {
        if (stopped || !video || processingFrame) return;
        try {
          processingFrame = true;
          
          // draw current frame to canvas
          // Use higher resolution for better detection
          canvas.width = video.videoWidth || 1280;
          canvas.height = video.videoHeight || 720;
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          
          // Draw at full resolution
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          
          // High quality JPEG encoding
          const dataUrl = canvas.toDataURL('image/jpeg', 0.95); // Lower quality to reduce data

          // Send to backend face verification endpoint
          const resp = await api.post<DetectorResponse>('/api/video/verify', {
            frame: dataUrl
          });

          if (!resp.data?.success) {
            // try again
            return;
          }

          const result = resp.data.data; // Response is wrapped in data property by backend
          
          if (!result.success) {
            console.error('Detector error:', result.error);
            return;
          }

          // Ensure we have detections array
          if (!Array.isArray(result.detections)) {
            return;
          }

          // Check for phone
          if (result.phone_detected) {
            toast({
              variant: "destructive",
              title: "Phone Detected",
              description: "Please remove any phones from view during verification."
            });
            return;
          }

          // Find person detections
          const persons = result.detections.filter(d => d.label === 'person');
          
          // Require exactly one person
          if (persons.length !== 1) {
            toast({
              variant: "destructive", 
              title: "Verification Failed",
              description: "Please ensure only your face is visible in the camera."
            });
            return;
          }

          setFaceVerified(true);
          stopAndCleanup();
          toast({ title: 'Face Verification Successful', description: 'Your identity has been verified.' });

        } catch (err) {
          // ignore and retry
          console.error('Face verification error', err);
        }
      };

      // Try capturing for up to 15 seconds, with 2 second intervals
      const interval = setInterval(() => {
        if (!processingFrame) {
          sendFrame().finally(() => {
            processingFrame = false;
          });
        }
      }, 2000);

      setTimeout(() => {
        clearInterval(interval);
        if (!faceVerified) {
          stopAndCleanup();
          toast({ variant: 'destructive', title: 'Face Verification Failed', description: 'Could not verify face. Please try again.' });
        }
      }, 15000);

    } catch (error) {
      toast({ variant: 'destructive', title: 'Camera Access Denied', description: 'Please allow camera access for face verification.' });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!faceVerified) {
      toast({
        variant: "destructive",
        title: "Face Verification Required",
        description: "Please complete face verification before logging in.",
      });
      return;
    }

    setIsLoading(true);
    
    const success = await login(username, password);
    
    if (success) {
      toast({
        title: "Login Successful",
        description: "Welcome to your exam portal.",
      });
      navigate('/student/exam/sample-exam');
    } else {
      toast({
        variant: "destructive",
        title: "Login Failed",
        description: "Invalid username or password.",
      });
    }
    
    setIsLoading(false);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary/5 via-background to-accent/20 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <Link to="/" className="inline-flex items-center space-x-2 text-2xl font-bold text-primary">
            <Shield className="h-8 w-8" />
            <span>ExamGuard</span>
          </Link>
          <p className="text-muted-foreground mt-2">Student Portal</p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Student Login</CardTitle>
            <CardDescription>
              Enter your credentials and complete face verification to access your exam
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="mb-6">
              <h3 className="text-sm font-medium mb-2 flex items-center">
                <Calendar className="w-4 h-4 mr-2" />
                Available Exams
              </h3>
              <ScrollArea className="h-40 rounded-md border">
                {availableExams.length > 0 ? (
                  <div className="space-y-2 p-3">
                    {availableExams.map((exam) => (
                      <div
                        key={exam.id}
                        className="p-3 border rounded-lg bg-card hover:bg-accent/50 transition-colors"
                      >
                        <div className="font-medium">{exam.title}</div>
                        <div className="text-sm text-muted-foreground">
                          Date: {formatDate(exam.date)}
                        </div>
                        <div className="text-sm text-muted-foreground">
                          Duration: {exam.duration} minutes
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center text-muted-foreground py-8">
                    No exams available at the moment
                  </div>
                )}
              </ScrollArea>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="username">Username</Label>
                <Input
                  id="username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-4">
                <Label>Face Verification</Label>
                {!faceVerified && !showCamera && (
                  <Button 
                    type="button" 
                    variant="outline" 
                    className="w-full"
                    onClick={startFaceVerification}
                  >
                    <Camera className="mr-2 h-4 w-4" />
                    Start Face Verification
                  </Button>
                )}

                {showCamera && (
                  <div className="space-y-2">
                    <Alert>
                      <AlertCircle className="h-4 w-4" />
                      <AlertDescription>
                        Please look directly at the camera for face verification...
                      </AlertDescription>
                    </Alert>
                    <video 
                      ref={videoRef} 
                      autoPlay 
                      className="w-full rounded-lg border"
                      style={{ height: '200px', objectFit: 'cover' }}
                    />
                  </div>
                )}

                {faceVerified && (
                  <Alert className="border-success/50 bg-success/5">
                    <CheckCircle className="h-4 w-4 text-success" />
                    <AlertDescription className="text-success-foreground">
                      Face verification completed successfully
                    </AlertDescription>
                  </Alert>
                )}
              </div>

              <Button 
                type="submit" 
                className="w-full bg-gradient-to-r from-primary to-primary-dark"
                disabled={isLoading || !faceVerified}
              >
                {isLoading ? "Logging in..." : "Login to Exam"}
              </Button>
            </form>

            <div className="text-center text-sm text-muted-foreground">
              <Link to="/instructor/login" className="text-primary hover:underline">
                Instructor? Login here
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default StudentLogin;