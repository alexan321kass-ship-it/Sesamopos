import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { parseDateOrTimestamp } from './timeUtils';
import { SESAMO_LOGO_DATA_URL } from '../assets/logoBase64';

export interface ReportZOrderRow {
  orderNumber: string;
  createdAt?: number | string | Date;
  tableName?: string;
  type?: string;
  customerName?: string;
  waiterName?: string;
  paymentMethod?: string;
  itemsCount?: number;
  subtotal?: number;
  tip?: number;
  total: number;
  status?: string;
}

export interface ReportZPdfPayload {
  businessName?: string;
  nit?: string;
  address?: string;
  phone?: string;
  reportNumber: string;
  cajero: string;
  openedAt: number | string | Date;
  closedAt: number | string | Date;

  // Flujo de Efectivo
  initialAmount: number;
  salonCashSales: number;
  deliveryCashSales: number;
  manualIngresos: number;
  manualGastos: number;
  expectedCashInBox: number;
  countedCash: number;
  difference: number;

  // Ventas Consolidadas
  cashSales: number;
  cardDigitalSales: number;
  totalTurnoSales: number;
  totalTips: number;
  restaurantSalesTotal?: number;
  storeSalesTotal?: number;

  // Auditoría
  paidOrdersCount: number;
  completedDeliveriesCount?: number;
  notes?: string;

  // Listado de Pedidos del Día / Turno
  orders: ReportZOrderRow[];
}

export function generateReportZPdf(data: ReportZPdfPayload): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;

  const primaryDark = [30, 41, 11] as [number, number, number]; // #1e290b
  const brandGreen = [101, 163, 13] as [number, number, number]; // #65a30d
  const grayText = [100, 116, 139] as [number, number, number]; // #64748b
  const lightBg = [248, 250, 252] as [number, number, number]; // #f8fafc

  let y = 14;

  // 1. HEADER BANNER
  doc.setFillColor(...primaryDark);
  doc.roundedRect(margin, y, pageWidth - margin * 2, 28, 3, 3, 'F');

  // Business Name
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text((data.businessName || 'SÉSAMO').toUpperCase(), margin + 6, y + 9);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(217, 249, 157); // lime-200

  let headerLineY = y + 15;
  if (data.nit) {
    doc.text(`NIT: ${data.nit} • Régimen Común`, margin + 6, headerLineY);
    headerLineY += 5;
  }

  const contactParts: string[] = [];
  if (data.address) contactParts.push(data.address);
  if (data.phone) contactParts.push(`Tel: ${data.phone}`);

  if (contactParts.length > 0) {
    doc.text(contactParts.join(' • '), margin + 6, headerLineY);
    headerLineY += 5;
  }

  doc.text('Sistema de Gestión POS • Sesamo Cloud', margin + 6, headerLineY);

  // Right Title Box inside banner
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(255, 255, 255);
  doc.text('REPORTE Z FISCAL', pageWidth - margin - 6, y + 8, { align: 'right' });
  doc.setFontSize(9);
  doc.setTextColor(190, 242, 100);
  try {
    doc.addImage(SESAMO_LOGO_DATA_URL, 'PNG', pageWidth - margin - 35, y + 12, 30, 12);
  } catch (e) {}
  doc.text(`N° ${data.reportNumber || 'Z-001'}`, pageWidth - margin - 6, y + 15, { align: 'right' });
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text(`Generado: ${new Date().toLocaleString('es-CO')}`, pageWidth - margin - 6, y + 24, { align: 'right' });

  y += 34;

  // 2. METADATA DE APERTURA Y CIERRE
  doc.setFillColor(...lightBg);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, pageWidth - margin * 2, 18, 2, 2, 'FD');

  doc.setTextColor(...primaryDark);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);

  const col1 = margin + 4;
  const col2 = margin + 50;
  const col3 = margin + 110;

  doc.text('Cajero Responsable:', col1, y + 6);
  doc.setFont('helvetica', 'normal');
  doc.text(String(data.cajero || 'Cajero de Turno'), col1, y + 12);

  doc.setFont('helvetica', 'bold');
  doc.text('Hora Apertura:', col2, y + 6);
  doc.setFont('helvetica', 'normal');
  const openDateStr = data.openedAt ? new Date(parseDateOrTimestamp(data.openedAt)).toLocaleString('es-CO') : 'N/A';
  doc.text(openDateStr, col2, y + 12);

  doc.setFont('helvetica', 'bold');
  doc.text('Hora Cierre:', col3, y + 6);
  doc.setFont('helvetica', 'normal');
  const closeDateStr = data.closedAt ? new Date(parseDateOrTimestamp(data.closedAt)).toLocaleString('es-CO') : new Date().toLocaleString('es-CO');
  doc.text(closeDateStr, col3, y + 12);

  y += 24;

  // 3. TABLA DE BALANCE Y ARQUEO FÍSICO (CUADRE DE CAJA)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...primaryDark);
  doc.text('1. BALANCE DE EFECTIVO Y ARQUEO FÍSICO EN GAVETA', margin, y);
  y += 3;

  const diffColor = data.difference === 0 ? [21, 128, 61] : data.difference > 0 ? [3, 105, 161] : [185, 28, 28];
  const diffLabel = data.difference === 0 ? 'CUADRE EXACTO ($0 COP)' : data.difference > 0 ? `SOBRANTE (+ $${data.difference.toLocaleString('es-CO')} COP)` : `FALTANTE (- $${Math.abs(data.difference).toLocaleString('es-CO')} COP)`;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    head: [['Concepto de Caja', 'Operación', 'Monto ($ COP)']],
    body: [
      ['Base Inicial de Apertura (Sencillo)', '(+) Base', `$${(data.initialAmount || 0).toLocaleString('es-CO')}`],
      ['Ventas de Salón Cobradas en Efectivo', '(+) Ventas Salón', `$${(data.salonCashSales || 0).toLocaleString('es-CO')}`],
      ['Ventas de Domicilios Cobradas en Efectivo', '(+) Ventas Domicilio', `$${(data.deliveryCashSales || 0).toLocaleString('es-CO')}`],
      ['Inyecciones / Ingresos Manuales de Caja', '(+) Entradas', `+$${(data.manualIngresos || 0).toLocaleString('es-CO')}`],
      ['Retiros / Gastos de Caja Menor (Compras urgentes)', '(-) Salidas', `-$${(data.manualGastos || 0).toLocaleString('es-CO')}`],
      ['TOTAL EFECTIVO TEÓRICO EN CAJA (Esperado)', '(=) Sistema', `$${(data.expectedCashInBox || 0).toLocaleString('es-CO')}`],
      ['TOTAL EFECTIVO CONTADO FÍSICAMENTE (Arqueo)', '(=) Físico', `$${(data.countedCash || 0).toLocaleString('es-CO')}`],
      ['DIFERENCIA DE CAJA (DESCUADRE / CUADRE)', '(=) Diferencia', diffLabel],
    ],
    headStyles: {
      fillColor: primaryDark,
      textColor: [255, 255, 255],
      fontSize: 8,
      fontStyle: 'bold',
      halign: 'left',
    },
    columnStyles: {
      0: { cellWidth: 100, fontSize: 8 },
      1: { cellWidth: 40, fontSize: 8, fontStyle: 'italic', halign: 'center' },
      2: { cellWidth: 'auto', fontSize: 8, fontStyle: 'bold', halign: 'right' },
    },
    didParseCell: (dataCell) => {
      if (dataCell.row.index === 5 || dataCell.row.index === 6) {
        dataCell.cell.styles.fillColor = [241, 245, 249];
        dataCell.cell.styles.fontStyle = 'bold';
      }
      if (dataCell.row.index === 7) {
        dataCell.cell.styles.fillColor = data.difference === 0 ? [220, 252, 231] : data.difference > 0 ? [224, 242, 254] : [254, 226, 226];
        dataCell.cell.styles.textColor = diffColor as [number, number, number];
        dataCell.cell.styles.fontStyle = 'bold';
      }
    },
  });

  y = (doc as any).lastAutoTable.finalY + 8;

  // 4. TABLA DE MÉTODOS DE PAGO Y AUDITORÍA
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...primaryDark);
  doc.text('2. CONSOLIDADO DE VENTAS POR MEDIO DE PAGO Y PROPINAS', margin, y);
  y += 3;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    head: [['Medio de Pago / Rubro', 'Participación', 'Total Recaudado ($ COP)']],
    body: [
      ['Efectivo Total (Salón + Domicilios)', 'Físico', `$${(data.cashSales || 0).toLocaleString('es-CO')}`],
      ['Tarjetas Débito / Crédito / Datáfono / Digital', 'Electrónico', `$${(data.cardDigitalSales || 0).toLocaleString('es-CO')}`],
      ['TOTAL VENTAS FACTURADAS DEL TURNO', '100% Ventas', `$${(data.totalTurnoSales || 0).toLocaleString('es-CO')}`],
      ['  • Ventas Restaurante (Comida / Cocina)', 'Restaurante', `$${(data.restaurantSalesTotal ?? (data.totalTurnoSales - (data.storeSalesTotal || 0))).toLocaleString('es-CO')}`],
      ['  • Ventas Tienda / Despensa', 'Tienda', `$${(data.storeSalesTotal || 0).toLocaleString('es-CO')}`],
      ['Propinas Voluntarias Recaudadas (Personal)', 'Servicio', `$${(data.totalTips || 0).toLocaleString('es-CO')}`],
      ['Total de Comandas / Órdenes Atendidas', 'Auditoría', `${data.paidOrdersCount || data.orders.length} órdenes`],
      ['Ticket Promedio por Pedido', 'KPI', data.paidOrdersCount > 0 ? `$${Math.round(data.totalTurnoSales / data.paidOrdersCount).toLocaleString('es-CO')}` : '$0'],
    ],
    headStyles: {
      fillColor: brandGreen,
      textColor: [255, 255, 255],
      fontSize: 8,
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 100, fontSize: 8 },
      1: { cellWidth: 40, fontSize: 8, fontStyle: 'italic', halign: 'center' },
      2: { cellWidth: 'auto', fontSize: 8, fontStyle: 'bold', halign: 'right' },
    },
    didParseCell: (dataCell) => {
      if (dataCell.row.index === 2) {
        dataCell.cell.styles.fillColor = [254, 240, 138]; // yellow-200
        dataCell.cell.styles.fontStyle = 'bold';
      }
    },
  });

  y = (doc as any).lastAutoTable.finalY + 8;

  // 5. LISTADO DETALLADO DE TODOS LOS PEDIDOS DEL DÍA / TURNO
  // Si queda poco espacio para la tabla de pedidos, pasamos a nueva página
  if (y > pageHeight - 60) {
    doc.addPage();
    y = 16;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...primaryDark);
  doc.text(`3. LISTADO DETALLADO DE PEDIDOS DEL TURNO (${data.orders.length} pedidos)`, margin, y);
  y += 3;

  const orderRows = data.orders.map((o, idx) => {
    const timeStr = o.createdAt ? new Date(parseDateOrTimestamp(o.createdAt)).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' }) : '--:--';
    const locStr = o.tableName || (o.type === 'DOMICILIO' ? 'Domicilio' : o.type === 'BARRA' ? 'Barra' : 'Salón');
    const custStr = o.customerName || 'Consumidor Final';
    const payStr = o.paymentMethod || 'EFECTIVO';
    const totalStr = `$${(Number(o.total) || 0).toLocaleString('es-CO')}`;
    const statusStr = o.status || 'PAGADO';

    return [
      String(idx + 1),
      `#${o.orderNumber || o.orderNumber || idx + 1}`,
      timeStr,
      locStr,
      custStr.length > 18 ? custStr.slice(0, 16) + '...' : custStr,
      o.waiterName ? (o.waiterName.length > 14 ? o.waiterName.slice(0, 12) + '...' : o.waiterName) : 'Cajero',
      payStr,
      totalStr,
      statusStr,
    ];
  });

  if (orderRows.length === 0) {
    orderRows.push(['-', 'Sin pedidos', '--:--', '-', '-', '-', '-', '$0', '-']);
  }

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'striped',
    head: [['#', 'Pedido', 'Hora', 'Mesa/Ubic.', 'Cliente', 'Atendido Por', 'Método', 'Total Cobrado', 'Estado']],
    body: orderRows,
    headStyles: {
      fillColor: primaryDark,
      textColor: [255, 255, 255],
      fontSize: 7.5,
      fontStyle: 'bold',
      halign: 'center',
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center', fontSize: 7 },
      1: { cellWidth: 16, halign: 'center', fontSize: 7, fontStyle: 'bold' },
      2: { cellWidth: 14, halign: 'center', fontSize: 7 },
      3: { cellWidth: 20, halign: 'center', fontSize: 7 },
      4: { cellWidth: 32, fontSize: 7 },
      5: { cellWidth: 26, fontSize: 7 },
      6: { cellWidth: 20, halign: 'center', fontSize: 7, fontStyle: 'bold' },
      7: { cellWidth: 26, halign: 'right', fontSize: 7.5, fontStyle: 'bold' },
      8: { cellWidth: 'auto', halign: 'center', fontSize: 7 },
    },
    styles: {
      overflow: 'ellipsize',
      cellPadding: 1.5,
    },
  });

  y = (doc as any).lastAutoTable.finalY + 8;

  // 6. NOTAS Y OBSERVACIONES DEL CAJERO
  if (data.notes && data.notes.trim()) {
    if (y > pageHeight - 35) {
      doc.addPage();
      y = 16;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...primaryDark);
    doc.text('Observaciones del Cajero:', margin, y);
    y += 4;

    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(margin, y, pageWidth - margin * 2, 12, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    doc.text(data.notes.slice(0, 160), margin + 4, y + 7);
    y += 18;
  }

  // 7. FIRMAS DE AUDITORÍA
  if (y > pageHeight - 30) {
    doc.addPage();
    y = pageHeight - 35;
  } else {
    y = Math.max(y + 8, pageHeight - 32);
  }

  const signWidth = 65;
  const signLeft = margin + 15;
  const signRight = pageWidth - margin - signWidth - 15;

  doc.setDrawColor(148, 163, 184);
  doc.line(signLeft, y, signLeft + signWidth, y);
  doc.line(signRight, y, signRight + signWidth, y);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...primaryDark);
  doc.text('FIRMA CAJERO RESPONSABLE', signLeft + signWidth / 2, y + 4, { align: 'center' });
  doc.text('FIRMA ADMINISTRADOR / AUDITORÍA', signRight + signWidth / 2, y + 4, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(...grayText);
  doc.text(String(data.cajero || 'Cajero'), signLeft + signWidth / 2, y + 7.5, { align: 'center' });
  doc.text('Sésamo Alimentos S.A.S.', signRight + signWidth / 2, y + 7.5, { align: 'center' });

  // Page Numbers Footer on all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(148, 163, 184);
    doc.text(`Página ${p} de ${totalPages} • Reporte Z Fiscal Sésamo POS`, pageWidth / 2, pageHeight - 5, { align: 'center' });
  }

  return doc;
}

/**
 * Descarga o comparte el Reporte Z en formato PDF de forma compatible con
 * iOS (iPhone / iPad), macOS Safari, Android y navegadores de escritorio.
 */
export async function downloadReportZPdf(data: ReportZPdfPayload, filename?: string): Promise<void> {
  const doc = generateReportZPdf(data);
  const cleanDate = new Date().toISOString().slice(0, 10);
  const defaultName = filename || `Reporte_Z_${data.reportNumber || 'Cierre'}_${cleanDate}.pdf`;

  // 1. Generar Blob tipado específicamente como PDF
  const rawBlob = doc.output('blob');
  const pdfBlob = new Blob([rawBlob], { type: 'application/pdf' });

  // 2. Detección de entorno Apple / iOS / Safari
  const ua = typeof navigator !== 'undefined' ? (navigator.userAgent || '') : '';
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (typeof navigator !== 'undefined' && navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1);

  // 3. EN IPHONE / IPAD:
  // Safari en iOS bloquea el atributo download en enlaces blob por política de WebKit.
  // La vía nativa y estándar de Apple en iOS es la Web Share API (permite Guardar en Archivos, AirDrop, WhatsApp).
  if (isIOS && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = new File([pdfBlob], defaultName, { type: 'application/pdf' });
      if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: defaultName,
          text: `Reporte Z Fiscal ${data.reportNumber || ''} - Sésamo POS`,
        });
        return;
      }
    } catch (shareErr: any) {
      if (shareErr.name === 'AbortError') {
        // El usuario canceló la hoja de compartir de iOS voluntariamente
        return;
      }
      console.warn('Web Share no completado, abriendo visor nativo de iOS:', shareErr);
    }
  }

  // 4. Si es iOS y no se pudo compartir (o navegador sin Share API):
  // Abrir directamente el Blob URL activa el visor nativo de Safari en iOS con botón de guardar y compartir.
  if (isIOS) {
    const blobUrl = URL.createObjectURL(pdfBlob);
    const opened = window.open(blobUrl, '_blank');
    if (!opened) {
      window.location.href = blobUrl;
    }
    setTimeout(() => URL.revokeObjectURL(blobUrl), 120000);
    return;
  }

  // 5. EN MAC (Safari / Chrome) Y COMPUTADORES DE ESCRITORIO:
  // Crear enlace en el DOM y disparar descarga
  try {
    const blobUrl = URL.createObjectURL(pdfBlob);
    const link = document.createElement('a');
    link.style.display = 'none';
    link.href = blobUrl;
    link.download = defaultName;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();

    setTimeout(() => {
      if (document.body.contains(link)) {
        document.body.removeChild(link);
      }
      URL.revokeObjectURL(blobUrl);
    }, 60000);
    return;
  } catch (err) {
    console.warn('Error en descarga por enlace blob, recurriendo a doc.save():', err);
  }

  // 6. Fallback estándar de jsPDF
  doc.save(defaultName);
}
