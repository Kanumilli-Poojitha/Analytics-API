const express = require('express');
const router = express.Router();
const metricsService = require('../services/metricsService');

// GET /api/v1/metrics/daily
router.get('/daily', (req, res) => {
  try {
    const { start_date, end_date } = req.query;

    const data = metricsService.getDailyMetrics(start_date, end_date);

    res.json({
      success: true,
      data,
      count: data.length,
      startDate: start_date || null,
      endDate: end_date || null,
    });
  } catch (error) {
    console.error('Error fetching daily metrics:', error);
    const statusCode = error.message.includes('Invalid date') ? 400 : 500;
    res.status(statusCode).json({
      error: 'Internal Server Error',
      message: error.message,
    });
  }
});

// GET /api/v1/metrics/hourly
router.get('/hourly', (req, res) => {
  try {
    const { start_date, end_date } = req.query;

    const data = metricsService.getHourlyMetrics(start_date, end_date);

    res.json({
      success: true,
      data,
      count: data.length,
      startDate: start_date || null,
      endDate: end_date || null,
    });
  } catch (error) {
    console.error('Error fetching hourly metrics:', error);
    const statusCode = error.message.includes('Invalid date') ? 400 : 500;
    res.status(statusCode).json({
      error: 'Internal Server Error',
      message: error.message,
    });
  }
});

module.exports = router;
