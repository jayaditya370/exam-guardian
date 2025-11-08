const axios = require('axios');
const logger = require('../utils/logger');

const WINSTON_API = 'https://api.gowinston.ai/v1/plagiarism';
const API_KEY = process.env.WINSTON_API_KEY;

class WinstonService {
  constructor() {
    if (!API_KEY) {
      logger.warn('WINSTON_API_KEY not set — Winston plagiarism calls will fail.');
    }
  }

  /**
   * Call Winston AI plagiarism API with provided text
   * Returns normalized object: { plagiarism_score (0-100), ai_score (nullable), matched_sources: [{url, excerpt}, ...] }
   */
  async checkTextForPlagiarism(text) {
    if (!API_KEY) {
      throw new Error('WINSTON_API_KEY not configured');
    }

    try {
      const payload = {
        content: text,
        language: 'en', // Winston API requires this
        title: 'exam-answer'
      };

      const res = await axios.post(WINSTON_API, payload, {
        headers: {
          Authorization: `Bearer ${API_KEY}`,
          'Content-Type': 'application/json'
        },
        timeout: 20_000
      });

      const data = res.data || {};

      // Flexible parsing because API schema might vary. Map known fields.
      // Expected: data.plagiarism_score (percent) or data.score ; matched_sources or data.matches
      let plagiarism_score = null;
      let ai_score = null;
      let matched_sources = [];

      if (typeof data.plagiarism_score === 'number') {
        plagiarism_score = data.plagiarism_score;
      } else if (typeof data.score === 'number') {
        plagiarism_score = data.score;
      } else if (data.result && typeof data.result.plagiarism_score === 'number') {
        plagiarism_score = data.result.plagiarism_score;
      }

      // Some APIs return 0-1 floats — normalize to 0-100 if necessary
      if (typeof plagiarism_score === 'number' && plagiarism_score <= 1) {
        plagiarism_score = Math.round(plagiarism_score * 100);
      }

      if (typeof data.ai_score === 'number') ai_score = data.ai_score;
      if (typeof data.ai_score === 'number' && data.ai_score <= 1) ai_score = data.ai_score * 100;

      // matched sources detection
      const sourcesCandidates = data.matched_sources || data.matches || data.sources || data.results || [];
      if (Array.isArray(sourcesCandidates)) {
        matched_sources = sourcesCandidates.map(s => {
          if (typeof s === 'string') {
            return { url: s, excerpt: '' };
          }
          // try common shapes
          return {
            url: s.url || s.source || s.link || s.href || '',
            excerpt: s.excerpt || s.text || s.snippet || s.context || ''
          };
        });
      }

      // Default fallback
      if (plagiarism_score === null) {
        // Try to find a numeric inside data
        const flat = JSON.stringify(data);
        const m = flat.match(/"?(plagiarism|similarity|score)"?:\s*([0-9]+\.?[0-9]*)/i);
        if (m) plagiarism_score = Number(m[2]) || 0;
      }

      if (plagiarism_score === null) plagiarism_score = 0;

      return {
        plagiarism_score,
        ai_score: ai_score === null ? undefined : ai_score,
        matched_sources
      };

    } catch (error) {
      logger.error('Winston check failed: %s', error.message);
      if (error.response && error.response.data) {
        logger.debug('Winston response body: %o', error.response.data);
      }
      throw error;
    }
  }
}

module.exports = new WinstonService();
