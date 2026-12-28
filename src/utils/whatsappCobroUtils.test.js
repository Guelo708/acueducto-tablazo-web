import assert from 'node:assert/strict'
import test from 'node:test'
import {
  agregarSaldosAFacturas,
  agruparCarteraPorSuscriptor,
  agruparCodigosPredioPorCedula,
  construirMensajeCobroFactura,
  simularDistribucionFifo,
} from './whatsappCobroUtils.js'

const facturas = [
  { id: 1, cedulaPropietario: '10', codigoPredio: 'AP-1', mes: 1, anio: 2026, valorFactura: 15000, estado: 'PARCIAL' },
  { id: 2, cedulaPropietario: '10', codigoPredio: 'AP-1', mes: 2, anio: 2026, valorFactura: 15000, estado: 'PENDIENTE' },
  { id: 3, cedulaPropietario: '10', codigoPredio: 'AP-1', mes: 3, anio: 2026, valorFactura: 15000, estado: 'PAGADA' },
]
const pagos = [
  { facturaId: 1, valorPagado: 4000 },
  { facturaId: 1, valorPagado: 6000 },
]

test('calcula abonos y saldo de cada factura', () => {
  const conSaldo = agregarSaldosAFacturas(facturas, pagos)
  assert.deepEqual(
    conSaldo.map((f) => [f.totalAbonado, f.saldoPendiente]),
    [[10000, 5000], [0, 15000], [0, 0]],
  )
  const [grupo] = agruparCarteraPorSuscriptor({ facturas: conSaldo })
  assert.equal(grupo.totalAdeudado, 20000)
  assert.equal(grupo.facturasPendientes[0].totalAbonado, 10000)
})

test('el cobro individual pide el saldo y no el valor total', () => {
  const [parcial, pendiente] = agregarSaldosAFacturas(facturas, pagos)
  const opciones = { urlPortal: 'https://ejemplo.test/consulta' }
  const mensajeParcial = construirMensajeCobroFactura(parcial, opciones)
  assert.match(mensajeParcial, /saldo pendiente de \*\$\s?5\.000\*/)
  assert.match(mensajeParcial, /abonos por \$\s?10\.000/)
  const mensajePendiente = construirMensajeCobroFactura(pendiente, opciones)
  assert.match(mensajePendiente, /saldo pendiente de \*\$\s?15\.000\*/)
  assert.doesNotMatch(mensajePendiente, /abonos/)
})

test('asocia los predios a la cedula del propietario que envia la API', () => {
  assert.deepEqual(
    agruparCodigosPredioPorCedula([
      { codigoPredio: 'AP-1', propietario: { cedula: '10' } },
      { codigoPredio: 'AP-2', propietario: { cedula: '10' } },
      { codigoPredio: 'AP-3', propietario: null },
    ]),
    { 10: ['AP-1', 'AP-2'] },
  )
})

test('un abono parcial no saca de mora a una factura vencida', () => {
  const simular = (estado) =>
    simularDistribucionFifo({
      facturasPendientes: [{ id: 1, mes: 1, anio: 2026, estado, saldoPendiente: 8000 }],
      montoConsignado: 4000,
    })
  const vencida = simular('VENCIDA')
  assert.equal(vencida.detalle[0].estadoResultante, 'VENCIDA')
  assert.equal(vencida.parcialesCount, 1)
  assert.equal(simular('PENDIENTE').detalle[0].estadoResultante, 'PARCIAL')
})
