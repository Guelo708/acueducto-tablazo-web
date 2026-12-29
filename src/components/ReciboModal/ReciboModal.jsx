import { useState } from 'react'
import { Link } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import logoAcueducto from '../../assets/logo-acueducto.png'
import { normalizarTelefonoColombia } from '../../utils/whatsappCobroUtils.js'
import './ReciboModal.css'
import { obtenerUrlPublica } from '../../utils/portalUrl.js'

const money = (v) =>
  new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(Number(v) || 0)

const formatPeriodo = (mes, anio) =>
  `${String(mes || '').padStart(2, '0')}/${anio || ''}`

function ReciboModal({ pago, pagosConsolidados = null, onClose }) {
  const [sinQr, setSinQr] = useState(true)

  if (!pago) return null

  const listaBruta =
    Array.isArray(pagosConsolidados) && pagosConsolidados.length > 0
      ? pagosConsolidados
      : Array.isArray(pago.pagosConsolidados) && pago.pagosConsolidados.length > 0
        ? pago.pagosConsolidados
        : [pago]

  const listaOrdenada = [...listaBruta].sort((a, b) => {
    if (Number(a.anioFactura) !== Number(b.anioFactura)) {
      return Number(a.anioFactura) - Number(b.anioFactura)
    }
    if (Number(a.mesFactura) !== Number(b.mesFactura)) {
      return Number(a.mesFactura) - Number(b.mesFactura)
    }
    return Number(a.id || 0) - Number(b.id || 0)
  })

  const pagoPrincipal = listaOrdenada[0] || pago
  const esConsolidado = listaOrdenada.length > 1
  const numeroReciboUnico = String(pagoPrincipal.id).padStart(5, '0')

  const totalRecibido = listaOrdenada.reduce(
    (acc, item) => acc + Number(item.valorPagado || 0),
    0,
  )

  const prediosUnicos = Array.from(
    new Set(listaOrdenada.map((item) => item.codigoPredio).filter(Boolean)),
  )

  const primera = listaOrdenada[0]
  const ultima = listaOrdenada[listaOrdenada.length - 1]
  const periodoDesde = primera
    ? formatPeriodo(primera.mesFactura, primera.anioFactura)
    : ''
  const periodoHasta = ultima
    ? formatPeriodo(ultima.mesFactura, ultima.anioFactura)
    : ''

  const textoPeriodos = esConsolidado
    ? `${periodoDesde} a ${periodoHasta} (${listaOrdenada.length} facturas)`
    : periodoDesde

  const saldadasCount = listaOrdenada.filter(
    (item) => item.estadoFactura === 'PAGADA',
  ).length
  const parcialesCount = listaOrdenada.filter(
    (item) => item.estadoFactura !== 'PAGADA',
  ).length

  const resumenEstado = esConsolidado
    ? [
        saldadasCount > 0 ? `${saldadasCount} saldada(s)` : '',
        parcialesCount > 0 ? `${parcialesCount} parcial(es)` : '',
      ]
        .filter(Boolean)
        .join(', ') || 'APLICADO'
    : pagoPrincipal.estadoFactura

  const firma = pagoPrincipal.codigoVerificacion || 'SIN-FIRMA'

  const urlVerificacion = esConsolidado
    ? `${obtenerUrlPublica()}/verificar-recibo?id=${pagoPrincipal.id}&firma=${encodeURIComponent(firma)}&consolidado=1&total=${totalRecibido}&cuotas=${listaOrdenada.length}&desde=${encodeURIComponent(periodoDesde)}&hasta=${encodeURIComponent(periodoHasta)}`
    : `${obtenerUrlPublica()}/verificar-recibo?id=${pagoPrincipal.id}&firma=${encodeURIComponent(firma)}`

  const textoWhatsApp = sinQr
    ? esConsolidado
      ? `Recibo de Pago Acueducto *#${numeroReciboUnico}* - *Acueducto Vereda El Tablazo* (NIT 811.022.038-6)\n\n` +
        `Suscriptor: *${pagoPrincipal.nombrePropietario}*\n` +
        `Predio(s): *${prediosUnicos.join(', ')}*\n` +
        `Periodos cubiertos: *${periodoDesde} a ${periodoHasta}* (${listaOrdenada.length} facturas)\n` +
        `Valor total recibido: *${money(totalRecibido)}*\n` +
        `Medio de pago: *${pagoPrincipal.metodoPago?.replaceAll('_', ' ')}*\n` +
        `Fecha: *${pagoPrincipal.fechaPago}*\n\n` +
        `¡Muchas gracias por su pago!`
      : `Recibo de Pago Acueducto *#${numeroReciboUnico}* - *Acueducto Vereda El Tablazo* (NIT 811.022.038-6)\n\n` +
        `Suscriptor: *${pagoPrincipal.nombrePropietario}*\n` +
        `Predio: *${pagoPrincipal.codigoPredio}*\n` +
        `Periodo: *${periodoDesde}*\n` +
        `Valor pagado: *${money(totalRecibido)}*\n` +
        `Medio de pago: *${pagoPrincipal.metodoPago?.replaceAll('_', ' ')}*\n` +
        `Fecha: *${pagoPrincipal.fechaPago}*\n\n` +
        `¡Muchas gracias por su pago!`
    : esConsolidado
      ? `Comprobante Oficial de Pago Consolidado *#${numeroReciboUnico}* - *Acueducto Vereda El Tablazo* (NIT 811.022.038-6)\n\n` +
        `Suscriptor: *${pagoPrincipal.nombrePropietario}*\n` +
        `Predio(s): *${prediosUnicos.join(', ')}*\n` +
        `Periodos cubiertos: *${periodoDesde} a ${periodoHasta}* (${listaOrdenada.length} facturas)\n` +
        `Valor total recibido: *${money(totalRecibido)}*\n` +
        `Fecha: *${pagoPrincipal.fechaPago}*\n` +
        `Sello digital: *${firma}*\n\n` +
        `Verifica la autenticidad de este recibo aquí:\n${urlVerificacion}`
      : `Comprobante Oficial de Pago *#${numeroReciboUnico}* - *Acueducto Vereda El Tablazo* (NIT 811.022.038-6)\n\n` +
        `Suscriptor: *${pagoPrincipal.nombrePropietario}*\n` +
        `Predio: *${pagoPrincipal.codigoPredio}*\n` +
        `Periodo: *${periodoDesde}*\n` +
        `Valor pagado: *${money(totalRecibido)}*\n` +
        `Fecha: *${pagoPrincipal.fechaPago}*\n` +
        `Sello digital: *${firma}*\n\n` +
        `Verifica la autenticidad de este recibo aquí:\n${urlVerificacion}`

  const mensajeWhatsApp = encodeURIComponent(textoWhatsApp)

  const celularRaw = pago.celular || pago.telefono || pagoPrincipal.celular || ''
  const celInfo = celularRaw ? normalizarTelefonoColombia(celularRaw) : null
  const urlWhatsApp =
    celInfo?.valido && celInfo.waNumber
      ? `https://wa.me/${celInfo.waNumber}?text=${mensajeWhatsApp}`
      : `https://wa.me/?text=${mensajeWhatsApp}`

  return (
    <div className="recibo-overlay" onClick={onClose}>
      <div
        id="recibo-imprimible"
        className="recibo-dialog"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="recibo-sheet">
          <header className="recibo-sheet__header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
              <img
                src={logoAcueducto}
                alt="Logo Acueducto Vereda El Tablazo"
                style={{
                  width: '54px',
                  height: '54px',
                  borderRadius: '10px',
                  objectFit: 'contain',
                  backgroundColor: '#ffffff',
                  padding: '3px',
                  flexShrink: 0,
                }}
              />
              <div>
                <span className="recibo-sheet__badge">
                  {sinQr
                    ? 'Recibo de Pago Acueducto'
                    : esConsolidado
                      ? 'Comprobante Oficial Consolidado'
                      : 'Comprobante Oficial'}
                </span>
                <h2 className="recibo-sheet__title">Acueducto Vereda El Tablazo</h2>
                <small style={{ color: '#e0f2fe', display: 'block' }}>
                  NIT 811.022.038-6 · Junta Administradora Comunitaria
                </small>
              </div>
            </div>
            <div className="recibo-sheet__num">
              <span>Recibo N.°</span>
              <strong>#{numeroReciboUnico}</strong>
              {esConsolidado && (
                <small
                  style={{
                    display: 'block',
                    fontSize: '0.72rem',
                    color: '#e0f2fe',
                    marginTop: '0.15rem',
                  }}
                >
                  {listaOrdenada.length} facturas
                </small>
              )}
            </div>
          </header>

          <div className="recibo-sheet__body">
            <div className="recibo-sheet__amount-box">
              <span>
                {esConsolidado ? 'Valor Total Recibido' : 'Valor Recibido'}
              </span>
              <strong>{money(totalRecibido)}</strong>
            </div>

            <dl className="recibo-sheet__grid">
              <div className="recibo-sheet__field">
                <dt>Suscriptor Titular</dt>
                <dd>{pagoPrincipal.nombrePropietario}</dd>
              </div>
              <div className="recibo-sheet__field">
                <dt>Documento / Cédula</dt>
                <dd>{pagoPrincipal.cedulaPropietario}</dd>
              </div>
              <div className="recibo-sheet__field">
                <dt>{esConsolidado ? 'Predio(s) Cubierto(s)' : 'Código de Predio'}</dt>
                <dd>{prediosUnicos.join(', ')}</dd>
              </div>
              <div className="recibo-sheet__field">
                <dt>{esConsolidado ? 'Periodos Cubiertos' : 'Periodo Facturado'}</dt>
                <dd>{textoPeriodos}</dd>
              </div>
              <div className="recibo-sheet__field">
                <dt>Fecha de Pago</dt>
                <dd>{pagoPrincipal.fechaPago}</dd>
              </div>
              <div className="recibo-sheet__field">
                <dt>Método / Estado</dt>
                <dd>
                  {pagoPrincipal.metodoPago?.replaceAll('_', ' ')} · {resumenEstado}
                </dd>
              </div>
              {pagoPrincipal.observacion && (
                <div className="recibo-sheet__field" style={{ gridColumn: '1 / -1' }}>
                  <dt>Observación</dt>
                  <dd>{pagoPrincipal.observacion}</dd>
                </div>
              )}
            </dl>

            {esConsolidado && (
              <div
                style={{
                  marginTop: '0.85rem',
                  border: '1px solid #cbd5e1',
                  borderRadius: '10px',
                  overflow: 'hidden',
                  backgroundColor: '#f8fafc',
                }}
              >
                <div
                  style={{
                    padding: '0.45rem 0.75rem',
                    backgroundColor: '#e2e8f0',
                    color: '#0f172a',
                    fontSize: '0.76rem',
                    fontWeight: 800,
                    textTransform: 'uppercase',
                    letterSpacing: '0.03em',
                    display: 'flex',
                    justifyContent: 'space-between',
                  }}
                >
                  <span>Detalle de facturas cubiertas</span>
                  <span>{listaOrdenada.length} periodos</span>
                </div>
                <div>
                  <table
                    style={{
                      width: '100%',
                      borderCollapse: 'collapse',
                      fontSize: '0.8rem',
                      color: '#1e293b',
                    }}
                  >
                    <thead>
                      <tr
                        style={{
                          borderBottom: '1px solid #cbd5e1',
                          backgroundColor: '#f1f5f9',
                          textAlign: 'left',
                        }}
                      >
                        <th style={{ padding: '0.35rem 0.65rem' }}>Factura</th>
                        <th style={{ padding: '0.35rem 0.65rem' }}>Predio</th>
                        <th style={{ padding: '0.35rem 0.65rem' }}>Periodo</th>
                        <th style={{ padding: '0.35rem 0.65rem' }}>Aplicado</th>
                        <th style={{ padding: '0.35rem 0.65rem' }}>Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {listaOrdenada.map((item) => (
                        <tr
                          key={item.id}
                          style={{ borderBottom: '1px solid #e2e8f0' }}
                        >
                          <td style={{ padding: '0.32rem 0.65rem', fontWeight: 700 }}>
                            Fac. #{String(item.facturaId || item.id).padStart(4, '0')}
                          </td>
                          <td style={{ padding: '0.32rem 0.65rem' }}>
                            {item.codigoPredio}
                          </td>
                          <td style={{ padding: '0.32rem 0.65rem' }}>
                            {formatPeriodo(item.mesFactura, item.anioFactura)}
                          </td>
                          <td style={{ padding: '0.32rem 0.65rem', fontWeight: 700 }}>
                            {money(item.valorPagado)}
                          </td>
                          <td style={{ padding: '0.32rem 0.65rem' }}>
                            {item.estadoFactura}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {sinQr ? (
              <div
                style={{
                  marginTop: '0.85rem',
                  paddingTop: '0.65rem',
                  borderTop: '1px dashed #cbd5e1',
                  fontSize: '0.78rem',
                  color: '#475569',
                  textAlign: 'center',
                }}
              >
                Soporte oficial de recaudo · Junta Administradora Comunitaria Acueducto Vereda El Tablazo
              </div>
            ) : (
              <div className="recibo-sheet__qr-section">
                <div className="recibo-sheet__qr-box">
                  <QRCodeSVG
                    value={urlVerificacion}
                    size={104}
                    fgColor="#0033A0"
                    bgColor="#FFFFFF"
                    level="M"
                  />
                </div>
                <div className="recibo-sheet__security-info">
                  <strong style={{ color: '#0033A0', display: 'block', marginBottom: '0.2rem' }}>
                    Recibo protegido contra falsificación
                  </strong>
                  Escanea el código QR con la cámara de tu celular para validar este pago en tiempo real contra los registros oficiales del acueducto.
                  <div>
                    <span className="recibo-sheet__hash">HMAC: {firma}</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        <footer className="recibo-actions">
          <button
            type="button"
            className="recibo-btn recibo-btn--close"
            onClick={onClose}
          >
            Cerrar
          </button>
          <button
            type="button"
            className="recibo-btn"
            style={{
              background: sinQr ? '#e2e8f0' : '#fef3c7',
              color: '#0f172a',
            }}
            onClick={() => setSinQr((prev) => !prev)}
            title="Alternar entre recibo sin QR (previo al despliegue) y comprobante oficial con verificación QR"
          >
            {sinQr ? 'Versión con QR' : 'Versión sin QR'}
          </button>
          {!sinQr && (
            <Link
              to={
                esConsolidado
                  ? `/verificar-recibo?id=${pagoPrincipal.id}&firma=${encodeURIComponent(firma)}&consolidado=1&total=${totalRecibido}&cuotas=${listaOrdenada.length}&desde=${encodeURIComponent(periodoDesde)}&hasta=${encodeURIComponent(periodoHasta)}`
                  : `/verificar-recibo?id=${pagoPrincipal.id}&firma=${encodeURIComponent(firma)}`
              }
              target="_blank"
              className="recibo-btn"
              style={{ background: '#00AEC7', color: '#00226B' }}
            >
              Probar verificación
            </Link>
          )}
          <a
            href={urlWhatsApp}
            target="_blank"
            rel="noreferrer"
            className="recibo-btn recibo-btn--whatsapp"
          >
            Enviar por WhatsApp
          </a>
          <button
            type="button"
            className="recibo-btn recibo-btn--print"
            onClick={() => window.print()}
          >
            Imprimir / PDF
          </button>
        </footer>
      </div>
    </div>
  )
}

export default ReciboModal