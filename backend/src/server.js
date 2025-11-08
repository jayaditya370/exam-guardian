const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const connectDB = require('./config/db');
const http = require('http');
const { Server } = require('socket.io');
const logger = require('./utils/logger');

// Load environment variables
dotenv.config();

// Create Express app
const app = express();

// Connect to MongoDB
connectDB();

// Parse allowed origins from env (include common dev ports)
const allowedOrigins = process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',') : [
  'http://localhost:3000',
  'http://localhost:8080',
  'http://127.0.0.1:8080'
];

// Middleware
app.use(cors({
  origin: function(origin, callback) {
    // Allow requests with no origin (like mobile apps or curl requests)
    if (!origin) return callback(null, true);
    
    if (allowedOrigins.indexOf(origin) === -1) {
      const msg = 'The CORS policy for this site does not allow access from the specified Origin.';
      return callback(new Error(msg), false);
    }
    return callback(null, true);
  },
  credentials: true
}));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true }));

// Routes
const authRoutes = require('./routes/auth');
const sessionRoutes = require('./routes/sessions');
const videoRoutes = require('./routes/video');
const detectorRoutes = require('./routes/detector');
const typingRoutes = require('./routes/typing');
const plagiarismRoutes = require('./routes/plagiarism');
const alertRoutes = require('./routes/alerts');
const examRoutes = require('./routes/exams');
const answersRoutes = require('./routes/answers');
const reportsRoutes = require('./routes/reports');

app.use('/api/auth', authRoutes);
app.use('/api/sessions', sessionRoutes);
app.use('/api/video', videoRoutes);
// Public detector endpoints (used by frontend for face verification during login)
app.use('/api/detector', detectorRoutes);
app.use('/api/typing', typingRoutes);
app.use('/api/plagiarism', plagiarismRoutes);
app.use('/api/alerts', alertRoutes);
app.use('/api/exams', examRoutes);
// Mount new answers route
app.use('/api/answers', answersRoutes);
// Mount reports endpoint (GET /api/reports)
app.use('/api/reports', reportsRoutes);

app.get('/', (req, res) => {
  res.json({ message: 'Welcome to Exam Guardian API' });
});

// Error handling middleware
app.use((err, req, res, next) => {
  logger.error(err.stack || err);
  res.status(500).json({ 
    success: false,
    message: err.message || 'Something went wrong!'
  });
});

// Create HTTP server and attach Socket.io
const PORT = process.env.PORT || 5000;
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ['GET', 'POST']
  }
});

// Attach io to app so controllers can access it
app.set('io', io);

io.on('connection', (socket) => {
  logger.info('Socket connected: %s', socket.id);
  socket.on('disconnect', () => {
    logger.info('Socket disconnected: %s', socket.id);
  });
});

server.listen(PORT, () => {
  logger.info(`Server is running on port ${PORT}`);
});
