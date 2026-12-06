import { createWhatsAppWebhook } from './whatsapp/webhook.js'
import legalDocumentRoutes from './routes/legalDocumentRoutes.js'
import {legalNoStore,legalErrorHandler} from './legal/documentRouter.js'
import supportOperationsRoutes from './routes/supportOperationsRoutes.js'
import supportTicketRoutes from './routes/supportTicketRoutes.js'
import { supportNoStore, supportErrorHandler } from './middleware/supportErrorHandler.js'
import capacityRoutes from './routes/capacityRoutes.js'
import petRoutes from './routes/petRoutes.js'
import salonOnboardingRoutes from './routes/salonOnboardingRoutes.js'
import salonSetupRoutes from './routes/salonSetupRoutes.js'
import express from 'express'

import appointmentRoutes from './routes/appointmentRoutes.js'
import authRoutes from './routes/authRoutes.js'
import availabilityRoutes from './routes/availabilityRoutes.js'
import bookingRoutes from './routes/bookingRoutes.js'
import calendarRoutes from './routes/calendarRoutes.js'
import serviceRoutes from './routes/serviceRoutes.js'
import employeeBlockedTimeRequestRoutes from './routes/employeeBlockedTimeRequestRoutes.js'
import employeeRoutes from './routes/employeeRoutes.js'
import employeeTimeOffRequestRoutes from './routes/employeeTimeOffRequestRoutes.js'
import clientRoutes from './routes/clientRoutes.js'
import healthRoutes from './routes/healthRoutes.js'
import invitationRoutes from './routes/invitationRoutes.js'
import salonMemberRoutes from './routes/salonMemberRoutes.js'

import {
  errorHandler,
  notFoundHandler,
} from './middleware/errorHandler.js'

export function createApp({
  authRouteMiddleware = [],
  privateRouteMiddleware = [],
  invitationRouter = invitationRoutes,
  onboardingRouter = salonOnboardingRoutes,
  legalRouter = legalDocumentRoutes,
  supportRouter = supportTicketRoutes,
  supportOperationsRouter = supportOperationsRoutes,
} = {}) {
  const app = express()

  app.use(createWhatsAppWebhook())

  // Support owns its 32 KiB parser and error sanitization; mount before the global parser.
  app.use('/api/support/operations', supportNoStore, ...authRouteMiddleware, supportOperationsRouter, supportErrorHandler)
  app.use('/api/support/tickets', supportNoStore, ...authRouteMiddleware, supportRouter, supportErrorHandler)

  app.use('/api/legal', legalNoStore, ...authRouteMiddleware, legalRouter, legalErrorHandler)

  app.use(express.json())

  app.use(
    '/api/health',
    healthRoutes
  )

  app.use(
    '/api/auth',
    ...authRouteMiddleware,
    authRoutes
  )

  app.use(
    '/api/invitations',
    ...authRouteMiddleware,
    invitationRouter
  )

  app.use('/api/salon-onboarding', ...authRouteMiddleware, onboardingRouter)

  app.use(
    '/api/appointments',
    ...privateRouteMiddleware,
    appointmentRoutes
  )

  app.use(
    '/api/availability',
    availabilityRoutes
  )

  app.use(
    '/api/bookings',
    bookingRoutes
  )

  app.use(
    '/api/calendar',
    ...privateRouteMiddleware,
    calendarRoutes
  )

  app.use(
    '/api/services',
    ...privateRouteMiddleware,
    serviceRoutes
  )

  app.use(
    '/api/employees',
    ...privateRouteMiddleware,
    employeeRoutes
  )

  app.use(
    '/api/clients',
    ...privateRouteMiddleware,
    clientRoutes,
    petRoutes
  )

  app.use(
    '/api/members',
    ...privateRouteMiddleware,
    salonMemberRoutes
  )

  app.use(
    '/api/time-off-requests',
    ...privateRouteMiddleware,
    employeeTimeOffRequestRoutes
  )

  app.use('/api/blocked-time-requests', ...privateRouteMiddleware, employeeBlockedTimeRequestRoutes)

  app.use('/api/salon-setup', ...privateRouteMiddleware, salonSetupRoutes)

  app.use('/api/dashboard/capacity', ...privateRouteMiddleware, capacityRoutes)

  app.use(notFoundHandler)
  app.use(errorHandler)

  return app
}
