import { useEffect, useMemo, useState } from 'react'
import AdminModal from '../AdminModal/AdminModal.jsx'
import { registrarPagoConsolidado } from '../../services/pagoService.js'
import { fechaHoyColombia } from '../../utils/fechaUtils.js'
import {
  formatPeriodo,
  moneyFormat,
  simularDistribucionFifo,
} from '../../utils/whatsappCobroUtils.js'

const paymentMethods = [
  'EFECTIVO',
  'TRANSFERENCIA',
  'NEQUI',
  'TARJETA_DEBITO',
  'TARJETA_CREDITO',
  'DAVIPLATA',
  'RECAUDO_CONVENIO',
]

function PagoConsolidadoModal({
  isOpen,
  suscriptorPreseleccionado = null,
  carteraAgrupada = [],
  onClose,
  onSuccess,
}) {
  const [selectedCedula, setSelectedCedula] = useState('')
  const [codigoPredio, setCodigoPredio] = useState('')
  const [valorTotalPagado, setValorTotalPagado] = useState('')
  const [fechaPago, setFechaPago] = useState(
    fechaHoyColombia(),
  )
  const [metodoPago, setMetodoPago] = useState('NEQUI')
  const [observacion, setObservacion] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const grupoActivo = useMemo(() => {
    if (suscriptorPreseleccionado) return suscriptorPreseleccionado
    if (!selectedCedula) return null
    return (
      carteraAgrupada.find(
        (g) => String(g.cedula) === String(selectedCedula),
      ) || null
    )
  }, [suscriptorPreseleccionado, selectedCedula, carteraAgrupada])

  useEffect(() => {
    if (!isOpen) return
    setError('')
    setCodigoPredio('')
    setFechaPago(fechaHoyColombia())
    setMetodoPago('NEQUI')
    setObservacion('')

    if (suscriptorPreseleccionado) {
      setSelectedCedula(String(suscriptorPreseleccionado.cedula))
      setValorTotalPagado(suscriptorPreseleccionado.totalAdeudado || '')
    } else {
      setSelectedCedula('')
      setValorTotalPagado('')
    }
  }, [isOpen, suscriptorPreseleccionado])

  const simulacion = useMemo(() => {
    if (!grupoActivo) return null
    return simularDistribucionFifo({
      facturasPendientes: grupoActivo.facturasPendientes,
      montoConsignado: valorTotalPagado,
      codigoPredioFiltro: codigoPredio,
    })
  }, [grupoActivo, valorTotalPagado, codigoPredio])

  if (!isOpen) return null

  function handleSelectSuscriptor(cedula) {
    setSelectedCedula(cedula)
    setCodigoPredio('')
    setError('')
    const encontrado = carteraAgrupada.find(
      (g) => String(g.cedula) === String(cedula),
    )
    setValorTotalPagado(encontrado ? encontrado.totalAdeudado : '')
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!grupoActivo || !simulacion) return

    if (simulacion.excedeDeuda) {
      setError(
        `El monto ingresado (${moneyFormat(valorTotalPagado)}) supera la deuda pendiente (${moneyFormat(simulacion.deudaAplicable)}).`,
      )
      return
    }

    try {
      setBusy(true)
      setError('')

      const respuesta = await registrarPagoConsolidado({
        cedula: grupoActivo.cedula,
        codigoPredio: codigoPredio || null,
        valorTotalPagado: Number(valorTotalPagado),
        fechaPago,
        metodoPago,
        observacion: observacion || null,
      })

      if (onSuccess) {
        await onSuccess({
          resultado: respuesta,
          grupo: grupoActivo,
        })
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const titulo = grupoActivo
    ? `Pagar varias facturas en una sola consignación · ${grupoActivo.titular}`
    : 'Pagar varias facturas en una sola consignación'

  return (
    <AdminModal
      title={titulo}
      onClose={() => !busy && onClose()}
      actions={
        <>
          <button
            className="admin-button admin-button--secondary"
            onClick={onClose}
            type="button"
            disabled={busy}
          >
            Cancelar
          </button>
          <button
            className="admin-button admin-button--primary"
            type="submit"
            form="pago-consolidado-shared-form"
            disabled={
              busy ||
              !grupoActivo ||
              !simulacion ||
              simulacion.excedeDeuda ||
              simulacion.totalAplicado <= 0
            }
          >
            {busy
              ? 'Aplicando pagos...'
              : `Confirmar pago (${moneyFormat(simulacion?.totalAplicado || 0)})`}
          </button>
        </>
      }
    >
      {error && (
        <div
          className="entity-feedback entity-feedback--error"
          style={{ marginBottom: '1rem' }}
        >
          {error}
        </div>
      )}

      <form
        id="pago-consolidado-shared-form"
        className="admin-form"
        onSubmit={handleSubmit}
      >
        <div className="admin-form__grid">
          {!suscriptorPreseleccionado && (
            <label className="admin-form__field admin-form__field--full">
              Suscriptor con saldo pendiente
              <select
                required
                value={selectedCedula}
                onChange={(e) => handleSelectSuscriptor(e.target.value)}
              >
                <option value="">Selecciona un suscriptor...</option>
                {carteraAgrupada.map((g) => (
                  <option key={g.cedula} value={g.cedula}>
                    {g.titular} (CC: {g.cedula}) {'·'} {g.cantidadFacturas}{' '}
                    {g.cantidadFacturas === 1 ? 'factura' : 'facturas'} {'·'}{' '}
                    {moneyFormat(g.totalAdeudado)}
                  </option>
                ))}
              </select>
            </label>
          )}

          {grupoActivo && simulacion && (
            <div
              className="admin-form__field--full"
              style={{
                padding: '0.95rem',
                background: 'var(--theme-surface-soft)',
                borderRadius: 'var(--radius-small)',
                border: '1px solid var(--theme-border)',
              }}
            >
              <p style={{ margin: '0 0 0.35rem' }}>
                <strong>Suscriptor:</strong> {grupoActivo.titular} (CC:{' '}
                {grupoActivo.cedula})
              </p>
              <p style={{ margin: '0 0 0.6rem' }}>
                <strong>Deuda total aplicable:</strong>{' '}
                <span style={{ fontSize: '1.05rem', fontWeight: 800 }}>
                  {moneyFormat(simulacion.deudaAplicable)}
                </span>{' '}
                ({simulacion.detalle.length}{' '}
                {simulacion.detalle.length === 1 ? 'factura' : 'facturas'})
              </p>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() =>
                    setValorTotalPagado(simulacion.deudaAplicable)
                  }
                  style={{
                    padding: '0.38rem 0.75rem',
                    borderRadius: 'var(--radius-small)',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    border: '1px solid #0033A0',
                    backgroundColor: '#e8f0fe',
                    color: '#0033A0',
                  }}
                >
                  {`Saldar deuda total (${moneyFormat(simulacion.deudaAplicable)})`}
                </button>

                {simulacion.deudaVencidaAplicable > 0 &&
                  simulacion.deudaVencidaAplicable <
                    simulacion.deudaAplicable && (
                    <button
                      type="button"
                      onClick={() =>
                        setValorTotalPagado(simulacion.deudaVencidaAplicable)
                      }
                      style={{
                        padding: '0.38rem 0.75rem',
                        borderRadius: 'var(--radius-small)',
                        fontSize: '0.82rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        border: '1px solid #b45309',
                        backgroundColor: '#fef3c7',
                        color: '#92400e',
                      }}
                    >
                      {`Pagar solo vencidas (${moneyFormat(simulacion.deudaVencidaAplicable)})`}
                    </button>
                  )}
              </div>
            </div>
          )}

          {grupoActivo && grupoActivo.codigosPredio?.length > 1 && (
            <label className="admin-form__field admin-form__field--full">
              Aplicar consignación a
              <select
                value={codigoPredio}
                onChange={(e) => {
                  const nuevoPredio = e.target.value
                  setCodigoPredio(nuevoPredio)
                  const sim = simularDistribucionFifo({
                    facturasPendientes: grupoActivo.facturasPendientes,
                    montoConsignado: valorTotalPagado,
                    codigoPredioFiltro: nuevoPredio,
                  })
                  setValorTotalPagado(sim.deudaAplicable)
                }}
              >
                <option value="">
                  Todos los predios del suscriptor (
                  {grupoActivo.codigosPredio.join(', ')})
                </option>
                {grupoActivo.codigosPredio.map((cod) => (
                  <option key={cod} value={cod}>
                    Solo predio {cod}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label className="admin-form__field">
            Valor total consignado
            <input
              required
              min="1"
              type="number"
              disabled={!grupoActivo}
              value={valorTotalPagado}
              onChange={(e) => setValorTotalPagado(e.target.value)}
            />
          </label>

          <label className="admin-form__field">
            Fecha de consignación
            <input
              required
              type="date"
              disabled={!grupoActivo}
              value={fechaPago}
              onChange={(e) => setFechaPago(e.target.value)}
            />
          </label>

          <label className="admin-form__field admin-form__field--full">
            {'Método de pago'}
            <select
              disabled={!grupoActivo}
              value={metodoPago}
              onChange={(e) => setMetodoPago(e.target.value)}
            >
              {paymentMethods.map((m) => (
                <option key={m} value={m}>
                  {m.replaceAll('_', ' ')}
                </option>
              ))}
            </select>
          </label>

          <label className="admin-form__field admin-form__field--full">
            {'Referencia / Observación'}
            <input
              type="text"
              disabled={!grupoActivo}
              placeholder="Ej: Comprobante Nequi #84920 o transferencia Bancolombia"
              value={observacion}
              onChange={(e) => setObservacion(e.target.value)}
            />
          </label>
        </div>
      </form>

      {simulacion?.excedeDeuda && (
        <div
          className="entity-feedback entity-feedback--error"
          style={{ marginTop: '0.9rem' }}
        >
          {`El valor ingresado supera la deuda total aplicable por ${moneyFormat(simulacion.excedente)}. Ajusta el monto al máximo adeudado (${moneyFormat(simulacion.deudaAplicable)}).`}
        </div>
      )}

      {grupoActivo && simulacion && (
        <div style={{ marginTop: '1.15rem' }}>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '0.5rem',
              marginBottom: '0.55rem',
            }}
          >
            <strong style={{ fontSize: '0.92rem' }}>
              Reparto automático (empezando por la factura más antigua):
            </strong>
            <span
              style={{
                fontSize: '0.82rem',
                color: 'var(--theme-text-muted)',
                fontWeight: 700,
              }}
            >
              {`${simulacion.saldadasCount} saldada(s) · ${simulacion.parcialesCount} parcial(es) · Saldo final: ${moneyFormat(simulacion.saldoFinalEst)}`}
            </span>
          </div>

          <div
            className="entity-table-wrap"
            style={{
              maxHeight: '240px',
              border: '1px solid var(--theme-border)',
              borderRadius: 'var(--radius-small)',
            }}
          >
            <table className="entity-table">
              <thead>
                <tr>
                  <th>Periodo</th>
                  <th>Predio</th>
                  <th>Saldo actual</th>
                  <th>Valor aplicado</th>
                  <th>Nuevo estado</th>
                </tr>
              </thead>
              <tbody>
                {simulacion.detalle.map((item) => (
                  <tr
                    key={item.id}
                    style={{
                      opacity: item.montoAplicado > 0 ? 1 : 0.65,
                    }}
                  >
                    <td>
                      <strong>{formatPeriodo(item.mes, item.anio)}</strong>
                    </td>
                    <td>{item.codigoPredio}</td>
                    <td>{moneyFormat(item.saldoPendiente)}</td>
                    <td>
                      {item.montoAplicado > 0 ? (
                        <strong style={{ color: '#16a34a' }}>
                          +{moneyFormat(item.montoAplicado)}
                        </strong>
                      ) : (
                        <span>$0</span>
                      )}
                    </td>
                    <td>
                      <span
                        className={`status-badge status-badge--${item.estadoResultante}`}
                      >
                        {item.estadoResultante}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </AdminModal>
  )
}

export default PagoConsolidadoModal