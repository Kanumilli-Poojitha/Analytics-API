// Mock data generation and aggregation service
const generateMockDailyMetrics = () => {
  const startDate = new Date('2024-11-01');
  const endDate = new Date('2025-02-17');
  const metrics = [];

  for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
    const date = d.toISOString().split('T')[0];
    metrics.push({
      date,
      users_active: Math.floor(Math.random() * 500) + 100,
      page_views: Math.floor(Math.random() * 5000) + 1000,
      revenue: parseFloat((Math.random() * 1000 + 100).toFixed(2)),
    });
  }

  return metrics;
};

const generateMockHourlyMetrics = () => {
  const startDate = new Date('2025-02-15T00:00:00Z');
  const endDate = new Date('2025-02-17T23:00:00Z');
  const metrics = [];

  for (let d = new Date(startDate); d <= endDate; d.setHours(d.getHours() + 1)) {
    const timestamp = d.toISOString();
    metrics.push({
      timestamp,
      users_active: Math.floor(Math.random() * 100) + 10,
      page_views: Math.floor(Math.random() * 1000) + 100,
      revenue: parseFloat((Math.random() * 100 + 10).toFixed(2)),
    });
  }

  return metrics;
};

// Cached datasets
let dailyMetrics = null;
let hourlyMetrics = null;

const initializeMetrics = () => {
  if (!dailyMetrics) {
    dailyMetrics = generateMockDailyMetrics();
  }
  if (!hourlyMetrics) {
    hourlyMetrics = generateMockHourlyMetrics();
  }
};

const validateDate = (dateString) => {
  if (!dateString) return null;
  const regex = /^\d{4}-\d{2}-\d{2}$/;
  if (!regex.test(dateString)) {
    throw new Error(`Invalid date format: ${dateString}. Expected YYYY-MM-DD`);
  }
  const date = new Date(dateString);
  if (isNaN(date.getTime())) {
    throw new Error(`Invalid date: ${dateString}`);
  }
  return dateString;
};

const getDailyMetrics = (startDate, endDate) => {
  initializeMetrics();

  if (startDate) {
    startDate = validateDate(startDate);
  }
  if (endDate) {
    endDate = validateDate(endDate);
  }

  if (startDate && endDate && startDate > endDate) {
    throw new Error('start_date must not be after end_date');
  }

  return dailyMetrics.filter((metric) => {
    if (startDate && metric.date < startDate) return false;
    if (endDate && metric.date > endDate) return false;
    return true;
  });
};

const getHourlyMetrics = (startDate, endDate) => {
  initializeMetrics();

  if (startDate) {
    startDate = validateDate(startDate);
  }
  if (endDate) {
    endDate = validateDate(endDate);
  }

  if (startDate && endDate && startDate > endDate) {
    throw new Error('start_date must not be after end_date');
  }

  return hourlyMetrics.filter((metric) => {
    const metricDate = metric.timestamp.split('T')[0];
    if (startDate && metricDate < startDate) return false;
    if (endDate && metricDate > endDate) return false;
    return true;
  });
};

module.exports = {
  getDailyMetrics,
  getHourlyMetrics,
  initializeMetrics,
};
