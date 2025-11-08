const ExamSession = require('../models/ExamSession');

// For Node.js 18+, fetch is built-in
const fetch = (...args) => import('node-fetch').then(({default: fetch}) => fetch(...args));

class VideoMonitoringService {
  constructor() {
    this.initialized = true;  // No initialization needed anymore
  }

  // Calculate Intersection over Union (IOU) between two bounding boxes
  calculateIOU(box1, box2) {
    // Calculate intersection
    const xMin = Math.max(box1.x, box2.x);
    const yMin = Math.max(box1.y, box2.y);
    const xMax = Math.min(box1.x + box1.w, box2.x + box2.w);
    const yMax = Math.min(box1.y + box1.h, box2.y + box2.h);

    if (xMax < xMin || yMax < yMin) return 0;

    const intersection = (xMax - xMin) * (yMax - yMin);
    const box1Area = box1.w * box1.h;
    const box2Area = box2.w * box2.h;
    const union = box1Area + box2Area - intersection;

    return intersection / union;
  }

  // Filter out overlapping detections, keeping the ones with higher confidence
  filterOverlappingDetections(detections, iouThreshold = 0.5) {
    if (detections.length <= 1) return detections;

    // Sort by confidence (highest first)
    const sorted = [...detections].sort((a, b) => b.confidence - a.confidence);
    const filtered = [];

    for (const detection of sorted) {
      // Check if this detection overlaps significantly with any already-kept detection
      const hasOverlap = filtered.some(kept => 
        this.calculateIOU(detection.box, kept.box) > iouThreshold
      );

      if (!hasOverlap) {
        filtered.push(detection);
      }
    }

    return filtered;
  }

  async analyzeFrame(imageBuffer, sessionId) {
    try {
      // Call the detector service
      const detectorUrl = process.env.DETECTOR_URL || 'http://127.0.0.1:8000/detect';
      const dataUrl = 'data:image/jpeg;base64,' + imageBuffer.toString('base64');

      const resp = await fetch(detectorUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ frame: dataUrl }),
      });

      if (!resp.ok) {
        throw new Error(`Detector service returned ${resp.status}`);
      }

      const pyResult = await resp.json();
      
      // During login verification, return detector results directly
      if (sessionId === 'verification') {
        return pyResult;
      }

      // For exam monitoring, compute flags but DO NOT persist here.
      // Persistence is handled by the controller which has access to the
      // authenticated user and the exact session document.
      const flags = [];

      // Add face presence flags based on detector results
      const persons = pyResult.detections.filter(d => d.label === 'person');
      // Filter out overlapping detections using IOU
      const uniquePersons = this.filterOverlappingDetections(persons);

      if (uniquePersons.length === 0) {
        flags.push({
          type: 'no_face',
          confidence: 1.0,
          description: 'No face detected in frame'
        });
      } else if (uniquePersons.length > 1) {
        flags.push({
          type: 'multiple_faces',
          confidence: 1.0,
          description: `Detected ${uniquePersons.length} distinct faces in frame`
        });
      }

      // Check for phone presence
      if (pyResult.phone_detected) {
        flags.push({
          type: 'phone_detected',
          confidence: 1.0,
          description: pyResult.cheat_status || 'Phone detected by detector service'
        });
      }

      // Return detector result and computed flags to the caller. The caller
      // (controller) will decide how/when to persist them using the session
      // document it resolves (so we have student context and avoid accidental
      // cross-student writes).
      return {
        ...pyResult,
        flags,
        annotated_image_base64: pyResult.annotated_image_base64
      };

    } catch (err) {
      console.error('Error during frame analysis:', err);
      throw err;
    }
  }

  // Note: persistence of flags is handled by the controller which has the
  // authenticated user context. The service only computes detection flags.
}

module.exports = new VideoMonitoringService();
