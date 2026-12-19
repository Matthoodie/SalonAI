import { resolveAppointmentItems } from './appointmentItemsService.js'
import {
    zonedDateTimeToUtc,
} from '../utils/timezone.js'

import {
    timeToMinutes,
    minutesToTime,
} from '../utils/time.js'

import {
    findEmployeeAppointmentsForRange,
    findEmployeeBlockedTimesForRange,
    findEmployeeServiceQualification,
} from '../repositories/availabilityRepository.js'

import {
    findEmployeeById,
    findEmployeeDateOverride,
    findEmployeeTimeOff,
    findEmployeeWorkingHours,
    findSalonById,
    findServiceById,
} from '../repositories/appointmentRepository.js'

function getSalonDayRange(
    date,
    timeZone
) {
    const rangeStart =
        zonedDateTimeToUtc({
            date,
            time: '00:00:00',
            timeZone,
        })

    const [
        year,
        month,
        day,
    ] = date.split('-').map(Number)

    const nextDate = new Date(
        Date.UTC(
            year,
            month - 1,
            day + 1
        )
    )
        .toISOString()
        .slice(0, 10)

    const rangeEnd =
        zonedDateTimeToUtc({
            date: nextDate,
            time: '00:00:00',
            timeZone,
        })

    return {
        rangeStart,
        rangeEnd,
    }
}

function getDayOfWeek(date) {
    const [
        year,
        month,
        day,
    ] = date.split('-').map(Number)

    const utcDate = new Date(
        Date.UTC(
            year,
            month - 1,
            day
        )
    )

    const dayOfWeek =
        utcDate.getUTCDay()

    return dayOfWeek === 0
        ? 7
        : dayOfWeek
}


function resolveEffectiveWorkingWindow({
    workingHours,
    dateOverride,
    timeOff,
}) {
    if (timeOff) {
        return {
            available: false,
            reason: 'TIME_OFF',
            startTime: null,
            endTime: null,
        }
    }

    if (dateOverride) {
        if (!dateOverride.enabled) {
            return {
                available: false,
                reason: 'DAY_OFF',
                startTime: null,
                endTime: null,
            }
        }

        return {
            available: true,
            reason: null,
            startTime: dateOverride.start_time,
            endTime: dateOverride.end_time,
        }
    }

    if (!workingHours) {
        return {
            available: false,
            reason: 'DAY_OFF',
            startTime: null,
            endTime: null,
        }
    }

    return {
        available: true,
        reason: null,
        startTime: workingHours.start_time,
        endTime: workingHours.end_time,
    }
}

function generateCandidateSlots({
    startTime,
    endTime,
    durationMinutes,
    slotIntervalMinutes = 30,
}) {
    const startMinutes =
        timeToMinutes(startTime)

    const endMinutes =
        timeToMinutes(endTime)

    const normalizedDuration =
        Number(durationMinutes)

    const normalizedInterval =
        Number(slotIntervalMinutes)

    if (
        startMinutes === null ||
        endMinutes === null ||
        !Number.isFinite(normalizedDuration) ||
        normalizedDuration <= 0 ||
        !Number.isFinite(normalizedInterval) ||
        normalizedInterval <= 0
    ) {
        return []
    }

    const slots = []

    for (
        let candidateStart = startMinutes;
        candidateStart + normalizedDuration <= endMinutes;
        candidateStart += normalizedInterval
    ) {
        slots.push(
            minutesToTime(candidateStart)
        )
    }

    return slots
}

function hasBlockedTimeCollision({
    date,
    startTime,
    durationMinutes,
    blockedTimes,
    timeZone,
}) {
    if (!Array.isArray(blockedTimes)) {
        return false
    }

    const candidateStart =
        zonedDateTimeToUtc({
            date,
            time: `${startTime}:00`,
            timeZone,
        })

    const candidateEnd =
        new Date(
            candidateStart.getTime() +
            Number(durationMinutes) * 60 * 1000
        )

    return blockedTimes.some((blockedTime) => {
        const blockedStart =
            new Date(blockedTime.starts_at)

        const blockedEnd =
            new Date(blockedTime.ends_at)

        return (
            candidateStart < blockedEnd &&
            candidateEnd > blockedStart
        )
    })
}

function hasAppointmentCollision({
    date,
    startTime,
    durationMinutes,
    appointments,
    timeZone,
}) {
    if (!Array.isArray(appointments)) {
        return false
    }

    const candidateStart =
        zonedDateTimeToUtc({
            date,
            time: `${startTime}:00`,
            timeZone,
        })

    const candidateEnd =
        new Date(
            candidateStart.getTime() +
            Number(durationMinutes) * 60 * 1000
        )

    return appointments.some((appointment) => {
        const appointmentStart =
            new Date(appointment.starts_at)

        const appointmentEnd =
            new Date(appointment.ends_at)

        return (
            candidateStart < appointmentEnd &&
            candidateEnd > appointmentStart
        )
    })
}

export async function getAvailabilityDayContext({
    employeeId,
    serviceId,
    serviceIds,
    slotIntervalMinutes = 30,
    date,
}, db) {
    if (![15, 30].includes(slotIntervalMinutes)) {
      return { error: { status: 400, code: 'INVALID_SLOT_INTERVAL', message: 'Invalid slot interval.' } }
    }
    const employee =
        await findEmployeeById(employeeId, db)

    if (!employee) {
        return {
            error: {
                status: 404,
                code: 'EMPLOYEE_NOT_FOUND',
                message:
                    'Employee was not found.',
            },
        }
    }

    if (!employee.active) {
        return {
            error: {
                status: 400,
                code: 'EMPLOYEE_INACTIVE',
                message:
                    'Employee is not active.',
            },
        }
    }

    let service
    let selectedItems
    if (serviceIds !== undefined) {
      const selection = await resolveAppointmentItems({
        service_ids: serviceIds, salon_id: employee.salon_id, employee_id: employeeId,
      }, db)
      if (selection.error) return selection
      selectedItems = selection.data.items
      service = {
        id: selectedItems[0].service_id,
        default_duration_minutes: selection.data.duration_minutes,
        price_cents: selection.data.price_cents,
      }
    } else {
        service =
            await findServiceById(serviceId, db)

        if (!service) {
            return {
                error: {
                    status: 404,
                    code: 'SERVICE_NOT_FOUND',
                    message:
                        'Service was not found.',
                },
            }
        }

        if (!service.active) {
            return {
                error: {
                    status: 400,
                    code: 'SERVICE_INACTIVE',
                    message:
                        'Service is not active.',
                },
            }
        }

        if (
            Number(service.salon_id) !==
            Number(employee.salon_id)
        ) {
            return {
                error: {
                    status: 400,
                    code: 'SERVICE_EMPLOYEE_SALON_MISMATCH',
                    message:
                        'Service and employee do not belong to the same salon.',
                },
            }
        }

        const qualification =
            await findEmployeeServiceQualification(
                employeeId,
                serviceId,
                employee.salon_id, db
            )

        if (!qualification) {
            return {
                error: {
                    status: 400,
                    code: 'EMPLOYEE_NOT_QUALIFIED',
                    message:
                        'Employee is not qualified for the selected service.',
                },
            }
        }

    }

    const salon =
        await findSalonById(employee.salon_id, db)

    if (!salon) {
        return {
            error: {
                status: 404,
                code: 'SALON_NOT_FOUND',
                message:
                    'Salon was not found.',
            },
        }
    }

    if (!salon.active) {
        return {
            error: {
                status: 400,
                code: 'SALON_INACTIVE',
                message:
                    'Salon is not active.',
            },
        }
    }

    const dayOfWeek =
        getDayOfWeek(date)

    const {
        rangeStart,
        rangeEnd,
    } = getSalonDayRange(
        date,
        salon.timezone
    )

    // A snapshot uses one checked-out connection. Queue its reads sequentially.
    async function loadDay(reads) {
        if (!db) return Promise.all(reads.map(read => read()))
        const rows = []
        for (const read of reads) rows.push(await read())
        return rows
    }

    const [
        workingHours,
        dateOverride,
        timeOff,
        blockedTimes,
        appointments,
    ] = await loadDay([
        () => findEmployeeWorkingHours(
            employeeId,
            dayOfWeek, db
        ),
        () => findEmployeeDateOverride(
            employeeId,
            date, db
        ),
        () => findEmployeeTimeOff(
            employeeId,
            date, db
        ),
        () => findEmployeeBlockedTimesForRange(
            employeeId,
            rangeStart,
            rangeEnd, db
        ),
        () => findEmployeeAppointmentsForRange(
            employeeId,
            rangeStart,
            rangeEnd, db
        ),
    ])

    const effectiveWorkingWindow =
        resolveEffectiveWorkingWindow({
            workingHours,
            dateOverride,
            timeOff,
        })
    const candidateSlots =
        effectiveWorkingWindow.available
            ? generateCandidateSlots({
                slotIntervalMinutes,
                startTime:
                    effectiveWorkingWindow.startTime,
                endTime:
                    effectiveWorkingWindow.endTime,
                durationMinutes:
                    service.default_duration_minutes,
            })
            : []
    const slotsWithoutBlockedTime =
        candidateSlots.filter((startTime) => {
            return !hasBlockedTimeCollision({
                date,
                startTime,
                durationMinutes:
                    service.default_duration_minutes,
                blockedTimes,
                timeZone:
                    salon.timezone,
            })
        })

    const availableSlots =
        slotsWithoutBlockedTime.filter(
        (startTime) => {
            return !hasAppointmentCollision({
                date,
                startTime,
                durationMinutes:
                    service.default_duration_minutes,
                appointments,
                timeZone:
                    salon.timezone,
            })
        }
    )

    return {
        data: {
            employee,
            items: selectedItems,
            service,
            salon,
            date,
            dayOfWeek,
            rangeStart,
            rangeEnd,
            workingHours,
            dateOverride,
            timeOff,
            effectiveWorkingWindow,
            candidateSlots,
            slotsWithoutBlockedTime,
            availableSlots,
            blockedTimes,
            appointments,
        },
    }
}
