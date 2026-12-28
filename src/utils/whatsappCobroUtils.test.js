import assert from 'node:assert/strict'
import test from 'node:test'
import {
  PLANTILLAS_PREDEFINIDAS,
  renderizarMensajeConPlantilla,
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

function mensajeDeMora(t, facturasMora) {
  globalThis.window = { location: { origin: 'https://ejemplo.test' } }
  t.after(() => delete globalThis.window)
  const [grupo] = agruparCarteraPorSuscriptor({ facturas: facturasMora })
  return renderizarMensajeConPlantilla(PLANTILLAS_PREDEFINIDAS.MORA_CORTE.texto, grupo).replace(/\u00a0/g, ' ')
}

const facturaMora = (id, codigoPredio, mes, estado, saldoPendiente) => ({
  id, codigoPredio, mes, anio: 2026, estado, saldoPendiente, cedulaPropietario: '10', nombrePropietario: 'Ana',
})

test('el aviso prioritario cobra como mora solo lo vencido', (t) => {
  const mensaje = mensajeDeMora(t, [
    facturaMora(1, 'AP-1', 10, 'VENCIDA', 8000),
    facturaMora(2, 'AP-1', 11, 'VENCIDA', 4000),
    facturaMora(3, 'AP-2', 12, 'PENDIENTE', 9000),
  ])
  assert.match(mensaje, /\*2 facturas vencidas\* \(periodos \*10\/2026\* a \*11\/2026\*\) por un saldo en mora de \*\$ 12\.000\*/)
  assert.match(mensaje, /Predio\(s\): \*AP-1\*\n/)
  assert.match(mensaje, /Aparte tiene \*1 factura pendiente\* correspondiente al periodo \*12\/2026\* por \*\$ 9\.000\*/)
  assert.doesNotMatch(mensaje, /21\.000|[{}]/)
})

test('el aviso prioritario no menciona pendientes si todo esta vencido', (t) => {
  const mensaje = mensajeDeMora(t, [facturaMora(1, 'AP-1', 11, 'VENCIDA', 8000)])
  assert.match(mensaje, /\*1 factura vencida\*/)
  assert.doesNotMatch(mensaje, /Aparte tiene|[{}]/)
})

test('sin facturas vencidas se usa el cobro estandar y no el aviso de mora', (t) => {
  const mensaje = mensajeDeMora(t, [facturaMora(1, 'AP-1', 12, 'PENDIENTE', 8000)])
  assert.doesNotMatch(mensaje, /AVISO PRIORITARIO|mora|suspensión|[{}]/)
  assert.match(mensaje, /saldo total acumulado de \*\$ 8\.000\*/)
})
