export function planEstadoCuentaPages({
  rowHeights,
  firstPageStartY,
  continuationPageStartY,
  contentBottom,
  paymentHeight,
  paymentGap,
  emptyStateHeight,
}) {
  const dimensions = [
    firstPageStartY,
    continuationPageStartY,
    contentBottom,
    paymentHeight,
    paymentGap,
    emptyStateHeight,
  ]
  if (
    !Array.isArray(rowHeights) ||
    dimensions.some((value) => !Number.isFinite(value)) ||
    rowHeights.some((height) => !Number.isFinite(height) || height <= 0) ||
    paymentHeight <= 0 ||
    paymentGap < 0 ||
    emptyStateHeight <= 0
  ) {
    throw new Error('Las dimensiones para paginar el estado de cuenta no son válidas.')
  }

  const pages = []
  let nextRowIndex = 0

  if (rowHeights.length === 0) {
    if (firstPageStartY + emptyStateHeight > contentBottom) {
      throw new Error('No hay espacio para el estado vacío del detalle.')
    }
    pages.push({
      type: 'data',
      rows: [],
      startY: firstPageStartY,
      endY: firstPageStartY + emptyStateHeight,
      emptyState: true,
    })
  } else {
    while (nextRowIndex < rowHeights.length) {
      const startY = pages.length === 0 ? firstPageStartY : continuationPageStartY
      let endY = startY
      const rows = []

      while (
        nextRowIndex < rowHeights.length &&
        endY + rowHeights[nextRowIndex] <= contentBottom + 0.001
      ) {
        rows.push(nextRowIndex)
        endY += rowHeights[nextRowIndex]
        nextRowIndex += 1
      }

      if (rows.length === 0) {
        throw new Error(`La obligación ${nextRowIndex + 1} no cabe en una página carta.`)
      }

      pages.push({ type: 'data', rows, startY, endY, emptyState: false })
    }
  }

  if (pages.length > 1) {
    const lastPage = pages[pages.length - 1]
    const previousPage = pages[pages.length - 2]

    while (lastPage.rows.length === 1 && previousPage.rows.length > 1) {
      const rowIndex = previousPage.rows[previousPage.rows.length - 1]
      const height = rowHeights[rowIndex]
      if (lastPage.endY + height > contentBottom + 0.001) break

      previousPage.rows.pop()
      previousPage.endY -= height
      lastPage.rows.unshift(rowIndex)
      lastPage.endY += height
    }
  }

  const lastDataPage = pages[pages.length - 1]
  lastDataPage.paymentY = lastDataPage.endY + paymentGap
  lastDataPage.includesPayment =
    lastDataPage.paymentY + paymentHeight <= contentBottom + 0.001

  if (!lastDataPage.includesPayment) {
    pages.push({ type: 'payment', rows: [], emptyState: false })
  }

  pages.forEach((page, index) => {
    page.pageNumber = index + 1
  })

  const assignedRows = pages
    .filter((page) => page.type === 'data')
    .flatMap((page) => page.rows)
  const uniqueRows = new Set(assignedRows)
  if (
    assignedRows.length !== rowHeights.length ||
    uniqueRows.size !== rowHeights.length ||
    [...uniqueRows].some((rowIndex) => rowIndex < 0 || rowIndex >= rowHeights.length)
  ) {
    throw new Error(
      `La paginación no conserva las obligaciones: recibidas ${rowHeights.length}, asignadas ${assignedRows.length}.`,
    )
  }

  return pages
}
