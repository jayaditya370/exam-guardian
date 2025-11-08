const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middleware/auth');

const Exam = require('../models/Exam');

// @desc    Create new exam
// @route   POST /api/exams
// @access  Private (Instructor only)
router.post('/', protect, authorize('instructor'), async (req, res) => {
  try {
    const { title, date, duration } = req.body;
    
    const exam = await Exam.create({
      title,
      date,
      duration,
      instructor: req.user.id,
      status: 'scheduled'
    });

    res.status(201).json({
      success: true,
      exam
    });
  } catch (err) {
    res.status(400).json({
      success: false,
      message: err.message
    });
  }
});

// @desc    Get all exams (for instructor)
// @route   GET /api/exams
// @access  Private (Instructor only)
router.get('/', protect, authorize('instructor'), async (req, res) => {
  try {
    const exams = await Exam.find({ instructor: req.user.id });
    res.json({
      success: true,
      exams
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});

// @desc    Get active exams
// @route   GET /api/exams/active
// @access  Private (Instructor only)
router.get('/active', protect, authorize('instructor'), async (req, res) => {
  try {
    const exams = await Exam.find({
      instructor: req.user.id,
      status: 'active'
    });
    res.json({
      success: true,
      exams
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});

// @desc    Get available exams for students
// @route   GET /api/exams/available
// @access  Public
router.get('/available', async (req, res) => {
  try {
    const currentDate = new Date();
    const exams = await Exam.find({
      date: { $gte: currentDate },
      status: { $in: ['scheduled', 'active'] }
    }).populate('instructor', 'name');
    
    res.json({
      success: true,
      exams
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: err.message
    });
  }
});

// @desc    Update exam status
// @route   PUT /api/exams/:id/status
// @access  Private (Instructor only)
router.put('/:id/status', protect, authorize('instructor'), async (req, res) => {
  try {
    const exam = await Exam.findByIdAndUpdate(
      req.params.id,
      { status: req.body.status },
      { new: true, runValidators: true }
    );

    if (!exam) {
      return res.status(404).json({
        success: false,
        message: 'Exam not found'
      });
    }

    res.json({
      success: true,
      exam
    });
  } catch (err) {
    res.status(400).json({
      success: false,
      message: err.message
    });
  }
});

module.exports = router;