const formatoFechaColombia = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Bogota',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/**
 * Fecha calendario en Colombia (YYYY-MM-DD). No usar toISOString() para esto:
 * devuelve la fecha UTC, que desde las 7 p. m. ya es la del día siguiente.
 */
export function fechaHoyColombia(ahora = new Date()) {
  const partes = Object.fromEntries(
    formatoFechaColombia.formatToParts(ahora).map((p) => [p.type, p.value]),
  )
  return `${partes.year}-${partes.month}-${partes.day}`
}
