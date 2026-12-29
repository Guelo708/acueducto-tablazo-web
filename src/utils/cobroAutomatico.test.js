import assert from 'node:assert/strict'
import test from 'node:test'
import {
  enviarLote,
  filtrarCobros,
  resumirLote,
  seleccionarCobros,
} from './cobroAutomatico.js'

const cobro = (cedula, saldoVencido, motivoNoEnviable = null) => ({
  cedula, saldoVencido, motivoNoEnviable,
})
const lote = (cobros, enviar, debeDetenerse = () => false) =>
  enviarLote({ cobros, enviar, alCambiar: () => {}, debeDetenerse })

test('por defecto cobra solo a quienes tienen saldo vencido y se les puede enviar', () => {
  const cobros = [cobro('1', 8000), cobro('2', 0), cobro('3', 8000, 'Sin celular válido'), cobro('4', 8000)]
  const cedulas = (lista) => lista.map((c) => c.cedula)
  assert.deepEqual(cedulas(seleccionarCobros(filtrarCobros(cobros), new Set(['4']))), ['1'])
  assert.deepEqual(cedulas(filtrarCobros(cobros, true)), ['1', '2', '3', '4'])
})

test('un fallo individual no impide enviar a los demas', async () => {
  const { resultados, motivoDetencion } = await lote([cobro('1'), cobro('2')], async (cedula) => {
    if (cedula === '1') throw new Error('Ya se le envió')
    return { estado: 'ENVIADO' }
  })
  assert.deepEqual(resumirLote(resultados), { enviados: 1, simulados: 0, sinConfirmar: 0, fallidos: 1 })
  assert.equal(resultados['1'].detalle, 'Ya se le envió')
  assert.equal(motivoDetencion, '')
})

test('un problema de la cuenta detiene el lote', async () => {
  const llamados = []
  const { motivoDetencion } = await lote([cobro('1'), cobro('2')], async (cedula) => {
    llamados.push(cedula)
    return { estado: 'FALLIDO', detalle: 'Clave vencida', detenerLote: true }
  })
  assert.deepEqual(llamados, ['1'])
  assert.equal(motivoDetencion, 'Clave vencida')
})

test('el operador puede detener el lote entre un mensaje y otro', async () => {
  const llamados = []
  const { motivoDetencion } = await lote(
    [cobro('1'), cobro('2')],
    async (cedula) => {
      llamados.push(cedula)
      return { estado: 'SIMULADO' }
    },
    () => llamados.length === 1,
  )
  assert.deepEqual(llamados, ['1'])
  assert.match(motivoDetencion, /operador/)
})
