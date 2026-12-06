import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import authRoutes from './routes/authRoutes.js';
import serviceRoutes from './routes/serviceRoutes.js';
import specialistRoutes from './routes/specialistRoutes.js';
import appointmentRoutes from './routes/appointmentRoutes.js';
import profileRoutes from './routes/profileRoutes.js';
import { errorHandler } from './middleware/errorHandler.js';
import { ApiError } from './utils/ApiError.js';

const app = express();
const publicDirectory = path.join(path.dirname(fileURLToPath(import.meta.url)), '../public');

app.use(express.static(publicDirectory));
app.use(express.json());
app.use((req, res, next) => {
  if (
    req.body !== undefined &&
    (req.body === null || typeof req.body !== 'object' || Array.isArray(req.body))
  ) {
    return next(ApiError.badRequest('Тело запроса должно быть JSON-объектом'));
  }
  next();
});

app.get('/api/health', (req, res) => {
  res.status(200).json({ success: true, message: 'Beauty Salon API is running' });
});

app.use('/api/auth', authRoutes);
app.use('/api/services', serviceRoutes);
app.use('/api/specialists', specialistRoutes);
app.use('/api/appointments', appointmentRoutes);
app.use('/api/users', profileRoutes);

app.use((req, res, next) => {
  next(ApiError.notFound(`Маршрут ${req.method} ${req.originalUrl} не найден`));
});

app.use(errorHandler);

export default app;