# TenantOS Setup Guide

## Prerequisites
- Node.js (v18+ recommended) and npm
- MongoDB (local instance or Atlas cluster)
- Git

## Environment Variables
Create a .env file in ackend/ from ackend/.env.example and in rontend/ from rontend/.env.example:

- PORT: Port for the backend Express server (default: 5000)
- MASTER_DB_URI: MongoDB connection string for the master tenant database
- JWT_SECRET: Secret key used to sign authentication JSON Web Tokens
- BASE_DOMAIN: Base domain used for subdomain resolution (e.g., localhost or lvh.me)

## Local Setup Steps
1. Clone the repository and switch to your assigned branch (member-4 / sreechaitanya).
2. Install backend dependencies in ackend/ and copy .env.example to .env.
3. Install frontend dependencies in rontend/ and copy .env.example to .env.
4. Start the backend and frontend servers and verify connectivity.
