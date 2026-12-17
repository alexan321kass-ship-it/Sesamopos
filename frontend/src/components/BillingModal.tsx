import { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  Box,
  Typography,
  Button,
  Grid,
  TextField,
  Chip,
  Divider,
  Paper,
  Stack,
  IconButton,
  Avatar,
  MenuItem,
  Select,
  FormControl,
  InputLabel,
  Switch
} from '@mui/material';
import {
  AttachMoney as CashIcon,
  CreditCard as CardIcon,
  QrCode2 as TransferIcon,
  Payments as MixedIcon,
  Print as PrintIcon,
  CheckCircle as SuccessIcon,
  Person as PersonIcon,
  ReceiptLong as ReceiptIcon,
  Close as CloseIcon,
  CallSplit as SplitIcon
} from '@mui/icons-material';
import { Order, Invoice, Table, StoreSettings } from '../types';
import { mockApi } from '../services/mockApi';
import { useAuthStore } from '../store/authStore';
import { playKitchenBellSound } from '../utils/audioAlerts';
import { notifyRealtimeEvent } from '../services/eventBus';
import { SESAMO_TICKET_LOGO_DATA_URL } from '../assets/logoBase64';

interface BillingModalProps {
  open: boolean;
  onClose: () => void;
  order: Order | null;
  table?: Table | null;
  onPaymentSuccess: (invoice: Invoice) => void;
}

export default function BillingModal({ open, onClose, order, table, onPaymentSuccess }: BillingModalProps) {
  const { user } = useAuthStore();
  const [paymentMethod, setPaymentMethod] = useState<'EFECTIVO' | 'TARJETA' | 'TRANSFERENCIA' | 'MIXTO'>('EFECTIVO');
  const [storeSettings, setStoreSettings] = useState<StoreSettings | null>(null);

  // Customer info
  const [isCustomCustomer, setIsCustomCustomer] = useState(false);
  const [customerName, setCustomerName] = useState('Consumidor Final');
  const [customerDocument, setCustomerDocument] = useState('222222222222');
  const [customerEmail, setCustomerEmail] = useState('');

  // Financial calculations
  const [tipPercentage, setTipPercentage] = useState<number>(10);
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [discountReason, setDiscountReason] = useState<string>('Cortesía Casa');

  // Split bill mode
  const [isSplitMode, setIsSplitMode] = useState<boolean>(false);
  const [splitDiners, setSplitDiners] = useState<number>(2);

  // Cash payment state
  const [cashReceived, setCashReceived] = useState<number>(0);

  // Mixed payment state
  const [cashPart, setCashPart] = useState<number>(0);
  const [cardPart, setCardPart] = useState<number>(0);

  // Invoice finished view
  const [completedInvoice, setCompletedInvoice] = useState<Invoice | null>(null);
  const [isCashOpen, setIsCashOpen] = useState<boolean>(true);
  const [ticketWidth, setTicketWidth] = useState<'80mm' | '58mm'>(() => {
    try {
      return (localStorage.getItem('sesamo_ticket_width') as '80mm' | '58mm') || '58mm';
    } catch {
      return '58mm';
    }
  });
  const [showTicketLogo, setShowTicketLogo] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('sesamo_ticket_show_logo');
      return saved !== null ? saved === 'true' : true;
    } catch {
      return true;
    }
  });
  const [autoPrintOnPay, setAutoPrintOnPay] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('sesamo_auto_print_invoice');
      return saved !== null ? saved === 'true' : true;
    } catch {
      return true;
    }
  });

  const handleToggleAutoPrint = (checked: boolean) => {
    setAutoPrintOnPay(checked);
    try {
      localStorage.setItem('sesamo_auto_print_invoice', String(checked));
    } catch {}
  };

  const handleSelectTicketWidth = (w: '80mm' | '58mm') => {
    setTicketWidth(w);
    try {
      localStorage.setItem('sesamo_ticket_width', w);
    } catch {}
  };

  const handleToggleLogo = () => {
    const next = !showTicketLogo;
    setShowTicketLogo(next);
    try {
      localStorage.setItem('sesamo_ticket_show_logo', String(next));
    } catch {}
  };

  useEffect(() => {
    const handleSettingsUpdate = () => {
      mockApi.settings.get().then((s) => {
        setStoreSettings(s);
      });
    };
    window.addEventListener('sesamo_settings_updated', handleSettingsUpdate);
    return () => {
      window.removeEventListener('sesamo_settings_updated', handleSettingsUpdate);
    };
  }, []);

  useEffect(() => {
    if (open) {
      setIsSplitMode(false);
      setSplitDiners(2);
      setDiscountAmount(0);
      setDiscountReason('Cortesía Casa');

      mockApi.settings.get().then((s) => {
        setStoreSettings(s);
        if (s.ticketPaperWidth) {
          setTicketWidth(s.ticketPaperWidth);
        }
        if (s.ticketShowLogo !== undefined) {
          setShowTicketLogo(s.ticketShowLogo);
        }
        const defTip = s.defaultTipPercentage ?? 10;
        setTipPercentage(defTip);

        const sub = order?.subtotal || 0;
        let taxRate = 0;
        if (s.taxType === 'IMPOCONSUMO_8') taxRate = 0.08;
        else if (s.taxType === 'IVA_19') taxRate = 0.19;

        const calculatedTax = Math.round(sub * taxRate);
        const initialTip = Math.round(sub * (defTip / 100));
        const initialDeliveryFee = Number((order as any)?.deliveryFee) || 0;
        const initialTotal = sub + calculatedTax + initialTip + initialDeliveryFee;

        setCashReceived(Math.ceil(initialTotal / 1000) * 1000);
        setCashPart(Math.floor(initialTotal / 2));
        setCardPart(Math.ceil(initialTotal / 2));

        // If the order is already paid, show its invoice immediately (allows viewing & reprinting)
        if (order && (order.status === 'PAGADO' || order.paidAt || order.invoiceNumber)) {
          const inv: Invoice = {
            id: order.id,
            invoiceNumber: order.invoiceNumber || `FACT-${order.orderNumber || order.id.slice(-4)}`,
            orderId: order.id,
            createdAt: order.paidAt || order.createdAt,
            customerName: order.customerName || 'Consumidor Final',
            customerDocument: order.customerDocument || '222222222222',
            customerEmail: (order as any).customerEmail,
            tableNumber: table?.number || order.tableId,
            waiterName: order.waiterName || table?.currentWaiterName || 'Atención General',
            items: order.items || [],
            subtotal: order.subtotal || 0,
            discount: order.discount || 0,
            tax: order.tax || 0,
            tip: order.tip || 0,
            total: order.total || 0,
            paymentMethod: (order.paymentMethod as any) || 'EFECTIVO',
            cashReceived: order.cashReceived,
            changeGiven: order.changeGiven,
            mixedPayments: order.mixedPayments,
            resolutionInfo: s.ticketFooter || 'Res. DIAN POS #1876400921 del 2026-01-15'
          };
          setCompletedInvoice(inv);
        } else {
          setCompletedInvoice(null);
        }
      });

      mockApi.cash.getCurrentRegister().then((reg) => {
        setIsCashOpen(!!(reg && reg.isOpen));
      });
    }
  }, [open, order]);

  const subtotal = order ? (order.subtotal || (order.items || []).reduce((s, i) => s + i.totalPrice, 0)) : 0;

  let taxRate = 0;
  let taxLabel = 'Exento (0%)';
  if (storeSettings?.taxType === 'IMPOCONSUMO_8') {
    taxRate = 0.08;
    taxLabel = 'Impoconsumo (8%)';
  } else if (storeSettings?.taxType === 'IVA_19') {
    taxRate = 0.19;
    taxLabel = 'IVA (19%)';
  }
  const tax = Math.round(subtotal * taxRate);

  const tip = Math.round(subtotal * (Math.max(0, tipPercentage) / 100));
  const deliveryFee = Number((order as any)?.deliveryFee) || 0;
  const grandTotal = Math.max(0, subtotal + tax + tip + deliveryFee - discountAmount);

  // Mantener sincronizado el desglose de pago MIXTO cuando cambie propina o descuento
  useEffect(() => {
    if (!open || !order) return;
    setCashPart((prevCash) => {
      const clampedCash = Math.max(0, Math.min(prevCash, grandTotal));
      setCardPart(Math.max(0, grandTotal - clampedCash));
      return clampedCash;
    });
  }, [grandTotal, open, order]);

  if (!order) return null;

  const rawCashDiff = cashReceived - grandTotal;
  const isCashInsufficient = paymentMethod === 'EFECTIVO' && cashReceived < grandTotal;
  const changeGiven = Math.max(0, rawCashDiff);
  const mixedTotal = (Number(cashPart) || 0) + (Number(cardPart) || 0);
  const isMixedInsufficient = paymentMethod === 'MIXTO' && mixedTotal < grandTotal;
  const splitPerPerson = splitDiners > 0 ? Math.round(grandTotal / splitDiners) : grandTotal;

  const handleQuickCash = (amount: number) => {
    setCashReceived(amount);
  };

  const handleProcessPayment = async () => {
    if (!['ADMINISTRADOR', 'GERENTE', 'CAJERO'].includes(user?.role || '')) {
      alert('🔒 Restricción de Seguridad: Solo el perfil de CAJERO o ADMINISTRADOR puede procesar pagos y emitir facturas.');
      return;
    }

    const activeReg = await mockApi.cash.getCurrentRegister();
    if (!activeReg || !activeReg.isOpen) {
      alert('⚠️ La Caja Registradora se encuentra CERRADA.\n\nPor favor abre la caja e ingresa la base inicial en el módulo de "Caja & Turno" antes de realizar cobros.');
      return;
    }

    if (paymentMethod === 'EFECTIVO' && cashReceived < grandTotal) {
      alert(`⚠️ Efectivo Insuficiente:\n\nEl total a cobrar es $${grandTotal.toLocaleString()}, pero solo ingresaste $${cashReceived.toLocaleString()}.\nFaltan $${(grandTotal - cashReceived).toLocaleString()}.`);
      return;
    }

    if (paymentMethod === 'MIXTO' && ((Number(cashPart) || 0) + (Number(cardPart) || 0)) < grandTotal) {
      const missing = grandTotal - ((Number(cashPart) || 0) + (Number(cardPart) || 0));
      alert(`⚠️ Pago Mixto Incompleto:\n\nLa suma de Efectivo + Tarjeta/Digital debe cubrir el total de $${grandTotal.toLocaleString()}.\nFaltan $${missing.toLocaleString()}.`);
      return;
    }
    const invoiceNum = order.invoiceNumber || (await mockApi.orders.getNextInvoiceNumber());
    const invoiceData: Invoice = {
      id: Date.now().toString(),
      invoiceNumber: invoiceNum,
      orderId: order.id,
      createdAt: Date.now(),
      customerName: isCustomCustomer ? customerName : 'Consumidor Final',
      customerDocument: isCustomCustomer ? customerDocument : '222222222222',
      customerEmail,
      tableNumber: table?.number || order.tableId,
      waiterName: order.waiterName || table?.currentWaiterName || 'Atención General',
      items: order.items,
      subtotal,
      discount: discountAmount,
      tax,
      tip,
      total: grandTotal,
      paymentMethod,
      cashReceived: paymentMethod === 'EFECTIVO' ? cashReceived : undefined,
      changeGiven: paymentMethod === 'EFECTIVO' ? changeGiven : undefined,
      mixedPayments: paymentMethod === 'MIXTO' ? [
        { method: 'Efectivo', amount: cashPart },
        { method: 'Tarjeta / Digital', amount: cardPart }
      ] : undefined,
      resolutionInfo: storeSettings?.ticketFooter || 'Res. DIAN POS #1876400921 del 2026-01-15'
    };

    try {
      const isAlreadyServed = order.status === 'ENTREGADO';
      const normalizedItems = (order.items || []).map(item =>
        isAlreadyServed ? { ...item, isDelivered: true } : item
      );
      const paymentData = {
        status: 'PAGADO' as const,
        paymentMethod,
        items: normalizedItems,
        registerId: activeReg.id,
        paidAt: Date.now(),
        paidBy: user?.name || 'Cajero Sésamo',
        customerName: isCustomCustomer ? customerName : 'Consumidor Final',
        customerDocument: isCustomCustomer ? customerDocument : '222222222222',
        subtotal,
        discount: discountAmount,
        tax,
        tip,
        total: grandTotal,
        invoiceNumber: invoiceNum,
        cashReceived: paymentMethod === 'EFECTIVO' ? cashReceived : undefined,
        changeGiven: paymentMethod === 'EFECTIVO' ? changeGiven : undefined,
        mixedPayments: paymentMethod === 'MIXTO' ? [
          { method: 'Efectivo', amount: cashPart },
          { method: 'Tarjeta / Digital', amount: cardPart }
        ] : undefined
      };

      // Detectar si es un pedido a domicilio para actualizarlo en deliveries (nunca duplicar en orders)
      const isDeliveryOrder =
        order.type === 'DOMICILIO' ||
        String(order.orderNumber || '').startsWith('DOM-') ||
        'deliveryStatus' in (order as any);

      if (isDeliveryOrder && order.id && !order.id.startsWith('draft-')) {
        await mockApi.deliveries.update(order.id, {
          status: 'PAGADO',
          paymentMethod: paymentMethod as any,
          subtotal,
          discount: discountAmount,
          tax,
          total: grandTotal,
          cashAmountPaidWith: paymentMethod === 'EFECTIVO' ? cashReceived : undefined,
          ...(paymentMethod === 'EFECTIVO' ? { cashGiven: cashReceived, changeDue: changeGiven } : {}),
        } as any);
      } else {
        // Si la orden ya existía en base de datos la actualizamos a PAGADO; si era un borrador de POS la creamos directamente como PAGADO
        try {
          if (order.id && !order.id.startsWith('draft-')) {
            await mockApi.orders.updateOrder(order.id, paymentData);
          } else {
            throw new Error('Draft order');
          }
        } catch (errNotFound) {
          const { id, createdAt, ...orderDataToCreate } = order;
          const nextOrdNum = order.orderNumber || (await mockApi.orders.getNextOrderNumber());
          await mockApi.orders.create({
            ...orderDataToCreate,
            ...paymentData,
            orderNumber: nextOrdNum,
          });
        }
      }

      // Synchronize with Customer CRM if customer document provided
      if (isCustomCustomer && customerDocument) {
        try {
          const matchedCust = await mockApi.customers.getByDocumentOrPhone(customerDocument);
          if (matchedCust) {
            const addedPoints = Math.max(10, Math.floor(grandTotal / 1000));
            await mockApi.customers.update(matchedCust.id, {
              totalSpent: (matchedCust.totalSpent || 0) + grandTotal,
              totalOrders: (matchedCust.totalOrders || 0) + 1,
              loyaltyPoints: (matchedCust.loyaltyPoints || 0) + addedPoints,
              lastVisit: Date.now()
            });
          }
        } catch (e) {
          console.warn('Customer loyalty points sync error:', e);
        }
      }

      // Si la cuenta se está cobrando después de que la comida ya fue servida (ENTREGADO), la mesa se libera (DISPONIBLE).
      // Si es un cobro por adelantado (mostrador/autoservicio), la mesa permanece OCUPADA mientras los comensales comen.
      const tableIdAssigned = table?.id || order.tableId;
      if (!isDeliveryOrder && tableIdAssigned && String(tableIdAssigned).toLowerCase() !== 'barra') {
        try {
          await mockApi.tables.updateStatus(tableIdAssigned, isAlreadyServed ? 'DISPONIBLE' : 'OCUPADA');
        } catch (e) {
          console.warn('No se pudo actualizar la mesa:', e);
        }
      }

      // Solo sonar campana y notificar nueva comanda a KDS si el pedido NO estaba ya servido ni era un domicilio ya enviado
      if (!isAlreadyServed && !isDeliveryOrder) {
        playKitchenBellSound();
        notifyRealtimeEvent('sesamo_order_created');
      }
      if (isDeliveryOrder) {
        notifyRealtimeEvent('sesamo_deliveries_updated');
      }
      notifyRealtimeEvent('sesamo_orders_updated');
      notifyRealtimeEvent('sesamo_cash_updated');

      setCompletedInvoice(invoiceData);
      onPaymentSuccess(invoiceData);

      if (autoPrintOnPay) {
        handlePrintReceipt(invoiceData);
      }
    } catch (err) {
      console.error('Error al procesar la facturación:', err);
      alert('Ocurrió un error procesando el pago');
    }
  };

  const handlePrintReceipt = (invoiceOverride?: Invoice | any) => {
    const targetInvoice: Invoice | null =
      invoiceOverride && typeof invoiceOverride === 'object' && 'invoiceNumber' in invoiceOverride
        ? invoiceOverride
        : completedInvoice;

    if (!targetInvoice) {
      window.print();
      return;
    }

    const is58 = ticketWidth === '58mm';
    const printableWidth = is58 ? '48mm' : '72mm';
    const baseFontSize = is58 ? '9.5px' : '11px';
    const logoMaxWidth = is58 ? '34mm' : '48mm';
    const logoMaxHeight = is58 ? '30mm' : '42mm';

    const storeName = storeSettings?.name || storeSettings?.storeName || 'SÉSAMO ALIMENTOS';
    const nit = storeSettings?.nit ? `NIT: ${storeSettings.nit}` : '';
    const address = storeSettings?.address ? storeSettings.address : '';
    const phone = storeSettings?.phone ? `Tel: ${storeSettings.phone}` : '';
    const resolution = targetInvoice.resolutionInfo || storeSettings?.ticketFooter || '';
    const footerMsg = storeSettings?.ticketFooter || '¡Gracias por su visita a Sésamo Alimentos!';

    let taxLabel = 'Exento (0%)';
    if (storeSettings?.taxType === 'IMPOCONSUMO_8') taxLabel = 'Impoconsumo (8%)';
    else if (storeSettings?.taxType === 'IVA_19') taxLabel = 'IVA (19%)';

    const orderNum = order?.orderNumber || targetInvoice.invoiceNumber.slice(-4);
    const tableAssigned = order?.tableId && String(order.tableId).toLowerCase() !== 'barra'
      ? `Mesa / Ficha Asignada: ${order.tableId}`
      : 'Retiro en mostrador';

    const receiptHtml = `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8">
    <title>Factura POS - ${targetInvoice.invoiceNumber}</title>
    <style>
      @page {
        size: ${ticketWidth} auto;
        margin: 0;
      }
      * {
        box-sizing: border-box;
        margin: 0;
        padding: 0;
      }
      html, body {
        width: ${printableWidth};
        max-width: ${printableWidth};
        margin: 0 auto;
        padding: ${is58 ? '1.5mm 0.5mm' : '3mm 1.5mm'};
        font-family: 'Courier New', Courier, monospace, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        font-size: ${baseFontSize};
        line-height: 1.25;
        color: #000000;
        background: #ffffff;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      .text-center { text-align: center; }
      .text-right { text-align: right; }
      .bold { font-weight: bold; }
      .ticket-logo {
        display: block;
        max-width: ${logoMaxWidth};
        max-height: ${logoMaxHeight};
        height: auto;
        margin: 0 auto 3px auto;
        filter: grayscale(100%) contrast(200%);
        object-fit: contain;
      }
      .dashed {
        border-top: 1px dashed #000000;
        margin: 4px 0;
      }
      .flex-between {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        margin: 1.5px 0;
        width: 100%;
      }
      .item-name {
        flex: 1;
        padding-right: 4px;
        word-break: break-word;
      }
      .item-price {
        white-space: nowrap;
        font-weight: bold;
        text-align: right;
      }
      .turno-box {
        text-align: center;
        border-top: 1px dashed #000000;
        border-bottom: 1px dashed #000000;
        padding: 3px 0;
        margin: 4px 0;
      }
      .turno-title {
        font-size: ${is58 ? '7.5px' : '9px'};
        font-weight: 800;
        letter-spacing: 0.5px;
      }
      .turno-num {
        font-size: ${is58 ? '15px' : '18px'};
        font-weight: 900;
        margin: 1px 0;
      }
      .total-line {
        display: flex;
        justify-content: space-between;
        font-size: ${is58 ? '12px' : '14px'};
        font-weight: 900;
        padding: 2px 0;
      }
    </style>
  </head>
  <body>
    ${showTicketLogo ? `<img src="${SESAMO_TICKET_LOGO_DATA_URL}" class="ticket-logo" alt="Logo Sésamo" />` : ''}

    <div class="text-center">
      <div style="font-weight: 900; font-size: ${is58 ? '11px' : '13px'}; text-transform: uppercase;">${storeName}</div>
      ${nit ? `<div>${nit}</div>` : ''}
      ${address ? `<div>${address}</div>` : ''}
      ${phone ? `<div>${phone}</div>` : ''}
      ${resolution ? `<div style="font-size: ${is58 ? '7.5px' : '8.5px'}; margin-top: 2px;">${resolution}</div>` : ''}
    </div>

    <div class="turno-box">
      <div class="turno-title">✓ AUTOSERVICIO • PAGO CONFIRMADO</div>
      <div class="turno-num">TURNO #${orderNum}</div>
      <div style="font-size: ${is58 ? '7.5px' : '9px'}; font-weight: 600;">${tableAssigned}</div>
    </div>

    <div style="font-size: ${is58 ? '8px' : '9.5px'};">
      <div class="flex-between"><span>Factura:</span> <b>${targetInvoice.invoiceNumber}</b></div>
      <div class="flex-between"><span>Fecha:</span> <b>${new Date(targetInvoice.createdAt).toLocaleString('es-CO')}</b></div>
      <div class="flex-between"><span>Cliente:</span> <b>${targetInvoice.customerName}</b></div>
      <div class="flex-between"><span>NIT/CC:</span> <b>${targetInvoice.customerDocument}</b></div>
      <div class="flex-between"><span>Atendido por:</span> <b>${targetInvoice.waiterName || 'Caja'}</b></div>
    </div>

    <div class="dashed"></div>

    <!-- Items -->
    <div style="font-size: ${is58 ? '8.5px' : '10.5px'};">
      ${targetInvoice.items.map(it => `
        <div class="flex-between">
          <span class="item-name">${it.quantity}x ${it.productName}</span>
          <span class="item-price">$${it.totalPrice.toLocaleString('es-CO')}</span>
        </div>
      `).join('')}
    </div>

    <div class="dashed"></div>

    <!-- Totals -->
    <div style="font-size: ${is58 ? '8.5px' : '10px'};">
      <div class="flex-between">
        <span>Subtotal:</span>
        <span>$${targetInvoice.subtotal.toLocaleString('es-CO')}</span>
      </div>
      ${targetInvoice.tax > 0 ? `
      <div class="flex-between">
        <span>Impuesto (${taxLabel}):</span>
        <span>$${targetInvoice.tax.toLocaleString('es-CO')}</span>
      </div>` : ''}
      ${targetInvoice.tip > 0 ? `
      <div class="flex-between">
        <span>Propina Voluntaria:</span>
        <span>$${targetInvoice.tip.toLocaleString('es-CO')}</span>
      </div>` : ''}
      ${targetInvoice.discount > 0 ? `
      <div class="flex-between" style="color: #000; font-weight: bold;">
        <span>Descuento:</span>
        <span>-$${targetInvoice.discount.toLocaleString('es-CO')}</span>
      </div>` : ''}

      <div class="dashed"></div>

      <div class="total-line">
        <span>TOTAL A PAGAR:</span>
        <span>$${targetInvoice.total.toLocaleString('es-CO')}</span>
      </div>

      <div class="dashed"></div>

      <div class="flex-between">
        <span>Método de Pago:</span>
        <b>${targetInvoice.paymentMethod}</b>
      </div>
      ${targetInvoice.mixedPayments && targetInvoice.mixedPayments.length > 0 ? targetInvoice.mixedPayments.map(mp => `
      <div class="flex-between">
        <span>• ${mp.method}:</span>
        <span>$${mp.amount.toLocaleString('es-CO')}</span>
      </div>`).join('') : ''}
      ${targetInvoice.cashReceived ? `
      <div class="flex-between">
        <span>Efectivo Recibido:</span>
        <span>$${targetInvoice.cashReceived.toLocaleString('es-CO')}</span>
      </div>
      <div class="flex-between" style="font-weight: 800;">
        <span>Cambio / Vueltas:</span>
        <span>$${(targetInvoice.changeGiven ?? 0).toLocaleString('es-CO')}</span>
      </div>` : ''}
    </div>

    <div class="dashed"></div>

    <div class="text-center" style="font-size: ${is58 ? '7.5px' : '9px'}; margin-top: 3px;">
      <div>${footerMsg}</div>
    </div>
  </body>
</html>`;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(receiptHtml);
      doc.close();

      let hasPrinted = false;
      const runPrint = () => {
        if (hasPrinted) return;
        hasPrinted = true;
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch (err) {
          console.warn('Error en iframe print, usando window.print():', err);
          window.print();
        }
        setTimeout(() => {
          if (document.body.contains(iframe)) {
            document.body.removeChild(iframe);
          }
        }, 5000);
      };

      const logoImg = doc.querySelector('img');
      if (logoImg && !logoImg.complete) {
        logoImg.onload = () => setTimeout(runPrint, 50);
        logoImg.onerror = () => setTimeout(runPrint, 50);
        setTimeout(runPrint, 300);
      } else {
        setTimeout(runPrint, 80);
      }
      return;
    }
    window.print();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="md"
      fullWidth
      slotProps={{ paper: { sx: { borderRadius: '24px', p: 1 } } }}
    >
      <style>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          #printable-ticket, #printable-ticket * {
            visibility: visible !important;
          }
          #printable-ticket {
            position: fixed !important;
            left: 0 !important;
            top: 0 !important;
            width: ${ticketWidth === '58mm' ? '48mm' : '72mm'} !important;
            max-width: ${ticketWidth === '58mm' ? '48mm' : '72mm'} !important;
            margin: 0 !important;
            padding: ${ticketWidth === '58mm' ? '2mm 1mm' : '4mm 2mm'} !important;
            border: none !important;
            box-shadow: none !important;
            font-size: ${ticketWidth === '58mm' ? '9.5px' : '11px'} !important;
          }
        }
      `}</style>
      <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: 1 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <Avatar sx={{ bgcolor: '#65a30d', width: 44, height: 44 }}>
            <ReceiptIcon />
          </Avatar>
          <Box>
            <Typography variant="h5" sx={{ fontWeight: 900, color: '#1e290b' }}>
              Facturación & Cobro de Pedido
            </Typography>
            <Typography variant="caption" sx={{ fontWeight: 700, color: '#64748b' }}>
              Comanda #{order.orderNumber} • {table?.number ? `Mesa ${table.number}` : (String(order.tableId || '').toLowerCase() === 'barra' ? '🍸 Venta Directa en Barra' : (order.tableId ? `Mesa ${order.tableId}` : 'Venta Directa'))}
            </Typography>
          </Box>
        </Box>
        <IconButton onClick={onClose}>
          <CloseIcon />
        </IconButton>
      </DialogTitle>

      <DialogContent dividers sx={{ p: 3 }}>
        {!isCashOpen && !completedInvoice && (
          <Paper elevation={0} sx={{ p: 2, mb: 2.5, bgcolor: '#fef2f2', border: '1px solid #fca5a5', borderRadius: '16px' }}>
            <Typography variant="subtitle2" sx={{ color: '#991b1b', fontWeight: 900 }}>
              ⚠️ ATENCIÓN: La caja registradora se encuentra CERRADA
            </Typography>
            <Typography variant="caption" sx={{ color: '#7f1d1d', fontWeight: 600 }}>
              Debes realizar la apertura del turno de caja ingresando la base inicial en el menú de "Caja & Turno" antes de procesar este cobro.
            </Typography>
          </Paper>
        )}

        {completedInvoice ? (
          /* View Completed Printable Invoice Receipt */
          <Box sx={{ textAlign: 'center', py: 2 }}>
            <SuccessIcon sx={{ fontSize: 70, color: '#65a30d', mb: 1 }} />
            <Typography variant="h4" sx={{ fontWeight: 900, color: '#1e290b', mb: 0.5 }}>
              ¡Pago Exitoso y Facturado!
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
              La orden fue marcada como <strong>PAGADA</strong> y la mesa quedó <strong>LIBRE / DISPONIBLE</strong>.
            </Typography>

            {/* Printable Thermal Receipt Container */}
            <Paper
              id="printable-ticket"
              elevation={0}
              sx={{
                p: ticketWidth === '58mm' ? 2 : 3,
                maxWidth: ticketWidth === '58mm' ? 310 : 400,
                mx: 'auto',
                bgcolor: '#fff',
                border: '2px dashed #94a3b8',
                borderRadius: '16px',
                textAlign: 'left',
                fontFamily: 'monospace'
              }}
            >
              <Box sx={{ textAlign: 'center', mb: 1.5 }}>
                {showTicketLogo && (
                  <Box
                    component="img"
                    src={SESAMO_TICKET_LOGO_DATA_URL}
                    alt="Sésamo Logo"
                    sx={{
                      width: ticketWidth === '58mm' ? 82 : 115,
                      height: 'auto',
                      mx: 'auto',
                      mb: 0.8,
                      display: 'block',
                    }}
                  />
                )}
                <Typography variant={ticketWidth === '58mm' ? 'subtitle1' : 'h6'} sx={{ fontWeight: 900, letterSpacing: 0.5, textTransform: 'uppercase' }}>
                  {storeSettings?.name || storeSettings?.storeName || 'SÉSAMO ALIMENTOS'}
                </Typography>
                {storeSettings?.nit && (
                  <Typography variant="caption" sx={{ display: 'block', fontSize: ticketWidth === '58mm' ? '0.7rem' : '0.75rem' }}>
                    NIT: {storeSettings.nit}
                  </Typography>
                )}
                {storeSettings?.address && (
                  <Typography variant="caption" sx={{ display: 'block', fontSize: ticketWidth === '58mm' ? '0.7rem' : '0.75rem' }}>
                    {storeSettings.address}
                  </Typography>
                )}
                {storeSettings?.phone && (
                  <Typography variant="caption" sx={{ display: 'block', fontSize: ticketWidth === '58mm' ? '0.7rem' : '0.75rem' }}>
                    Tel: {storeSettings.phone}
                  </Typography>
                )}
                {completedInvoice.resolutionInfo && (
                  <Typography variant="caption" sx={{ display: 'block', mt: 0.5, fontWeight: 700, fontSize: ticketWidth === '58mm' ? '0.65rem' : '0.72rem' }}>
                    {completedInvoice.resolutionInfo}
                  </Typography>
                )}
              </Box>

              {/* Banner de Turno para Autoservicio */}
              <Box
                sx={{
                  textAlign: 'center',
                  py: 0.8,
                  my: 1,
                  borderTop: '1px dashed #000',
                  borderBottom: '1px dashed #000',
                }}
              >
                <Typography variant="caption" sx={{ fontWeight: 800, letterSpacing: 0.5, display: 'block', color: '#16a34a', fontSize: ticketWidth === '58mm' ? '0.68rem' : '0.75rem' }}>
                  ✓ AUTOSERVICIO • PAGO CONFIRMADO
                </Typography>
                <Typography variant={ticketWidth === '58mm' ? 'h5' : 'h4'} sx={{ fontWeight: 900, my: 0.2 }}>
                  TURNO #{order?.orderNumber || completedInvoice.invoiceNumber.slice(-4)}
                </Typography>
                <Typography variant="caption" sx={{ fontWeight: 700, display: 'block', fontSize: ticketWidth === '58mm' ? '0.68rem' : '0.75rem' }}>
                  {order?.tableId && String(order.tableId).toLowerCase() !== 'barra'
                    ? `Mesa / Ficha Asignada: ${order.tableId}`
                    : 'Espera tu llamado o número para retirar en mostrador'}
                </Typography>
              </Box>

              <Divider sx={{ my: 0.8, borderColor: '#000', borderStyle: 'dashed' }} />

              <Box sx={{ fontSize: ticketWidth === '58mm' ? '0.72rem' : '0.8rem', mb: 0.8 }}>
                <div>Factura: <strong>{completedInvoice.invoiceNumber}</strong></div>
                <div>Fecha: <strong>{new Date(completedInvoice.createdAt).toLocaleString('es-CO')}</strong></div>
                <div>Cliente: <strong>{completedInvoice.customerName}</strong></div>
                <div>NIT/CC: <strong>{completedInvoice.customerDocument}</strong></div>
                <div>Atendido por: <strong>{completedInvoice.waiterName}</strong></div>
              </Box>

              <Divider sx={{ my: 0.8, borderColor: '#000', borderStyle: 'dashed' }} />

              {/* Items Table */}
              <Box sx={{ fontSize: ticketWidth === '58mm' ? '0.73rem' : '0.8rem', mb: 0.8 }}>
                {completedInvoice.items.map((it, idx) => (
                  <Box key={idx} sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.3 }}>
                    <span style={{ flex: 1, paddingRight: '4px', wordBreak: 'break-word' }}>{it.quantity}x {it.productName}</span>
                    <span style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>${it.totalPrice.toLocaleString('es-CO')}</span>
                  </Box>
                ))}
              </Box>

              <Divider sx={{ my: 0.8, borderColor: '#000', borderStyle: 'dashed' }} />

              <Box sx={{ fontSize: ticketWidth === '58mm' ? '0.75rem' : '0.85rem' }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Subtotal:</span>
                  <span>${completedInvoice.subtotal.toLocaleString('es-CO')}</span>
                </Box>
                {completedInvoice.tax > 0 && (
                  <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>Impuesto ({storeSettings?.taxType === 'IVA_19' ? 'IVA 19%' : 'Impoconsumo 8%'}):</span>
                    <span>${completedInvoice.tax.toLocaleString('es-CO')}</span>
                  </Box>
                )}
                {completedInvoice.tip > 0 && (
                  <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>Propina Voluntaria:</span>
                    <span>${completedInvoice.tip.toLocaleString('es-CO')}</span>
                  </Box>
                )}
                {completedInvoice.discount > 0 && (
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', color: '#dc2626' }}>
                    <span>Descuento:</span>
                    <span>-${completedInvoice.discount.toLocaleString('es-CO')}</span>
                  </Box>
                )}
                <Box sx={{ display: 'flex', justifyContent: 'space-between', fontWeight: 900, fontSize: ticketWidth === '58mm' ? '0.95rem' : '1.1rem', mt: 0.8 }}>
                  <span>TOTAL A PAGAR:</span>
                  <span>${completedInvoice.total.toLocaleString('es-CO')}</span>
                </Box>
                <Divider sx={{ my: 0.8, borderColor: '#000', borderStyle: 'dashed' }} />
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Método de Pago:</span>
                  <span><strong>{completedInvoice.paymentMethod}</strong></span>
                </Box>
                {completedInvoice.cashReceived && (
                  <>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>Efectivo Recibido:</span>
                      <span>${completedInvoice.cashReceived.toLocaleString('es-CO')}</span>
                    </Box>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', fontWeight: 900, color: '#4d7c0f' }}>
                      <span>Cambio / Vueltas:</span>
                      <span>${completedInvoice.changeGiven?.toLocaleString('es-CO')}</span>
                    </Box>
                  </>
                )}
              </Box>

              <Box sx={{ textAlign: 'center', mt: 1.5, pt: 0.8, borderTop: '1px dashed #000', fontSize: ticketWidth === '58mm' ? '0.68rem' : '0.75rem' }}>
                <div>{storeSettings?.ticketFooter || '¡Gracias por su visita a Sésamo Alimentos!'}</div>
              </Box>
            </Paper>

            <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 1, mt: 2.5, flexWrap: 'wrap' }}>
              <Typography variant="caption" sx={{ fontWeight: 800, color: '#64748b', textTransform: 'uppercase' }}>
                Formato Impresora:
              </Typography>
              <Button
                size="small"
                variant={ticketWidth === '58mm' ? 'contained' : 'outlined'}
                onClick={() => handleSelectTicketWidth('58mm')}
                sx={{
                  borderRadius: 2,
                  fontWeight: 800,
                  fontSize: '0.75rem',
                  textTransform: 'none',
                  bgcolor: ticketWidth === '58mm' ? '#1e290b' : 'transparent',
                  color: ticketWidth === '58mm' ? '#ffffff' : '#334155',
                }}
              >
                58mm (POS-58 Compacta)
              </Button>
              <Button
                size="small"
                variant={ticketWidth === '80mm' ? 'contained' : 'outlined'}
                onClick={() => handleSelectTicketWidth('80mm')}
                sx={{
                  borderRadius: 2,
                  fontWeight: 800,
                  fontSize: '0.75rem',
                  textTransform: 'none',
                  bgcolor: ticketWidth === '80mm' ? '#1e290b' : 'transparent',
                  color: ticketWidth === '80mm' ? '#ffffff' : '#334155',
                }}
              >
                80mm (Estándar)
              </Button>
              <Button
                size="small"
                variant={showTicketLogo ? 'contained' : 'outlined'}
                onClick={handleToggleLogo}
                sx={{
                  borderRadius: 2,
                  fontWeight: 800,
                  fontSize: '0.75rem',
                  textTransform: 'none',
                  bgcolor: showTicketLogo ? '#16a34a' : 'transparent',
                  color: showTicketLogo ? '#ffffff' : '#334155',
                }}
              >
                {showTicketLogo ? '✓ Con Logo' : '✕ Sin Logo (Ahorro Papel)'}
              </Button>
            </Box>

            <Box sx={{ display: 'flex', justifyContent: 'center', gap: 2, mt: 2 }}>
              <Button
                variant="contained"
                startIcon={<PrintIcon />}
                onClick={handlePrintReceipt}
                sx={{ bgcolor: '#0284c7', color: '#fff', borderRadius: '12px', fontWeight: 800, px: 3 }}
              >
                Imprimir Ticket de Factura ({ticketWidth})
              </Button>
              <Button
                variant="outlined"
                onClick={onClose}
                sx={{ borderRadius: '12px', fontWeight: 800, px: 3 }}
              >
                Finalizar y Cerrar
              </Button>
            </Box>
          </Box>
        ) : (
          /* Payment Setup & Calculation Form */
          <Grid container spacing={3}>
            {/* Left Side: Order Items Breakdown & Totals */}
            <Grid size={{ xs: 12, md: 5 }}>
              <Paper elevation={0} sx={{ p: 2.5, borderRadius: '16px', bgcolor: 'rgba(0,0,0,0.03)', border: '1px solid rgba(0,0,0,0.06)' }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 900, color: '#1e290b', mb: 1.5 }}>
                  Resumen de la Comanda
                </Typography>
                <Stack spacing={1} sx={{ maxHeight: 200, overflowY: 'auto', mb: 2, pr: 1 }}>
                  {order.items.map((item) => (
                    <Box key={item.id} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Typography variant="body2" sx={{ fontWeight: 700, color: '#334155' }}>
                        {item.quantity}x {item.productName}
                      </Typography>
                      <Typography variant="body2" sx={{ fontWeight: 800, color: '#0f172a' }}>
                        ${item.totalPrice.toLocaleString()}
                      </Typography>
                    </Box>
                  ))}
                </Stack>

                <Divider sx={{ my: 1.5 }} />

                {/* Subtotal Neto */}
                <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                  <Typography variant="body2" color="text.secondary">Subtotal Neto:</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>${subtotal.toLocaleString()}</Typography>
                </Box>

                {/* Impuesto Fiscal */}
                {tax > 0 && (
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                    <Typography variant="body2" color="text.secondary">{taxLabel}:</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 700, color: '#0369a1' }}>+${tax.toLocaleString()}</Typography>
                  </Box>
                )}

                {/* Tip Selector */}
                <Box sx={{ mt: 1.5, mb: 1 }}>
                  <Typography variant="caption" sx={{ fontWeight: 800, color: '#ea580c', display: 'block', mb: 0.5 }}>
                    Propina Voluntaria para Mesero:
                  </Typography>
                  <Stack direction="row" spacing={1}>
                    {[0, 10, 15].map((pct) => (
                      <Chip
                        key={pct}
                        label={pct === 0 ? 'Sin Propina' : `${pct}% ($${Math.round(subtotal * (pct / 100)).toLocaleString()})`}
                        clickable
                        onClick={() => setTipPercentage(pct)}
                        sx={{
                          bgcolor: tipPercentage === pct ? '#ea580c' : 'rgba(234, 88, 12, 0.1)',
                          color: tipPercentage === pct ? '#ffffff' : '#ea580c',
                          fontWeight: 800,
                          fontSize: '0.75rem'
                        }}
                      />
                    ))}
                  </Stack>
                </Box>

                {/* Descuentos con Motivo */}
                <Box sx={{ mt: 1.5, mb: 1 }}>
                  <Typography variant="caption" sx={{ fontWeight: 800, color: '#dc2626', display: 'block', mb: 0.5 }}>
                    Descuento Autorizado ($):
                  </Typography>
                  <TextField
                    fullWidth
                    size="small"
                    type="number"
                    placeholder="Monto a descontar"
                    value={discountAmount || ''}
                    onChange={(e) => setDiscountAmount(Math.max(0, Number(e.target.value)))}
                    sx={{ mb: discountAmount > 0 ? 1 : 0 }}
                  />
                  {discountAmount > 0 && (
                    <FormControl fullWidth size="small" sx={{ mt: 0.5 }}>
                      <InputLabel id="discount-reason-label">Motivo de Descuento</InputLabel>
                      <Select
                        labelId="discount-reason-label"
                        label="Motivo de Descuento"
                        value={discountReason}
                        onChange={(e) => setDiscountReason(e.target.value)}
                      >
                        <MenuItem value="Cortesía Casa">Cortesía de la Casa</MenuItem>
                        <MenuItem value="Empleado / Familiar">Empleado / Familiar</MenuItem>
                        <MenuItem value="Fidelización Cliente">Fidelización Cliente Frecuente</MenuItem>
                        <MenuItem value="Promoción Especial">Promoción Especial / Cupón</MenuItem>
                        <MenuItem value="Compensación por Servicio">Compensación por Demora o Servicio</MenuItem>
                      </Select>
                    </FormControl>
                  )}
                </Box>

                <Divider sx={{ my: 1.5 }} />

                {/* Dividir Cuenta en Partes Iguales */}
                <Box sx={{ p: 1.5, borderRadius: '12px', bgcolor: isSplitMode ? 'rgba(14, 165, 233, 0.1)' : 'rgba(0,0,0,0.02)', border: isSplitMode ? '1px solid #0284c7' : '1px solid rgba(0,0,0,0.06)', mb: 1.5 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <SplitIcon sx={{ color: isSplitMode ? '#0284c7' : '#64748b', fontSize: 20 }} />
                      <Typography variant="caption" sx={{ fontWeight: 800, color: isSplitMode ? '#0284c7' : '#334155' }}>
                        Dividir Cuenta
                      </Typography>
                    </Box>
                    <Button
                      size="small"
                      variant={isSplitMode ? 'contained' : 'outlined'}
                      onClick={() => setIsSplitMode(!isSplitMode)}
                      sx={{
                        fontSize: '0.7rem',
                        py: 0.2,
                        px: 1,
                        bgcolor: isSplitMode ? '#0284c7' : 'transparent',
                        color: isSplitMode ? '#fff' : '#0284c7',
                        borderColor: '#0284c7'
                      }}
                    >
                      {isSplitMode ? 'Activo' : 'Dividir'}
                    </Button>
                  </Box>

                  {isSplitMode && (
                    <Box sx={{ mt: 1.5 }}>
                      <Typography variant="caption" sx={{ color: '#0369a1', fontWeight: 700, display: 'block', mb: 0.5 }}>
                        Comensales / Personas:
                      </Typography>
                      <Stack direction="row" spacing={1} sx={{ mb: 1 }}>
                        {[2, 3, 4, 5, 6].map((num) => (
                          <Chip
                            key={num}
                            label={`${num}p`}
                            clickable
                            onClick={() => setSplitDiners(num)}
                            sx={{
                              bgcolor: splitDiners === num ? '#0284c7' : '#ffffff',
                              color: splitDiners === num ? '#ffffff' : '#0284c7',
                              border: '1px solid #0284c7',
                              fontWeight: 800,
                              fontSize: '0.75rem'
                            }}
                          />
                        ))}
                      </Stack>
                      <Box sx={{ p: 1, bgcolor: '#f0f9ff', borderRadius: '8px', border: '1px dashed #38bdf8', textAlign: 'center' }}>
                        <Typography variant="caption" sx={{ color: '#0369a1', fontWeight: 700 }}>
                          Cada comensal paga:
                        </Typography>
                        <Typography variant="h6" sx={{ fontWeight: 900, color: '#0284c7' }}>
                          ${splitPerPerson.toLocaleString()} COP
                        </Typography>
                      </Box>
                    </Box>
                  )}
                </Box>

                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Typography variant="h6" sx={{ fontWeight: 900, color: '#1e290b' }}>TOTAL A COBRAR:</Typography>
                  <Typography variant="h4" sx={{ fontWeight: 900, color: '#65a30d' }}>
                    ${grandTotal.toLocaleString()}
                  </Typography>
                </Box>
              </Paper>
            </Grid>

            {/* Right Side: Customer Info & Payment Method */}
            <Grid size={{ xs: 12, md: 7 }}>
              {/* Customer Type Selector */}
              <Box sx={{ mb: 2.5 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 800, color: '#1e290b', mb: 1, display: 'flex', alignItems: 'center', gap: 1 }}>
                  <PersonIcon sx={{ color: '#0284c7' }} /> Datos del Cliente / Factura POS:
                </Typography>
                <Stack direction="row" spacing={1} sx={{ mb: 1.5 }}>
                  <Chip
                    label="Consumidor Final"
                    clickable
                    onClick={() => { setIsCustomCustomer(false); setCustomerName('Consumidor Final'); setCustomerDocument('222222222222'); }}
                    sx={{
                      bgcolor: !isCustomCustomer ? '#0284c7' : 'rgba(2, 132, 199, 0.1)',
                      color: !isCustomCustomer ? '#fff' : '#0284c7',
                      fontWeight: 800
                    }}
                  />
                  <Chip
                    label="Personalizar Cliente (NIT / Cédula)"
                    clickable
                    onClick={() => { setIsCustomCustomer(true); setCustomerName(''); setCustomerDocument(''); }}
                    sx={{
                      bgcolor: isCustomCustomer ? '#0284c7' : 'rgba(2, 132, 199, 0.1)',
                      color: isCustomCustomer ? '#fff' : '#0284c7',
                      fontWeight: 800
                    }}
                  />
                </Stack>

                {isCustomCustomer && (
                  <Grid container spacing={1.5}>
                    <Grid size={{ xs: 12, sm: 6 }}>
                      <TextField
                        fullWidth
                        size="small"
                        label="Nombre o Razón Social"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                      />
                    </Grid>
                    <Grid size={{ xs: 12, sm: 6 }}>
                      <TextField
                        fullWidth
                        size="small"
                        label="Cédula / NIT"
                        value={customerDocument}
                        onChange={(e) => setCustomerDocument(e.target.value)}
                      />
                    </Grid>
                    <Grid size={{ xs: 12 }}>
                      <TextField
                        fullWidth
                        size="small"
                        label="Correo Electrónico (Opcional)"
                        value={customerEmail}
                        onChange={(e) => setCustomerEmail(e.target.value)}
                      />
                    </Grid>
                  </Grid>
                )}
              </Box>

              <Divider sx={{ mb: 2.5 }} />

              {/* Payment Method Selector */}
              <Typography variant="subtitle2" sx={{ fontWeight: 800, color: '#1e290b', mb: 1 }}>
                Selecciona el Método de Pago:
              </Typography>
              <Grid container spacing={1.5} sx={{ mb: 2.5 }}>
                {[
                  { key: 'EFECTIVO', label: 'Efectivo', icon: <CashIcon /> },
                  { key: 'TARJETA', label: 'Tarjeta Datáfono', icon: <CardIcon /> },
                  { key: 'TRANSFERENCIA', label: 'Nequi / Daviplata', icon: <TransferIcon /> },
                  { key: 'MIXTO', label: 'Pago Mixto', icon: <MixedIcon /> }
                ].map((pm) => (
                  <Grid size={{ xs: 6, sm: 3 }} key={pm.key}>
                    <Paper
                      elevation={0}
                      onClick={() => setPaymentMethod(pm.key as any)}
                      sx={{
                        p: 1.5,
                        borderRadius: '14px',
                        textAlign: 'center',
                        cursor: 'pointer',
                        bgcolor: paymentMethod === pm.key ? '#65a30d' : 'rgba(0,0,0,0.03)',
                        color: paymentMethod === pm.key ? '#ffffff' : '#1e290b',
                        border: `2px solid ${paymentMethod === pm.key ? '#65a30d' : 'transparent'}`,
                        transition: 'all 0.2s ease'
                      }}
                    >
                      <Box sx={{ mb: 0.5 }}>{pm.icon}</Box>
                      <Typography variant="caption" sx={{ fontWeight: 900, display: 'block', lineHeight: 1.2 }}>
                        {pm.label}
                      </Typography>
                    </Paper>
                  </Grid>
                ))}
              </Grid>

              {/* CASH PAYMENT CALCULATOR */}
              {paymentMethod === 'EFECTIVO' && (
                <Paper elevation={0} sx={{ p: 2, borderRadius: '16px', bgcolor: 'rgba(101, 163, 13, 0.08)', border: '1px solid rgba(101, 163, 13, 0.2)', mb: 2 }}>
                  <Typography variant="caption" sx={{ fontWeight: 900, color: '#4d7c0f', display: 'block', mb: 1 }}>
                    💵 Cálculo de Vueltas / Cambio:
                  </Typography>
                  <Grid container spacing={1.5} sx={{ alignItems: 'center' }}>
                    <Grid size={{ xs: 6 }}>
                      <TextField
                        fullWidth
                        type="number"
                        label="Efectivo Recibido ($)"
                        value={cashReceived}
                        onChange={(e) => setCashReceived(Number(e.target.value))}
                      />
                    </Grid>
                    <Grid size={{ xs: 6 }}>
                      <Box sx={{ p: 1.5, borderRadius: '12px', bgcolor: !isCashInsufficient ? '#ecfccb' : '#fee2e2', border: `1px solid ${!isCashInsufficient ? '#65a30d' : '#ef4444'}` }}>
                        <Typography variant="caption" sx={{ fontWeight: 800, color: !isCashInsufficient ? '#4d7c0f' : '#b91c1c' }}>
                          {!isCashInsufficient ? 'Vueltas a Entregar:' : 'Efectivo Faltante:'}
                        </Typography>
                        <Typography variant="h6" sx={{ fontWeight: 900, color: !isCashInsufficient ? '#4d7c0f' : '#b91c1c' }}>
                          ${(!isCashInsufficient ? changeGiven : Math.abs(rawCashDiff)).toLocaleString()}
                        </Typography>
                      </Box>
                    </Grid>
                  </Grid>

                  {/* Fast Billetes Buttons */}
                  <Stack direction="row" spacing={1} sx={{ mt: 1.5, flexWrap: 'wrap', gap: 1 }}>
                    {[20000, 50000, 100000].map((billete) => (
                      <Chip
                        key={billete}
                        label={`$${billete.toLocaleString()}`}
                        clickable
                        onClick={() => handleQuickCash(billete)}
                        sx={{ bgcolor: '#ffffff', fontWeight: 800, border: '1px solid #65a30d', color: '#4d7c0f' }}
                      />
                    ))}
                    <Chip
                      label="Exacto"
                      clickable
                      onClick={() => handleQuickCash(grandTotal)}
                      sx={{ bgcolor: '#4d7c0f', fontWeight: 800, color: '#ffffff' }}
                    />
                  </Stack>
                </Paper>
              )}

              {/* MIXED PAYMENT SETUP */}
              {paymentMethod === 'MIXTO' && (
                <Paper elevation={0} sx={{ p: 2, borderRadius: '16px', bgcolor: 'rgba(2, 132, 199, 0.08)', border: '1px solid rgba(2, 132, 199, 0.2)', mb: 2 }}>
                  <Typography variant="caption" sx={{ fontWeight: 900, color: '#0369a1', display: 'block', mb: 1 }}>
                    🔀 Dividir Monto de Pago:
                  </Typography>
                  <Grid container spacing={1.5}>
                    <Grid size={{ xs: 6 }}>
                      <TextField
                        fullWidth
                        type="number"
                        label="Monto Efectivo ($)"
                        value={cashPart}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setCashPart(val);
                          setCardPart(Math.max(0, grandTotal - val));
                        }}
                      />
                    </Grid>
                    <Grid size={{ xs: 6 }}>
                      <TextField
                        fullWidth
                        type="number"
                        label="Monto Tarjeta / Nequi ($)"
                        value={cardPart}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setCardPart(val);
                          setCashPart(Math.max(0, grandTotal - val));
                        }}
                      />
                    </Grid>
                  </Grid>
                </Paper>
              )}

              {/* AUTO-PRINT TOGGLE */}
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  px: 2,
                  py: 1,
                  mb: 1.8,
                  borderRadius: '14px',
                  bgcolor: autoPrintOnPay ? '#f0fdf4' : '#f8fafc',
                  border: `1px solid ${autoPrintOnPay ? '#bbf7d0' : '#e2e8f0'}`,
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <PrintIcon sx={{ fontSize: 19, color: autoPrintOnPay ? '#15803d' : '#64748b' }} />
                  <Box>
                    <Typography variant="caption" sx={{ fontWeight: 800, color: autoPrintOnPay ? '#15803d' : '#334155', display: 'block', lineHeight: 1.2 }}>
                      Imprimir factura apenas se pague
                    </Typography>
                    <Typography variant="caption" sx={{ color: '#64748b', fontSize: '0.68rem' }}>
                      Formato térmico {ticketWidth} {showTicketLogo ? 'con logo' : 'sin logo'}
                    </Typography>
                  </Box>
                </Box>
                <Switch
                  size="small"
                  checked={autoPrintOnPay}
                  onChange={(e) => handleToggleAutoPrint(e.target.checked)}
                  color="success"
                />
              </Box>

              {/* PROCESS ACTION BUTTON */}
              <Button
                fullWidth
                variant="contained"
                size="large"
                startIcon={autoPrintOnPay ? <PrintIcon /> : <SuccessIcon />}
                onClick={handleProcessPayment}
                disabled={!isCashOpen || isCashInsufficient || isMixedInsufficient}
                sx={{
                  bgcolor: '#65a30d',
                  color: '#ffffff',
                  fontWeight: 900,
                  fontSize: '1.05rem',
                  py: 1.8,
                  borderRadius: '16px',
                  boxShadow: '0 6px 20px rgba(101, 163, 13, 0.35)',
                  '&:hover': { bgcolor: '#4d7c0f' },
                  '&.Mui-disabled': { bgcolor: '#cbd5e1', color: '#64748b' }
                }}
              >
                {!isCashOpen
                  ? '⚠️ Caja Cerrada (Abre turno en Caja antes de cobrar)'
                  : isCashInsufficient
                  ? `⚠️ Efectivo insuficiente (faltan $${Math.abs(rawCashDiff).toLocaleString()})`
                  : isMixedInsufficient
                  ? `⚠️ Pago mixto incompleto (faltan $${(grandTotal - mixedTotal).toLocaleString()})`
                  : autoPrintOnPay
                  ? `Cobrar $${grandTotal.toLocaleString()} & Imprimir Factura`
                  : `Cobrar $${grandTotal.toLocaleString()} & Generar Factura`}
              </Button>
            </Grid>
          </Grid>
        )}
      </DialogContent>
    </Dialog>
  );
}
