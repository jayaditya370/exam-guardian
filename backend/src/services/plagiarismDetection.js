const natural = require('natural');
const stringSimilarity = require('string-similarity');
const ExamSession = require('../models/ExamSession');

class PlagiarismDetectionService {
  constructor() {
    this.tokenizer = new natural.WordTokenizer();
    this.tfidf = new natural.TfIdf();
    this.SIMILARITY_THRESHOLD = 0.8; // 80% similarity threshold
  }

  async checkPlagiarism(sessionId, content) {
    try {
      if (!content || typeof content !== 'string') {
        throw new Error('Invalid content provided');
      }

      // Preprocess the content
      const processedContent = this.preprocessText(content);
      
      // Get document vectors
      const contentVector = this.getTextVector(processedContent);
      
      // Compare with known sources
      const similarityResults = this.compareWithSources(processedContent);
      
      // Calculate overall plagiarism score
      const maxSimilarity = Math.max(...similarityResults.map(r => r.similarity));

      // Format matches data
      const matches = similarityResults.map(result => ({
        source: result.source,
        similarity: result.similarity,
        matchedText: result.matchedText || ''
      }));

      // Update session if plagiarism detected
      if (maxSimilarity > this.SIMILARITY_THRESHOLD) {
        await this.updateSessionWithPlagiarismCheck(sessionId, {
          content: content.substring(0, 100) + '...', // Store truncated content
          similarity: maxSimilarity,
          matches: matches
        });
      }

      // Return the standardized format expected by frontend
      return {
        similarity: maxSimilarity,
        matches: matches
      };

    } catch (error) {
      console.error('Error checking plagiarism:', error);
      throw error;
    }
  }

  preprocessText(text) {
    // Convert to lowercase
    text = text.toLowerCase();
    
    // Remove special characters and extra spaces
    text = text.replace(/[^\w\s]/g, ' ');
    text = text.replace(/\s+/g, ' ').trim();
    
    // Tokenize
    const tokens = this.tokenizer.tokenize(text);
    
    // Remove common words (stopwords)
    const stopwords = natural.stopwords;
    return tokens.filter(token => !stopwords.includes(token));
  }

  getTextVector(tokens) {
    // Add document to TF-IDF
    this.tfidf.addDocument(tokens);
    
    // Get vector for the last added document
    const vector = [];
    this.tfidf.listTerms(this.tfidf.documents.length - 1).forEach(item => {
      vector[item.term] = item.tfidf;
    });
    
    return vector;
  }

  compareWithSources(processedText) {
    // In a real implementation, this would compare against a database of sources
    const sources = [
      {
        id: 'source1',
        text: 'example reference text for comparison',
        name: 'Sample Source 1'
      },
      {
        id: 'source2',
        text: 'another reference text to check similarity',
        name: 'Sample Source 2'
      }
    ];

    return sources.map(source => {
      const similarity = stringSimilarity.compareTwoStrings(
        processedText.join(' '),
        this.preprocessText(source.text).join(' ')
      );

      return {
        source: source.name,
        similarity,
        matchedText: source.text.substring(0, 100) + '...' // Add matched text snippet
      };
    });
  }

  async updateSessionWithPlagiarismCheck(sessionId, checkData) {
    try {
      const session = await ExamSession.findById(sessionId);
      if (!session) {
        throw new Error('Session not found');
      }

      session.plagiarismChecks = session.plagiarismChecks || [];
      session.plagiarismChecks.push({
        ...checkData,
        timestamp: new Date()
      });

      // Add alert if similarity is above threshold
      if ((checkData.similarity || 0) > this.SIMILARITY_THRESHOLD) {
        session.alerts = session.alerts || [];
        session.alerts.push({
          type: 'plagiarism',
          severity: 'high',
          message: `High similarity (${Math.round((checkData.similarity || 0) * 100)}%) detected`,
          timestamp: new Date()
        });
      }

      await session.save();
    } catch (error) {
      console.error('Error updating session with plagiarism check:', error);
      throw error;
    }
  }
}

module.exports = new PlagiarismDetectionService();