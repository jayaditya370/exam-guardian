const OpenAI = require('openai');
const logger = require('../utils/logger');

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

const generateDashboardSummary = async (sessionData) => {
  try {
    const prompt = `
    Analyze this exam session data and provide a structured summary that includes:
    1. Student engagement metrics
    2. Potential academic integrity concerns
    3. Overall exam progress
    4. Key alerts and their significance

    Raw session data:
    ${JSON.stringify(sessionData, null, 2)}

    Return the response in this exact JSON format that matches the frontend dashboard requirements:
    {
      id: string,
      username: string,
      sessionId: string,
      status: 'online' | 'away' | 'suspicious',
      alertCount: number,
      examProgress: number,
      lastActivity: Date string,
      keystrokeMetrics: {
        totalKeystrokes: number,
        typingSpeed: number,
        suspiciousPatterns: Array<{pattern: string, timestamp: string, description: string}>,
        pausePatterns: Array<{duration: number, frequency: number}>
      },
      plagiarismData: {
        score: number,
        matches: Array<{source: string, similarity: number, matchedText: string}>,
        revisionCount: number,
        lastCheck: string
      },
      answers: Array<{
        questionId: number,
        content: string,
        plagiarismScore: number,
        characterCount: number,
        timeSpent: number,
        lastModified: string
      }>
    }
    `;

    const response = await openai.chat.completions.create({
      model: "gpt-4",
      messages: [
        {
          role: "system",
          content: "You are an AI assistant that analyzes exam monitoring data and provides structured summaries."
        },
        {
          role: "user",
          content: prompt
        }
      ],
      temperature: 0.7,
      max_tokens: 2000
    });

        const summary = JSON.parse(response.choices[0].message.content.trim());
    return summary;

  } catch (error) {
    logger.error('Error generating dashboard summary:', error);
    throw new Error('Failed to generate dashboard summary');
  }
};

module.exports = {
  generateDashboardSummary
};