import assert from 'node:assert/strict'
import test from 'node:test'
import { planEstadoCuentaPages } from './estadoCuentaPagination.js'

const pageLayout = {
  firstPageStartY: 120,
  continuationPageStartY: 45,
  contentBottom: 257,
  paymentHeight: 58,
  paymentGap: 6,
  emptyStateHeight: 12,
}

function assertCompleteDistribution(pages, rowCount) {
  const dataPages = pages.filter((page) => page.type === 'data')
  const assignedRows = dataPages.flatMap((page) => page.rows)

  assert.deepEqual(
    assignedRows,
    Array.from({ length: rowCount }, (_, index) => index),
  )
  assert.equal(new Set(assignedRows).size, rowCount)
  assert.deepEqual(
    pages.map((page) => page.pageNumber),
    Array.from({ length: pages.length }, (_, index) => index + 1),
  )
  assert.ok(dataPages.every((page) => page.rows.length > 0 || page.emptyState))
}

for (const count of [1, 5, 13, 15, 20, 30, 50, 100, 200]) {
  test(`distribuye las ${count} obligaciones sin omitir ni duplicar filas`, () => {
    const pages = planEstadoCuentaPages({
      ...pageLayout,
      rowHeights: Array(count).fill(9),
    })

    assertCompleteDistribution(pages, count)
    assert.ok(pages.length <= Math.ceil(count / 2) + 2)
  })
}

test('genera una página válida cuando no hay obligaciones', () => {
  const pages = planEstadoCuentaPages({ ...pageLayout, rowHeights: [] })

  assertCompleteDistribution(pages, 0)
  assert.equal(pages[0].emptyState, true)
  assert.equal(pages[0].includesPayment, true)
  assert.equal(pages.length, 1)
})

test('llena la capacidad exacta calculada y continúa al superar una fila', () => {
  const capacity = Math.floor(
    (pageLayout.contentBottom - pageLayout.firstPageStartY) / 10,
  )
  const exactPages = planEstadoCuentaPages({
    ...pageLayout,
    rowHeights: Array(capacity).fill(10),
  })
  const overflowPages = planEstadoCuentaPages({
    ...pageLayout,
    rowHeights: Array(capacity + 1).fill(10),
  })

  assert.equal(exactPages[0].rows.length, capacity)
  assertCompleteDistribution(exactPages, capacity)
  assert.equal(overflowPages.filter((page) => page.type === 'data').length, 2)
  assert.ok(overflowPages.at(-1).rows.length >= 2)
  assertCompleteDistribution(overflowPages, capacity + 1)
})

test('mueve el bloque de pago completo a una página exclusiva si no cabe', () => {
  const pages = planEstadoCuentaPages({
    ...pageLayout,
    rowHeights: Array(15).fill(9),
  })

  assert.equal(pages.at(-1).type, 'payment')
  assert.equal(pages[0].includesPayment, false)
  assertCompleteDistribution(pages, 15)
})

test('coloca el bloque de pago después de la última fila cuando cabe', () => {
  const pages = planEstadoCuentaPages({
    ...pageLayout,
    rowHeights: Array(5).fill(9),
  })

  assert.equal(pages.length, 1)
  assert.equal(pages[0].includesPayment, true)
  assert.equal(pages[0].paymentY, pages[0].endY + pageLayout.paymentGap)
})

test('usa alturas reales de fila para páginas con texto de varias líneas', () => {
  const rowHeights = [9, 18, 9, 13, 9, 9, 18, 9, 9, 13, 9, 9, 18]
  const pages = planEstadoCuentaPages({
    ...pageLayout,
    firstPageStartY: 190,
    continuationPageStartY: 45,
    contentBottom: 257,
    rowHeights,
  })

  assertCompleteDistribution(pages, rowHeights.length)
  assert.ok(
    pages
      .filter((page) => page.type === 'data')
      .every((page) => page.endY <= pageLayout.contentBottom + 0.001),
  )
})

test('rechaza una fila que no puede caber y no puede avanzar la paginación', () => {
  assert.throws(
    () =>
      planEstadoCuentaPages({
        ...pageLayout,
        firstPageStartY: 250,
        continuationPageStartY: 250,
        contentBottom: 257,
        rowHeights: [9],
      }),
    /no cabe en una página carta/,
  )
})

