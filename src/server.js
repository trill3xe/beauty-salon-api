import 'dotenv/config';
import app from './app.js';
import { updateAppointmentStatuses } from './services/appointmentService.js';

const PORT = Number(process.env.PORT) || 3000;
const APPOINTMENT_STATUS_REFRESH_MS = 60_000;

async function refreshAppointmentStatuses() {
  try {
    await updateAppointmentStatuses();
  } catch (error) {
    console.error('Appointment status update failed:', error);
  }
}

const server = app.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});

refreshAppointmentStatuses();
const appointmentStatusTimer = setInterval(
  refreshAppointmentStatuses,
  APPOINTMENT_STATUS_REFRESH_MS
);
server.on('close', () => clearInterval(appointmentStatusTimer));
