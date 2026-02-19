# Multi-stage build for efficient image size
FROM node:18-alpine AS builder

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci

# Production stage
FROM node:18-alpine

WORKDIR /app

# Copy package files from builder
COPY package*.json ./

# Install all dependencies (including dev for testing)
    RUN npm install

    # Copy application code
    COPY src ./src

    HEALTHCHECK --interval=30s --timeout=10s --start-period=20s --retries=3 \
      CMD node -e "require('http').get('http://localhost:8080/health', (r) => {if (r.statusCode !== 200) throw new Error(r.statusCode)})"

    # Run application
    CMD ["node", "src/app.js"]
