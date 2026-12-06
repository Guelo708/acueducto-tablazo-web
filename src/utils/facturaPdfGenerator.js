import { jsPDF } from 'jspdf'
import QRCode from 'qrcode'
import logoAcueducto from '../assets/logo-acueducto.png'
import qrPagoEstadoCuenta from '../assets/qr-pago-estado-cuenta.png'
import barlow600Url from '../assets/fonts/Barlow-600.ttf'
import barlow700Url from '../assets/fonts/Barlow-700.ttf'
import barlow800Url from '../assets/fonts/Barlow-800.ttf'
import roboto400Url from '../assets/fonts/Roboto-400.ttf'
import roboto500Url from '../assets/fonts/Roboto-500.ttf'
import roboto700Url from '../assets/fonts/Roboto-700.ttf'

const NIT_ACUEDUCTO = 'NIT 811.022.038-6'
const NEQUI_OFICIAL = '310 530 1220'
const CUENTA_BANCOLOMBIA = '10172699002'

// Paleta institucional sobria y ejecutiva
const COLORS = {
  primary: [0, 51, 160],         // #0033A0
  primaryDark: [0, 34, 107],     // #00226B
  secondary: [0, 174, 199],      // #00AEC7
  surfaceSoft: [238, 244, 252],  // #EEF4FC
  surfaceTint: [248, 250, 252],  // #F8FAFC
  text: [15, 23, 42],            // #0F172A
  textSecondary: [51, 65, 85],   // #334155
  textMuted: [100, 116, 139],    // #64748B
  border: [203, 213, 225],       // #CBD5E1
  borderLight: [226, 232, 240],  // #E2E8F0
  white: [255, 255, 255],
  success: [21, 128, 61],        // #15803D
  successBg: [240, 253, 244],
  successBorder: [187, 247, 208],
  warning: [180, 83, 9],         // #B45309
  warningBg: [255, 251, 235],
  warningBorder: [253, 230, 138],
  danger: [180, 35, 24],         // #B42318
  dangerBg: [253, 232, 232],     // #FDE8E8
  dangerBorder: [254, 202, 202],
}

const formatMoney = (value) =>
  new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(Number(value || 0))

const formatPeriodo = (mes, anio) =>
  `${String(mes || '').padStart(2, '0')}/${anio || ''}`

function formatFechaEstadoCuenta(value) {
  if (!value) return 'Sin fecha'
  const isoDate = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (isoDate) return `${isoDate[3]}/${isoDate[2]}/${isoDate[1]}`

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return new Intl.DateTimeFormat('es-CO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date)
}

function uniqueText(values) {
  return [...new Set(values.map((value) => String(value || '').trim()).filter(Boolean))]
}

async function cargarLogoDataUrl() {
  try {
    const response = await fetch(logoAcueducto)
    const blob = await response.blob()
    return await new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onloadend = () => resolve(reader.result)
      reader.onerror = reject
      reader.readAsDataURL(blob)
    })
  } catch {
    return null
  }
}

async function cargarImagenDataUrl(imageUrl) {
  const response = await fetch(imageUrl)
  if (!response.ok) {
    throw new Error('No se pudo cargar el código QR de pago para el PDF.')
  }
  const blob = await response.blob()

  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('No se pudo procesar el código QR de pago para el PDF.'))
        return
      }
      resolve(reader.result)
    }
    reader.onerror = () =>
      reject(reader.error || new Error('No se pudo leer el código QR de pago para el PDF.'))
    reader.readAsDataURL(blob)
  })
}

async function fetchFontBase64(url) {
  const res = await fetch(url)
  const buf = await res.arrayBuffer()
  let binary = ''
  const bytes = new Uint8Array(buf)
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize))
  }
  return btoa(binary)
}

async function registrarTipografiaInstitucional(doc) {
  try {
    const [b600, b700, b800, r400, r500, r700] = await Promise.all([
      fetchFontBase64(barlow600Url),
      fetchFontBase64(barlow700Url),
      fetchFontBase64(barlow800Url),
      fetchFontBase64(roboto400Url),
      fetchFontBase64(roboto500Url),
      fetchFontBase64(roboto700Url),
    ])

    doc.addFileToVFS('Barlow-SemiBold.ttf', b600)
    doc.addFont('Barlow-SemiBold.ttf', 'Barlow', 'normal')

    doc.addFileToVFS('Barlow-Bold.ttf', b700)
    doc.addFont('Barlow-Bold.ttf', 'Barlow', 'bold')

    doc.addFileToVFS('Barlow-ExtraBold.ttf', b800)
    doc.addFont('Barlow-ExtraBold.ttf', 'BarlowHeavy', 'bold')

    doc.addFileToVFS('Roboto-Regular.ttf', r400)
    doc.addFont('Roboto-Regular.ttf', 'Roboto', 'normal')

    doc.addFileToVFS('Roboto-Medium.ttf', r500)
    doc.addFont('Roboto-Medium.ttf', 'RobotoMedium', 'normal')

    doc.addFileToVFS('Roboto-Bold.ttf', r700)
    doc.addFont('Roboto-Bold.ttf', 'Roboto', 'bold')

    return {
      heading: 'Barlow',
      headingHeavy: 'BarlowHeavy',
      body: 'Roboto',
      bodyMedium: 'RobotoMedium',
    }
  } catch {
    return {
      heading: 'helvetica',
      headingHeavy: 'helvetica',
      body: 'helvetica',
      bodyMedium: 'helvetica',
    }
  }
}

export async function descargarFacturaPdf(factura, contexto = {}) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' })
  const fonts = await registrarTipografiaInstitucional(doc)
  const pageWidth = doc.internal.pageSize.getWidth()
  const margin = 16
  const contentWidth = pageWidth - margin * 2
  const logoDataUrl = await cargarLogoDataUrl()

  const titular = factura.nombrePropietario || contexto.titular || 'Suscriptor Titular'
  const cedula = factura.cedulaPropietario || contexto.cedula || 'No registrada'
  const predioLabel = factura.codigoPredio
    ? `${factura.codigoPredio}${factura.nombrePredio ? ` - ${factura.nombrePredio}` : ''}`
    : factura.nombrePredio || 'Predio registrado'
  const sectorLabel = factura.sector || factura.tipoPredio || 'Vereda El Tablazo'
  const periodo = formatPeriodo(factura.mes, factura.anio)
  const valorFactura = Number(factura.valorFactura ?? 0)
  const totalAbonado = Number(factura.totalAbonado ?? 0)
  const saldoPendiente =
    factura.saldoPendiente !== undefined && factura.saldoPendiente !== null
      ? Number(factura.saldoPendiente)
      : factura.estado === 'PAGADA'
        ? 0
        : valorFactura
  const estado = factura.estado || 'PENDIENTE'
  const estadoLabel = {
    VENCIDA: 'Vencida',
    PENDIENTE: 'Pendiente',
  }[estado.toUpperCase()] || estado
  const portalUrl = `${window.location.origin}/consulta`

  // 1. ENCABEZADO INSTITUCIONAL SOBRIO
  doc.setFillColor(...COLORS.primary)
  doc.rect(0, 0, pageWidth, 36, 'F')

  doc.setFillColor(...COLORS.secondary)
  doc.rect(0, 36, pageWidth, 1.4, 'F')

  let textStartX = margin
  if (logoDataUrl) {
    doc.setFillColor(...COLORS.white)
    doc.roundedRect(margin, 5.5, 25, 25, 2.5, 2.5, 'F')
    doc.addImage(logoDataUrl, 'PNG', margin + 1.5, 7, 22, 22)
    textStartX = margin + 30
  }

  doc.setTextColor(186, 230, 253)
  doc.setFont(fonts.heading, 'bold')
  doc.setFontSize(7.6)
  doc.text('JUNTA ADMINISTRADORA COMUNITARIA', textStartX, 11)

  doc.setTextColor(...COLORS.white)
  doc.setFont(fonts.headingHeavy, 'bold')
  doc.setFontSize(16.5)
  doc.text('Acueducto Vereda El Tablazo', textStartX, 18.5)

  doc.setTextColor(224, 242, 254)
  doc.setFont(fonts.heading, 'bold')
  doc.setFontSize(9.2)
  doc.text(NIT_ACUEDUCTO, textStartX, 24.5)

  doc.setTextColor(203, 213, 225)
  doc.setFont(fonts.body, 'normal')
  doc.setFontSize(8.2)
  doc.text('Documento de Cobro y Estado Individual de Facturaci\u00f3n', textStartX, 30.5)

  // Cuadro número de factura sobrio
  doc.setFillColor(...COLORS.primaryDark)
  doc.setDrawColor(96, 165, 250)
  doc.setLineWidth(0.3)
  doc.roundedRect(pageWidth - margin - 40, 8, 40, 20, 2, 2, 'FD')

  doc.setTextColor(186, 230, 253)
  doc.setFont(fonts.heading, 'bold')
  doc.setFontSize(7.4)
  doc.text('FACTURA N.\u00b0', pageWidth - margin - 20, 14, { align: 'center' })

  doc.setTextColor(...COLORS.white)
  doc.setFont(fonts.headingHeavy, 'bold')
  doc.setFontSize(12)
  doc.text(`#${String(factura.id || 0).padStart(5, '0')}`, pageWidth - margin - 20, 23, {
    align: 'center',
  })

  // 2. FICHA EJECUTIVA DEL SUSCRIPTOR Y PREDIO
  let y = 44
  doc.setFillColor(...COLORS.white)
  doc.setDrawColor(...COLORS.border)
  doc.setLineWidth(0.35)
  doc.roundedRect(margin, y, contentWidth, 40, 2, 2, 'FD')

  // Franja de título interna sutil
  doc.setFillColor(...COLORS.surfaceTint)
  doc.roundedRect(margin + 0.3, y + 0.3, contentWidth - 0.6, 9, 1.8, 1.8, 'F')
  doc.rect(margin + 0.3, y + 5, contentWidth - 0.6, 4.3, 'F')

  doc.setTextColor(...COLORS.primaryDark)
  doc.setFont(fonts.heading, 'bold')
  doc.setFontSize(8.8)
  doc.text('DATOS DEL SUSCRIPTOR Y DEL PREDIO', margin + 5, y + 6.3)

  doc.setDrawColor(...COLORS.borderLight)
  doc.setLineWidth(0.3)
  doc.line(margin, y + 9.5, pageWidth - margin, y + 9.5)

  // Divisor vertical sutil entre columnas de datos
  const colSplitX = margin + 104
  doc.line(colSplitX, y + 12.5, colSplitX, y + 36.5)

  // Fila 1
  doc.setFont(fonts.heading, 'bold')
  doc.setFontSize(7.4)
  doc.setTextColor(...COLORS.textMuted)
  doc.text('SUSCRIPTOR TITULAR', margin + 5, y + 15.5)
  doc.text('DOCUMENTO / C\u00c9DULA', colSplitX + 5, y + 15.5)

  doc.setTextColor(...COLORS.text)
  doc.setFont(fonts.body, 'bold')
  doc.setFontSize(10)
  doc.text(String(titular).slice(0, 42), margin + 5, y + 21)
  doc.text(String(cedula), colSplitX + 5, y + 21)

  // Fila 2
  doc.setFont(fonts.heading, 'bold')
  doc.setFontSize(7.4)
  doc.setTextColor(...COLORS.textMuted)
  doc.text('PREDIO / FINCA', margin + 5, y + 28.5)
  doc.text('SECTOR / CATEGOR\u00cdA', colSplitX + 5, y + 28.5)

  doc.setTextColor(...COLORS.text)
  doc.setFont(fonts.body, 'bold')
  doc.setFontSize(10)
  doc.text(String(predioLabel).slice(0, 42), margin + 5, y + 34)
  doc.text(String(sectorLabel).slice(0, 32), colSplitX + 5, y + 34)

  // 3. TRES TARJETAS DE RESUMEN SOBRIAS Y EQUILIBRADAS
  y += 46
  const colW = (contentWidth - 8) / 3

  // Tarjeta 1: Periodo Facturado
  doc.setFillColor(...COLORS.white)
  doc.setDrawColor(...COLORS.border)
  doc.setLineWidth(0.35)
  doc.roundedRect(margin, y, colW, 21, 2, 2, 'FD')

  doc.setTextColor(...COLORS.textMuted)
  doc.setFont(fonts.heading, 'bold')
  doc.setFontSize(7.4)
  doc.text('PERIODO FACTURADO', margin + colW / 2, y + 6.8, { align: 'center' })

  doc.setTextColor(...COLORS.primaryDark)
  doc.setFont(fonts.headingHeavy, 'bold')
  doc.setFontSize(13)
  doc.text(periodo, margin + colW / 2, y + 15.6, { align: 'center' })

  // Tarjeta 2: Fecha Límite de Pago
  const box2X = margin + colW + 4
  doc.setFillColor(...COLORS.white)
  doc.setDrawColor(...COLORS.border)
  doc.roundedRect(box2X, y, colW, 21, 2, 2, 'FD')

  doc.setTextColor(...COLORS.textMuted)
  doc.setFont(fonts.heading, 'bold')
  doc.setFontSize(7.4)
  doc.text('FECHA L\u00cdMITE DE PAGO', box2X + colW / 2, y + 6.8, { align: 'center' })

  doc.setTextColor(...COLORS.text)
  doc.setFont(fonts.headingHeavy, 'bold')
  doc.setFontSize(12.2)
  doc.text(String(factura.fechaVencimiento || 'No definida'), box2X + colW / 2, y + 15.6, {
    align: 'center',
  })

  // Tarjeta 3: Estado Actual con píldora refinada
  const box3X = margin + (colW + 4) * 2
  const isPaid = estado === 'PAGADA'
  const isOverdue = estado === 'VENCIDA'
  const stAccent = isPaid ? COLORS.success : isOverdue ? COLORS.danger : COLORS.warning
  const stBg = isPaid ? COLORS.successBg : isOverdue ? COLORS.dangerBg : COLORS.warningBg
  const stBorder = isPaid
    ? COLORS.successBorder
    : isOverdue
      ? COLORS.dangerBorder
      : COLORS.warningBorder

  doc.setFillColor(...COLORS.white)
  doc.setDrawColor(...COLORS.border)
  doc.roundedRect(box3X, y, colW, 21, 2, 2, 'FD')

  doc.setTextColor(...COLORS.textMuted)
  doc.setFont(fonts.heading, 'bold')
  doc.setFontSize(7.4)
  doc.text('ESTADO ACTUAL', box3X + colW / 2, y + 6.8, { align: 'center' })

  const pillW = colW - 16
  doc.setFillColor(...stBg)
  doc.setDrawColor(...stBorder)
  doc.setLineWidth(0.3)
  doc.roundedRect(box3X + 8, y + 9.6, pillW, 7.8, 1.8, 1.8, 'FD')

  doc.setTextColor(...stAccent)
  doc.setFont(fonts.headingHeavy, 'bold')
  doc.setFontSize(10.8)
  doc.text(estadoLabel, box3X + colW / 2, y + 15.1, { align: 'center' })

  // 4. DETALLE DE LIQUIDACIÓN CON ESTRUCTURA FINANCIERA LIMPIA
  y += 27
  doc.setFillColor(...COLORS.white)
  doc.setDrawColor(...COLORS.border)
  doc.setLineWidth(0.35)
  doc.roundedRect(margin, y, contentWidth, 42, 2, 2, 'FD')

  // Encabezado de tabla redondeado arriba
  doc.setFillColor(...COLORS.primary)
  doc.roundedRect(margin, y, contentWidth, 8.8, 2, 2, 'F')
  doc.rect(margin, y + 4.5, contentWidth, 4.3, 'F')

  doc.setTextColor(...COLORS.white)
  doc.setFont(fonts.heading, 'bold')
  doc.setFontSize(8.8)
  doc.text('CONCEPTO DEL SERVICIO', margin + 5, y + 5.9)
  doc.text('VALOR', pageWidth - margin - 5, y + 5.9, { align: 'right' })

  // Fila 1
  const bodyY = y + 8.8
  doc.setTextColor(...COLORS.text)
  doc.setFont(fonts.body, 'normal')
  doc.setFontSize(9.5)
  doc.text(`Cargo fijo servicio de acueducto comunitario \u00b7 Periodo ${periodo}`, margin + 5, bodyY + 7.2)
  doc.setFont(fonts.bodyMedium, 'normal')
  doc.text(formatMoney(valorFactura), pageWidth - margin - 5, bodyY + 7.2, { align: 'right' })

  doc.setDrawColor(...COLORS.borderLight)
  doc.setLineWidth(0.25)
  doc.line(margin + 5, bodyY + 10.6, pageWidth - margin - 5, bodyY + 10.6)

  // Fila 2
  doc.setTextColor(...COLORS.textSecondary)
  doc.setFont(fonts.body, 'normal')
  doc.text('Abonos registrados a la fecha', margin + 5, bodyY + 16.2)
  doc.text(`- ${formatMoney(totalAbonado)}`, pageWidth - margin - 5, bodyY + 16.2, { align: 'right' })

  // Fila Total: cierre limpio con línea superior institucional
  const totalY = bodyY + 20.2
  doc.setFillColor(...COLORS.surfaceSoft)
  doc.roundedRect(margin + 0.3, totalY, contentWidth - 0.6, 12.7, 1.8, 1.8, 'F')
  doc.rect(margin + 0.3, totalY, contentWidth - 0.6, 4, 'F')

  doc.setDrawColor(...COLORS.primary)
  doc.setLineWidth(0.45)
  doc.line(margin, totalY, pageWidth - margin, totalY)

  doc.setTextColor(...COLORS.primaryDark)
  doc.setFont(fonts.heading, 'bold')
  doc.setFontSize(10.2)
  doc.text('TOTAL SALDO A PAGAR', margin + 5, totalY + 8.2)

  doc.setTextColor(...COLORS.primary)
  doc.setFont(fonts.headingHeavy, 'bold')
  doc.setFontSize(13.8)
  doc.text(formatMoney(saldoPendiente), pageWidth - margin - 5, totalY + 8.5, { align: 'right' })

  // 5. BLOQUE CANALES OFICIALES DE PAGO + QR (Alineación en 2 columnas)
  y += 48
  doc.setFillColor(...COLORS.surfaceTint)
  doc.setDrawColor(...COLORS.border)
  doc.setLineWidth(0.35)
  doc.roundedRect(margin, y, contentWidth, 49, 2, 2, 'FD')

  // Marco blanco limpio para el QR
  doc.setFillColor(...COLORS.white)
  doc.setDrawColor(...COLORS.borderLight)
  doc.setLineWidth(0.3)
  doc.roundedRect(margin + 5.5, y + 7.5, 34, 34, 2, 2, 'FD')

  const qrDataUrl = await QRCode.toDataURL(portalUrl, {
    width: 240,
    margin: 1,
    color: { dark: '#00226B', light: '#FFFFFF' },
  })
  doc.addImage(qrDataUrl, 'PNG', margin + 7, y + 9, 31, 31)

  const infoX = margin + 45
  doc.setTextColor(...COLORS.primaryDark)
  doc.setFont(fonts.heading, 'bold')
  doc.setFontSize(9.2)
  doc.text('TE INVITAMOS A REALIZAR TU PAGO OPORTUNO EN ESTOS CANALES', infoX, y + 8.5)

  doc.setDrawColor(...COLORS.borderLight)
  doc.setLineWidth(0.3)
  doc.line(infoX, y + 10.8, pageWidth - margin - 5, y + 10.8)

  // Dos columnas limpias para Nequi y Bancolombia (sin espacios muertos)
  const ch2X = infoX + 64
  doc.setTextColor(...COLORS.textMuted)
  doc.setFont(fonts.heading, 'bold')
  doc.setFontSize(7.4)
  doc.text('NEQUI OFICIAL TESORER\u00cdA', infoX, y + 16.2)
  doc.text('CUENTA DE AHORROS BANCOLOMBIA', ch2X, y + 16.2)

  doc.setTextColor(...COLORS.primaryDark)
  doc.setFont(fonts.headingHeavy, 'bold')
  doc.setFontSize(11)
  doc.text(NEQUI_OFICIAL, infoX, y + 21.5)
  doc.text(CUENTA_BANCOLOMBIA, ch2X, y + 21.5)

  doc.setTextColor(...COLORS.textMuted)
  doc.setFont(fonts.body, 'normal')
  doc.setFontSize(7.8)
  doc.text('Cuenta habilitada por la Junta para el recaudo del servicio de agua.', infoX, y + 27.2)

  doc.setDrawColor(...COLORS.borderLight)
  doc.line(infoX, y + 29.8, pageWidth - margin - 5, y + 29.8)

  doc.setTextColor(...COLORS.textSecondary)
  doc.setFont(fonts.bodyMedium, 'normal')
  doc.setFontSize(8.2)
  doc.text(`Env\u00eda tu comprobante al WhatsApp ${NEQUI_OFICIAL} o consulta en:`, infoX, y + 35)

  doc.setTextColor(...COLORS.primary)
  doc.setFont(fonts.heading, 'bold')
  doc.setFontSize(8.5)
  doc.text(portalUrl, infoX, y + 39.8)

  doc.setTextColor(...COLORS.textMuted)
  doc.setFont(fonts.body, 'normal')
  doc.setFontSize(7.6)
  doc.text(`Documento de consulta: ${cedula} (ingresa los \u00faltimos 4 d\u00edgitos de tu celular)`, infoX, y + 44.6)

  // 6. PIE DE PÁGINA SOBRIO
  const footerY = doc.internal.pageSize.getHeight() - 12
  doc.setDrawColor(...COLORS.borderLight)
  doc.setLineWidth(0.35)
  doc.line(margin, footerY - 5, pageWidth - margin, footerY - 5)

  doc.setTextColor(...COLORS.textMuted)
  doc.setFont(fonts.heading, 'bold')
  doc.setFontSize(8.2)
  doc.text(
    `Acueducto Vereda El Tablazo \u00b7 ${NIT_ACUEDUCTO} \u00b7 Junta Administradora Comunitaria`,
    pageWidth / 2,
    footerY,
    { align: 'center' },
  )

  const safePeriodo = periodo.replace('/', '-')
  const safeId = String(factura.id || '0').padStart(4, '0')
  doc.save(`Factura_Acueducto_El_Tablazo_${safePeriodo}_N${safeId}.pdf`)
}

export async function descargarEstadoCuentaPdf(resultado) {
  if (!resultado) return
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'letter' })
  const fonts = await registrarTipografiaInstitucional(doc)
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const margin = 13
  const contentWidth = pageWidth - margin * 2
  const logoDataUrl = await cargarLogoDataUrl()
  const qrDataUrl = await cargarImagenDataUrl(qrPagoEstadoCuenta)
  const facturas = Array.isArray(resultado.facturasPendientes)
    ? resultado.facturasPendientes
    : []
  const totalDetalle = facturas.reduce(
    (total, factura) => total + Number(factura.saldoPendiente || 0),
    0,
  )
  const totalPendiente = Number(resultado.totalAdeudado ?? totalDetalle)

  if (!Number.isFinite(totalPendiente) || Math.round(totalPendiente) !== Math.round(totalDetalle)) {
    throw new Error('El total pendiente no coincide con la suma de los saldos del detalle.')
  }

  const predios = uniqueText(
    facturas.map((factura) => factura.nombrePredio || factura.codigoPredio),
  )
  const sectores = uniqueText(facturas.map((factura) => factura.sector))
  const fechaEmision = formatFechaEstadoCuenta(new Date())
  const tableFontSize = 9
  const tableLineHeight = 4.2
  const minRowHeight = 9
  const tableX = margin
  const tableColumnWidth = contentWidth / 4
  const columns = [
    { title: 'PERIODO', width: tableColumnWidth },
    { title: 'VENCIMIENTO', width: tableColumnWidth },
    { title: 'ESTADO DE FACTURA', width: tableColumnWidth },
    { title: 'SALDO', width: tableColumnWidth },
  ]
  const tableRows = facturas.map((factura) => {
    const cells = [
      formatPeriodo(factura.mes, factura.anio),
      formatFechaEstadoCuenta(factura.fechaVencimiento),
      String(factura.estado || 'PENDIENTE').toUpperCase(),
      formatMoney(factura.saldoPendiente),
    ]
    const lineSets = cells.map((text, index) => {
      doc.setFont(fonts.body, index === 3 ? 'bold' : 'normal')
      doc.setFontSize(tableFontSize)
      const horizontalPadding = index === 3 ? 5 : 6
      return doc.splitTextToSize(text, columns[index].width - horizontalPadding)
    })
    const lineCount = Math.max(...lineSets.map((lines) => lines.length))
    return {
      factura,
      cells,
      lineSets,
      height: Math.max(minRowHeight, lineCount * tableLineHeight + 3),
    }
  })

  function drawCardShadow(x, y, width, height, radius = 2.5) {
    doc.setFillColor(...COLORS.borderLight)
    doc.roundedRect(x + 0.7, y + 0.9, width, height, radius, radius, 'F')
  }

  function drawHorizontalGradientCard(x, y, width, height, radius, startColor, endColor) {
    const scale = 8
    const canvas = document.createElement('canvas')
    canvas.width = Math.ceil(width * scale)
    canvas.height = Math.ceil(height * scale)
    const context = canvas.getContext('2d')
    const pixelRadius = radius * scale
    const gradient = context.createLinearGradient(0, 0, canvas.width, 0)
    gradient.addColorStop(0, `rgb(${startColor.join(',')})`)
    gradient.addColorStop(1, `rgb(${endColor.join(',')})`)

    context.beginPath()
    context.roundRect(0, 0, canvas.width, canvas.height, pixelRadius)
    context.fillStyle = gradient
    context.fill()
    doc.addImage(canvas, 'PNG', x, y, width, height)

    doc.setDrawColor(...COLORS.border)
    doc.setLineWidth(0.35)
    doc.roundedRect(x, y, width, height, radius, radius, 'S')
  }

  function drawHeader() {
    doc.setFillColor(...COLORS.primary)
    doc.rect(0, 0, pageWidth, 37, 'F')
    doc.setFillColor(...COLORS.secondary)
    doc.rect(0, 37, pageWidth, 1.5, 'F')

    let textStartX = margin
    if (logoDataUrl) {
      doc.setFillColor(...COLORS.white)
      doc.roundedRect(margin, 5.5, 25, 25, 2.5, 2.5, 'F')
      doc.addImage(logoDataUrl, 'PNG', margin + 1.5, 7, 22, 22)
      textStartX = margin + 30
    }

    doc.setTextColor(186, 230, 253)
    doc.setFont(fonts.heading, 'bold')
    doc.setFontSize(9)
    doc.text('ESTADO DE CUENTA', textStartX, 10.5)

    doc.setTextColor(...COLORS.white)
    doc.setFont(fonts.headingHeavy, 'bold')
    doc.setFontSize(17)
    doc.text('Acueducto Vereda El Tablazo', textStartX, 19)

    doc.setTextColor(224, 242, 254)
    doc.setFont(fonts.heading, 'bold')
    doc.setFontSize(9.5)
    doc.text(NIT_ACUEDUCTO, textStartX, 25.5)

    doc.setTextColor(224, 242, 254)
    doc.setFont(fonts.body, 'normal')
    doc.setFontSize(9)
    doc.text(`Fecha de emisi\u00f3n: ${fechaEmision}`, textStartX, 32)
  }

  function drawTableHeader(y, continued = false) {
    doc.setFillColor(...COLORS.primary)
    doc.roundedRect(tableX, y, contentWidth, 9.5, 1.5, 1.5, 'F')
    doc.rect(tableX, y + 5, contentWidth, 4.5, 'F')
    doc.setTextColor(...COLORS.white)
    doc.setFont(fonts.heading, 'bold')
    doc.setFontSize(8.7)
    let x = tableX
    columns.forEach((column) => {
      const label = continued && column.title === 'PERIODO' ? 'PERIODO · CONT.' : column.title
      const textX = column.align === 'right' ? x + column.width - 4 : x + 4
      doc.text(label, textX, y + 6.3, { align: column.align || 'left' })
      x += column.width
    })
  }

  function drawTableRow(row, y, index) {
    const rowHeight = row.height
    doc.setFillColor(...(index % 2 ? COLORS.surfaceTint : COLORS.white))
    doc.rect(tableX, y, contentWidth, rowHeight, 'F')
    doc.setDrawColor(...COLORS.borderLight)
    doc.setLineWidth(0.25)
    doc.line(tableX, y + rowHeight, pageWidth - margin, y + rowHeight)

    let x = tableX
    row.cells.forEach((value, cellIndex) => {
      const column = columns[cellIndex]
      if (cellIndex === 2) {
        const statusColors = {
          VENCIDA: { bg: COLORS.dangerBg, fg: COLORS.danger, border: COLORS.dangerBorder },
          PENDIENTE: { bg: [78, 195, 224], fg: COLORS.primary, border: COLORS.secondary },
          PARCIAL: { bg: [78, 195, 224], fg: COLORS.primary, border: COLORS.secondary },
          PAGADA: { bg: COLORS.white, fg: COLORS.primary, border: COLORS.secondary },
        }
        const colors = statusColors[value] || {
          bg: COLORS.white,
          fg: COLORS.primary,
          border: COLORS.secondary,
        }
        doc.setFont(fonts.heading, 'bold')
        doc.setFontSize(8.2)
        const statusLabel = {
          VENCIDA: 'Vencida',
          PENDIENTE: 'Pendiente',
        }[value] || value
        const badgeWidth = Math.min(
          column.width - 8,
          Math.max(19, doc.getTextWidth(statusLabel) + 7),
        )
        const badgeX = x + 4
        const badgeY = y + (rowHeight - 6.5) / 2
        doc.setFillColor(...colors.bg)
        doc.setDrawColor(...colors.border)
        doc.roundedRect(badgeX, badgeY, badgeWidth, 6.5, 2, 2, 'FD')
        doc.setTextColor(...colors.fg)
        doc.text(statusLabel, badgeX + badgeWidth / 2, badgeY + 4.4, { align: 'center' })
      } else {
        doc.setTextColor(...COLORS.text)
        doc.setFont(fonts.body, cellIndex === 3 ? 'bold' : 'normal')
        doc.setFontSize(tableFontSize)
        const lines = row.lineSets[cellIndex]
        const lineBlockHeight = lines.length * tableLineHeight
        const textY = y + (rowHeight - lineBlockHeight) / 2 + tableLineHeight * 0.8
        const textX = column.align === 'right' ? x + column.width - 4 : x + 4
        doc.text(lines, textX, textY, { align: column.align || 'left' })
      }
      x += column.width
    })
  }

  function drawPaymentBlock(y) {
    const blockHeight = 58
    drawCardShadow(margin, y, contentWidth, blockHeight)
    doc.setFillColor(...COLORS.surfaceTint)
    doc.setDrawColor(...COLORS.border)
    doc.setLineWidth(0.4)
    doc.roundedRect(margin, y, contentWidth, blockHeight, 2.5, 2.5, 'FD')

    drawCardShadow(margin + 4, y + 3, 42, 51, 2)
    doc.setFillColor(...COLORS.white)
    doc.setDrawColor(...COLORS.borderLight)
    doc.roundedRect(margin + 4, y + 3, 42, 51, 2, 2, 'FD')
    doc.addImage(qrDataUrl, 'PNG', margin + 5.5, y + 4, 39, 38.2)

    const labelX = margin + 25
    doc.setTextColor(...COLORS.primaryDark)
    doc.setFont(fonts.heading, 'bold')
    doc.setFontSize(8.5)
    doc.text('Escanea para pagar', labelX, y + 49, { align: 'center' })

    const infoX = margin + 51
    const rightEdge = pageWidth - margin - 5
    doc.setTextColor(...COLORS.primaryDark)
    doc.setFont(fonts.headingHeavy, 'bold')
    doc.setFontSize(10.2)
    doc.text('PONTE AL D\u00cdA CON TU SERVICIO', infoX, y + 7.5)

    doc.setFont(fonts.heading, 'bold')
    doc.setFontSize(7.6)
    doc.text(
      'TE INVITAMOS A REALIZAR TU PAGO OPORTUNO EN ESTOS CANALES',
      infoX,
      y + 12,
    )

    doc.setDrawColor(...COLORS.borderLight)
    doc.line(infoX, y + 14.5, rightEdge, y + 14.5)

    const midX = infoX + (rightEdge - infoX) / 2
    doc.setTextColor(...COLORS.textMuted)
    doc.setFont(fonts.heading, 'bold')
    doc.setFontSize(8.2)
    doc.text('NEQUI', infoX, y + 19)
    doc.text('BANCOLOMBIA · CUENTA DE AHORROS', midX, y + 19)

    doc.setTextColor(...COLORS.primary)
    doc.setFont(fonts.headingHeavy, 'bold')
    doc.setFontSize(11)
    doc.text(NEQUI_OFICIAL, infoX, y + 24)
    doc.text(CUENTA_BANCOLOMBIA, midX, y + 24)

    doc.setTextColor(...COLORS.textSecondary)
    doc.setFont(fonts.body, 'normal')
    doc.setFontSize(8.5)
    const accountNote = doc.splitTextToSize(
      'Cuenta de ahorros habilitada para el recaudo del acueducto.',
      rightEdge - midX,
    )
    doc.text(accountNote, midX, y + 29)

    doc.setTextColor(...COLORS.primaryDark)
    doc.setFont(fonts.heading, 'bold')
    doc.setFontSize(8.8)
    doc.text(`WhatsApp para comprobantes: ${NEQUI_OFICIAL}`, infoX, y + 38)

    doc.setTextColor(...COLORS.textSecondary)
    doc.setFont(fonts.body, 'normal')
    doc.setFontSize(8.4)
    const noteLines = doc.splitTextToSize(
      'Si ya realizaste algún pago, envía el comprobante para verificar y actualizar tu estado de cuenta.',
      rightEdge - infoX,
    )
    doc.text(noteLines, infoX, y + 44)
  }

  drawHeader()

  const infoX = margin + 5
  const infoGap = 9
  const infoColumnWidth = (contentWidth - 10 - infoGap) / 2
  const infoValues = [
    String(resultado.titular || 'No registrado'),
    String(resultado.cedula || 'No registrado'),
    predios.length ? predios.join(' · ') : 'No registrado',
    sectores.length ? sectores.join(' · ') : 'No registrado',
  ]
  const infoLabels = ['USUARIO TITULAR', 'DOCUMENTO', 'PREDIO', 'SECTOR']
  const infoLines = infoValues.map((value, index) => {
    doc.setFont(fonts.body, index === 0 ? 'bold' : 'normal')
    doc.setFontSize(9.6)
    return doc.splitTextToSize(value, infoColumnWidth)
  })
  const infoRowHeights = [
    Math.max(12, Math.max(infoLines[0].length, infoLines[1].length) * 4.3 + 5),
    Math.max(12, Math.max(infoLines[2].length, infoLines[3].length) * 4.3 + 5),
  ]
  const infoCardY = 44
  const infoCardHeight = 8 + infoRowHeights[0] + infoRowHeights[1]

  drawCardShadow(margin, infoCardY, contentWidth, infoCardHeight)
  doc.setFillColor(...COLORS.white)
  doc.setDrawColor(...COLORS.border)
  doc.setLineWidth(0.4)
  doc.roundedRect(margin, infoCardY, contentWidth, infoCardHeight, 2.5, 2.5, 'FD')
  const verticalGap = 5
  const fieldXPositions = [infoX, infoX + infoColumnWidth + infoGap]
  infoValues.forEach((_, index) => {
    const rowIndex = Math.floor(index / 2)
    const fieldY =
      infoCardY + 7 + (rowIndex === 1 ? infoRowHeights[0] + verticalGap : 0)
    const x = fieldXPositions[index % 2]
    doc.setTextColor(...COLORS.textMuted)
    doc.setFont(fonts.heading, 'bold')
    doc.setFontSize(8.2)
    doc.text(infoLabels[index], x, fieldY)

    doc.setTextColor(...COLORS.text)
    doc.setFont(fonts.body, index === 0 ? 'bold' : 'normal')
    doc.setFontSize(9.6)
    doc.text(infoLines[index], x, fieldY + 4.5)
    if (index === 1) {
      doc.setDrawColor(...COLORS.borderLight)
      const separatorY =
        infoCardY + 7 + infoRowHeights[0] + verticalGap / 2
      doc.line(margin + 4, separatorY, pageWidth - margin - 4, separatorY)
    }
  })

  const totalCardY = infoCardY + infoCardHeight + 5
  const totalCardHeight = 25
  const totalCardSplit = margin + contentWidth * 0.66
  drawCardShadow(margin, totalCardY, contentWidth, totalCardHeight)
  drawHorizontalGradientCard(
    margin,
    totalCardY,
    contentWidth,
    totalCardHeight,
    2.5,
    COLORS.surfaceSoft,
    [78, 195, 224],
  )
  doc.setTextColor(...COLORS.primary)
  doc.setFont(fonts.heading, 'bold')
  doc.setFontSize(9)
  doc.text('TOTAL ADEUDADO', margin + 5, totalCardY + 8)

  doc.setTextColor(...COLORS.primary)
  doc.setFont(fonts.headingHeavy, 'bold')
  doc.setFontSize(16)
  doc.text(formatMoney(totalPendiente), margin + 5, totalCardY + 19)

  doc.setTextColor(...COLORS.primaryDark)
  doc.setFont(fonts.heading, 'bold')
  doc.setFontSize(8.5)
  doc.text('PERIODOS PENDIENTES', totalCardSplit + 5, totalCardY + 8)
  doc.setFont(fonts.headingHeavy, 'bold')
  doc.setFontSize(14)
  const count = facturas.length
  doc.text(`${count} ${count === 1 ? 'periodo' : 'periodos'}`, totalCardSplit + 5, totalCardY + 18.5)

  const tableHeaderY = totalCardY + totalCardHeight + 6
  const tableBodyStartY = tableHeaderY + 9.5
  const footerHeight = 58
  const footerGap = 6
  const footerY = pageHeight - margin - footerHeight
  const contentBottom = pageHeight - margin
  const onePageRowsHeight = tableRows.reduce((height, row) => height + row.height, 0)
  let rowIndex = 0

  drawTableHeader(tableHeaderY)

  if (tableBodyStartY + onePageRowsHeight + footerGap <= footerY) {
    let y = tableBodyStartY
    tableRows.forEach((row, index) => {
      drawTableRow(row, y, index)
      y += row.height
    })
    drawPaymentBlock(Math.max(y + footerGap, footerY))
  } else {
    let y = tableBodyStartY
    while (
      rowIndex < tableRows.length &&
      y + tableRows[rowIndex].height <= footerY - footerGap
    ) {
      drawTableRow(tableRows[rowIndex], y, rowIndex)
      y += tableRows[rowIndex].height
      rowIndex += 1
    }

    while (rowIndex < tableRows.length) {
      doc.addPage()
      drawHeader()
      const continuedTitleY = 47
      doc.setTextColor(...COLORS.primaryDark)
      doc.setFont(fonts.headingHeavy, 'bold')
      doc.setFontSize(12)
      doc.text('ESTADO DE CUENTA · CONTINUACIÓN', margin, continuedTitleY)
      const nextTableHeaderY = continuedTitleY + 5
      drawTableHeader(nextTableHeaderY, true)
      y = nextTableHeaderY + 9.5

      const rowsRemainingHeight = tableRows
        .slice(rowIndex)
        .reduce((height, row) => height + row.height, 0)
      const reserveFooter = y + rowsRemainingHeight + footerGap <= footerY
      const bottomLimit = reserveFooter ? footerY - footerGap : contentBottom

      while (
        rowIndex < tableRows.length &&
        y + tableRows[rowIndex].height <= bottomLimit
      ) {
        drawTableRow(tableRows[rowIndex], y, rowIndex)
        y += tableRows[rowIndex].height
        rowIndex += 1
      }

      if (reserveFooter && rowIndex === tableRows.length) {
        drawPaymentBlock(Math.max(y + footerGap, footerY))
      }
    }
  }

  doc.save(`Estado_Cuenta_Acueducto_El_Tablazo_${resultado.cedula}.pdf`)
}