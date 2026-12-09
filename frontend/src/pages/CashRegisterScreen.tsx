import { useState, useEffect, useMemo } from 'react';
import {
  Box,
  Typography,
  Paper,
  Grid,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Divider,
  Stack,
  Avatar,
  IconButton,
  Tabs,
  Tab,
  Tooltip,
  Alert,
  Snackbar,
  InputAdornment,
  MenuItem,
  LinearProgress,
} from '@mui/material';
import {
  PointOfSale as PosIcon,
  Lock as LockIcon,
  LockOpen as LockOpenIcon,
  AddCircle as AddIcon,
  RemoveCircle as RemoveIcon,
  Print as PrintIcon,
  Close as CloseIcon,
  TwoWheeler as DeliveryDiningIcon,
  Refresh as RefreshIcon,
  AttachMoney as MoneyIcon,
  CreditCard as CardIcon,
  AccountBalanceWallet as WalletIcon,
  ReceiptLong as ReceiptIcon,
  Calculate as CalculateIcon,
  History as HistoryIcon,
  Search as SearchIcon,
  Visibility as VisibilityIcon,
  CheckCircle as CheckCircleIcon,
  Restaurant as RestaurantIcon,
  AccessTime as TimeIcon,
  Person as PersonIcon,
  NotificationsActive as AlertBellIcon,
  PictureAsPdf as PdfIcon,
  FileDownload as DownloadIcon,
} from '@mui/icons-material';
import { mockApi } from '../services/mockApi';
import { useAuthStore } from '../store/authStore';
import { CashRegister, Order, DeliveryOrder, Table as RestaurantTable, StoreSettings } from '../types';
import BillingModal from '../components/BillingModal';
import { parseDateOrTimestamp } from '../utils/timeUtils';
import { downloadReportZPdf, ReportZPdfPayload } from '../utils/reportZPdfGenerator';
import { isStoreProduct } from '../utils/productUtils';
import { SESAMO_TICKET_LOGO_DATA_URL } from '../assets/logoBase64';

export default function CashRegisterScreen() {
  const { user } = useAuthStore();

  const [currentRegister, setCurrentRegister] = useState<CashRegister | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryOrder[]>([]);
  const [manualMovements, setManualMovements] = useState<any[]>([]);
  const [closuresHistory, setClosuresHistory] = useState<any[]>([]);
  const [storeSettings, setStoreSettings] = useState<StoreSettings | null>(null);
  const [loading, setLoading] = useState(false);

  // Billing modal in cash register
  const [billingModalOpen, setBillingModalOpen] = useState(false);
  const [selectedBillingOrder, setSelectedBillingOrder] = useState<Order | null>(null);
  const [selectedBillingTable, setSelectedBillingTable] = useState<RestaurantTable | null>(null);
  const [pendingSearch, setPendingSearch] = useState('');

  // Active Tab: 0 = Turno Activo & Arqueo, 1 = Métodos de Pago, 2 = Historial de Reportes Z
  const [currentTab, setCurrentTab] = useState(0);

  // Filter for movements log
  const [movementFilterType, setMovementFilterType] = useState('ALL');
  const [movementSearch, setMovementSearch] = useState('');

  // Dialog states
  const [openRegisterDialogOpen, setOpenRegisterDialogOpen] = useState(false);
  const [initialAmountInput, setInitialAmountInput] = useState<number>(200000);
  const [cashierNameInput, setCashierNameInput] = useState<string>(user?.name || 'Cajero Sésamo');

  const [movementDialogOpen, setMovementDialogOpen] = useState(false);
  const [movementType, setMovementType] = useState<'INGRESO' | 'GASTO'>('GASTO');
  const [movementAmount, setMovementAmount] = useState<number>(0);
  const [movementReason, setMovementReason] = useState<string>('');
  const [movementCategory, setMovementCategory] = useState<string>('Compra de Hielo / Urgencia');

  const [closeRegisterDialogOpen, setCloseRegisterDialogOpen] = useState(false);
  const [countedCash, setCountedCash] = useState<number>(0);
  const [closeNotes, setCloseNotes] = useState<string>('');
  const [isRegisterClosedReport, setIsRegisterClosedReport] = useState(false);

  // Historical Ticket Z Modal
  const [selectedHistoricalZ, setSelectedHistoricalZ] = useState<any | null>(null);

  // Denominations calculator for physical cash audit
  const [showDenomCalc, setShowDenomCalc] = useState(true);
  const [denomCounts, setDenomCounts] = useState<{ [denom: number]: number }>({
    100000: 0,
    50000: 0,
    20000: 0,
    10000: 0,
    5000: 0,
    2000: 0,
    1000: 0,
    500: 0,
    200: 0,
  });

  // Snackbar feedback
  const [snackbar, setSnackbar] = useState<{ open: boolean; message: string; severity: 'success' | 'info' | 'warning' | 'error' }>({
    open: false,
    message: '',
    severity: 'success',
  });

  const handleDenomChange = (denom: number, count: number) => {
    const updated = { ...denomCounts, [denom]: Math.max(0, count) };
    setDenomCounts(updated);
    const sum = Object.entries(updated).reduce((acc, [d, c]) => acc + (Number(d) * Number(c)), 0);
    setCountedCash(sum);
  };

  const loadData = async (showSpinner = false) => {
    if (showSpinner) setLoading(true);
    try {
      const [reg, allOrders, movs, allDeliveries, history, allTables, settings] = await Promise.all([
        mockApi.cash.getCurrentRegister(),
        mockApi.orders.getAll(),
        mockApi.cash.getMovements(),
        mockApi.deliveries.getAll(),
        mockApi.cash.getHistory(),
        mockApi.tables.getAll(),
        mockApi.settings.get(),
      ]);
      setCurrentRegister(reg || null);
      setOrders(allOrders || []);
      setManualMovements(movs || []);
      setDeliveries(allDeliveries || []);
      setClosuresHistory(history || []);
      setTables(allTables || []);
      setStoreSettings(settings || null);
    } catch (e) {
      console.error('Error cargando caja:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const handleRefresh = () => loadData();
    window.addEventListener('sesamo_order_updated', handleRefresh);
    window.addEventListener('sesamo_orders_updated', handleRefresh);
    window.addEventListener('sesamo_cash_updated', handleRefresh);
    window.addEventListener('sesamo_deliveries_updated', handleRefresh);
    window.addEventListener('sesamo_tables_updated', handleRefresh);
    window.addEventListener('sesamo_bill_requested', handleRefresh);
    window.addEventListener('sesamo_settings_updated', handleRefresh);
    return () => {
      window.removeEventListener('sesamo_order_updated', handleRefresh);
      window.removeEventListener('sesamo_orders_updated', handleRefresh);
      window.removeEventListener('sesamo_cash_updated', handleRefresh);
      window.removeEventListener('sesamo_deliveries_updated', handleRefresh);
      window.removeEventListener('sesamo_tables_updated', handleRefresh);
      window.removeEventListener('sesamo_bill_requested', handleRefresh);
      window.removeEventListener('sesamo_settings_updated', handleRefresh);
    };
  }, []);

  // Quick Open Register
  const handleOpenRegisterSubmit = async () => {
    try {
      const newReg = await mockApi.cash.openRegister(
        initialAmountInput,
        cashierNameInput || user?.name || 'Cajero Sésamo'
      );
      setCurrentRegister(newReg);
      setOpenRegisterDialogOpen(false);
      setSnackbar({ open: true, message: `Turno abierto con éxito. Base inicial: $${initialAmountInput.toLocaleString()} COP`, severity: 'success' });
      loadData();
    } catch (e: any) {
      setSnackbar({ open: true, message: e.message || 'Error abriendo caja', severity: 'error' });
    }
  };

  // Add Manual Movement
  const handleAddMovementSubmit = async () => {
    if (!movementAmount || movementAmount <= 0) {
      setSnackbar({ open: true, message: 'Ingresa un monto válido.', severity: 'error' });
      return;
    }
    const finalReason = movementReason.trim() ? `${movementCategory} - ${movementReason.trim()}` : movementCategory;
    try {
      await mockApi.cash.addMovement(movementType, movementAmount, finalReason);
      setMovementDialogOpen(false);
      setMovementAmount(0);
      setMovementReason('');
      setSnackbar({
        open: true,
        message: `${movementType === 'INGRESO' ? 'Ingreso' : 'Gasto'} de $${movementAmount.toLocaleString()} COP registrado.`,
        severity: 'success'
      });
      loadData();
    } catch (e: any) {
      setSnackbar({ open: true, message: e.message || 'Error registrando movimiento', severity: 'error' });
    }
  };

  // Finalize Register Closure
  const handleFinalizeClose = async () => {
    try {
      const snapshot = {
        totalTurnoSales,
        restaurantSalesTotal,
        storeSalesTotal,
        cashSales,
        cardDigitalSales,
        salonCashSales,
        salonCardDigitalSales,
        deliveryCashSales,
        deliveryCardDigitalSales,
        totalTips,
        manualIngresos,
        manualGastos,
        expectedCashInBox,
        difference,
        paidOrdersCount: paidOrders.length,
        completedDeliveriesCount: completedDeliveries.length,
        orders: paidOrders,
        deliveries: completedDeliveries,
        businessInfo: {
          storeName: storeSettings?.storeName || 'Sésamo',
          nit: storeSettings?.nit || '',
          address: storeSettings?.address || '',
          phone: storeSettings?.phone || '',
        },
      };

      await mockApi.cash.closeRegister(countedCash, closeNotes, snapshot);
      setCloseRegisterDialogOpen(false);
      setIsRegisterClosedReport(false);
      setCurrentRegister(null);
      setSnackbar({ open: true, message: 'Turno de caja cerrado y Reporte Z archivado exitosamente.', severity: 'success' });
      loadData();
    } catch (e: any) {
      setSnackbar({ open: true, message: e.message || 'Error cerrando caja', severity: 'error' });
    }
  };

  // Generar y descargar Reporte Z actual en PDF
  const handleDownloadCurrentZPdf = async () => {
    try {
      const reportData: ReportZPdfPayload = {
        businessName: storeSettings?.storeName || 'SÉSAMO',
        nit: storeSettings?.nit || '',
        address: storeSettings?.address || '',
        phone: storeSettings?.phone || '',
        reportNumber: `Z-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`,
        cajero: currentRegister?.openedBy || user?.name || 'Cajero Responsable',
        openedAt: shiftStart,
        closedAt: Date.now(),
        initialAmount: initialFloat,
        salonCashSales,
        deliveryCashSales,
        manualIngresos,
        manualGastos,
        expectedCashInBox,
        countedCash: (closeRegisterDialogOpen || isRegisterClosedReport) ? countedCash : expectedCashInBox,
        difference: (closeRegisterDialogOpen || isRegisterClosedReport) ? difference : 0,
        cashSales,
        cardDigitalSales,
        totalTurnoSales,
        restaurantSalesTotal,
        storeSalesTotal,
        totalTips,
        paidOrdersCount: paidOrders.length,
        completedDeliveriesCount: completedDeliveries.length,
        notes: closeNotes,
        orders: [
          ...paidOrders.map(o => ({
            orderNumber: o.orderNumber || o.id.slice(-4),
            createdAt: o.createdAt,
            tableName: o.tableName || (o.tableId ? `Mesa ${o.tableId}` : 'Salón'),
            type: o.type,
            customerName: o.customerName || 'Consumidor Final',
            waiterName: o.waiterName || 'Mesero',
            paymentMethod: o.paymentMethod || 'EFECTIVO',
            itemsCount: (o.items || []).reduce((sum, it) => sum + (it.quantity || 1), 0),
            subtotal: o.subtotal,
            tip: o.tip,
            total: o.total,
            status: o.status,
          })),
          ...completedDeliveries.map(d => ({
            orderNumber: d.orderNumber || `DOM-${d.id.slice(-4)}`,
            createdAt: d.createdAt,
            tableName: '🛵 Domicilio Express',
            type: 'DOMICILIO',
            customerName: d.customer?.name || 'Cliente Domicilio',
            waiterName: d.waiterName || 'Domiciliario',
            paymentMethod: d.paymentMethod || 'EFECTIVO',
            itemsCount: (d.items || []).reduce((sum, it) => sum + (it.quantity || 1), 0),
            subtotal: d.subtotal,
            tip: 0,
            total: d.total,
            status: 'ENTREGADO',
          }))
        ].sort((a, b) => (parseDateOrTimestamp(b.createdAt) || 0) - (parseDateOrTimestamp(a.createdAt) || 0)),
      };

      await downloadReportZPdf(reportData);
      setSnackbar({ open: true, message: '📄 Reporte Z generado exitosamente en PDF.', severity: 'success' });
    } catch (err: any) {
      console.error('Error al generar Reporte Z:', err);
      setSnackbar({ open: true, message: 'No se pudo generar el PDF: ' + (err.message || 'Error inesperado'), severity: 'error' });
    }
  };

  // Generar y descargar Reporte Z histórico en PDF
  const handleDownloadHistoricalZPdf = async (h: any) => {
    if (!h) return;
    try {
      const snap = h.snapshot || {};
      const histOrders = snap.orders || [];
      const histDeliveries = snap.deliveries || [];
      const bInfo = snap.businessInfo || {};

      const reportData: ReportZPdfPayload = {
        businessName: bInfo.storeName || storeSettings?.storeName || 'SÉSAMO',
        nit: bInfo.nit !== undefined ? bInfo.nit : (storeSettings?.nit || ''),
        address: bInfo.address !== undefined ? bInfo.address : (storeSettings?.address || ''),
        phone: bInfo.phone !== undefined ? bInfo.phone : (storeSettings?.phone || ''),
        reportNumber: `Z-${h.id ? String(h.id).slice(-8) : 'HIST'}`,
        cajero: h.closedBy || h.openedBy || 'Cajero',
        openedAt: h.openedAt,
        closedAt: h.closedAt,
        initialAmount: h.initialAmount || snap.initialFloat || 0,
        salonCashSales: snap.salonCashSales || 0,
        deliveryCashSales: snap.deliveryCashSales || 0,
        manualIngresos: snap.manualIngresos || 0,
        manualGastos: snap.manualGastos || 0,
        expectedCashInBox: snap.expectedCashInBox || 0,
        countedCash: h.countedCash || 0,
        difference: snap.difference || 0,
        cashSales: snap.cashSales || 0,
        cardDigitalSales: snap.cardDigitalSales || 0,
        totalTurnoSales: snap.totalTurnoSales || 0,
        restaurantSalesTotal: snap.restaurantSalesTotal,
        storeSalesTotal: snap.storeSalesTotal,
        totalTips: snap.totalTips || 0,
        paidOrdersCount: snap.paidOrdersCount || histOrders.length,
        completedDeliveriesCount: snap.completedDeliveriesCount || histDeliveries.length,
        notes: h.notes,
        orders: [
          ...histOrders.map((o: any) => ({
            orderNumber: o.orderNumber || o.id?.slice(-4) || '---',
            createdAt: o.createdAt,
            tableName: o.tableName || (o.tableId ? `Mesa ${o.tableId}` : 'Salón'),
            type: o.type,
            customerName: o.customerName || 'Consumidor Final',
            waiterName: o.waiterName || 'Mesero',
            paymentMethod: o.paymentMethod || 'EFECTIVO',
            itemsCount: (o.items || []).reduce((sum: number, it: any) => sum + (it.quantity || 1), 0),
            subtotal: o.subtotal,
            tip: o.tip,
            total: o.total,
            status: o.status,
          })),
          ...histDeliveries.map((d: any) => ({
            orderNumber: d.orderNumber || `DOM-${d.id?.slice(-4) || '---'}`,
            createdAt: d.createdAt,
            tableName: '🛵 Domicilio Express',
            type: 'DOMICILIO',
            customerName: d.customer?.name || 'Cliente Domicilio',
            waiterName: d.waiterName || 'Domiciliario',
            paymentMethod: d.paymentMethod || 'EFECTIVO',
            itemsCount: (d.items || []).reduce((sum: number, it: any) => sum + (it.quantity || 1), 0),
            subtotal: d.subtotal,
            tip: 0,
            total: d.total,
            status: 'ENTREGADO',
          }))
        ].sort((a, b) => (parseDateOrTimestamp(b.createdAt) || 0) - (parseDateOrTimestamp(a.createdAt) || 0)),
      };

      await downloadReportZPdf(reportData);
      setSnackbar({ open: true, message: '📄 Reporte Z histórico generado en PDF.', severity: 'success' });
    } catch (err: any) {
      console.error('Error al generar Reporte Z histórico:', err);
      setSnackbar({ open: true, message: 'No se pudo generar el PDF: ' + (err.message || 'Error inesperado'), severity: 'error' });
    }
  };

  // Active shift calculations
  const shiftStart = currentRegister?.openedAt || 0;

  const isOrderPaid = (o: Order) => Boolean(o.paidAt) || o.status === 'PAGADO' || Boolean(o.paymentMethod) || Boolean(o.invoiceNumber);

  // Pending accounts awaiting cashier checkout
  const pendingAccounts = useMemo(() => {
    return orders
      .filter((o) => !isOrderPaid(o) && o.status !== 'CANCELADO' && Array.isArray(o.items) && o.items.length > 0)
      .map((o) => {
        const associatedTable = tables.find(
          (t) => String(t.id) === String(o.tableId) || (o.tableName && t.number === Number(o.tableName.replace(/\D/g, '')))
        );
        const isBillRequested = associatedTable?.status === 'CUENTA_PEDIDA';
        return {
          order: o,
          table: associatedTable,
          isBillRequested,
        };
      })
      .filter((item) => {
        if (!pendingSearch.trim()) return true;
        const q = pendingSearch.toLowerCase().trim();
        const tableName = item.table ? `mesa ${item.table.number}` : (item.order.tableName || '');
        const waiterName = item.order.waiterName || item.table?.currentWaiterName || '';
        const orderNum = item.order.orderNumber || '';
        return (
          tableName.toLowerCase().includes(q) ||
          waiterName.toLowerCase().includes(q) ||
          orderNum.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.isBillRequested && !b.isBillRequested) return -1;
        if (!a.isBillRequested && b.isBillRequested) return 1;
        return (parseDateOrTimestamp(b.order.createdAt) || 0) - (parseDateOrTimestamp(a.order.createdAt) || 0);
      });
  }, [orders, tables, pendingSearch]);

  const pendingTotalVolume = useMemo(() => {
    return pendingAccounts.reduce((acc, curr) => acc + (Number(curr.order.total) || 0), 0);
  }, [pendingAccounts]);

  const requestedBillsCount = useMemo(() => {
    return pendingAccounts.filter((a) => a.isBillRequested).length;
  }, [pendingAccounts]);
  const paidOrders = useMemo(() => {
    return orders.filter(o =>
      o.status !== 'CANCELADO' &&
      isOrderPaid(o) && (
        o.registerId === currentRegister?.id ||
        (o.paidAt && parseDateOrTimestamp(o.paidAt) >= shiftStart) ||
        (o.createdAt && parseDateOrTimestamp(o.createdAt) >= shiftStart)
      )
    );
  }, [orders, currentRegister, shiftStart]);

  const shiftDeliveries = useMemo(() => {
    return deliveries.filter(d =>
      d.status !== 'CANCELADO' &&
      d.deliveryStatus !== 'CANCELADO' && (
        (d.deliveredAt && parseDateOrTimestamp(d.deliveredAt) >= shiftStart) ||
        (d.createdAt && parseDateOrTimestamp(d.createdAt) >= shiftStart)
      )
    );
  }, [deliveries, shiftStart]);

  const completedDeliveries = useMemo(() => {
    return shiftDeliveries.filter(d =>
      d.deliveryStatus === 'ENTREGADO' || d.status === 'ENTREGADO' || d.status === 'PAGADO'
    );
  }, [shiftDeliveries]);

  const pendingDeliveries = useMemo(() => {
    return shiftDeliveries.filter(d =>
      !completedDeliveries.some(cd => cd.id === d.id)
    );
  }, [shiftDeliveries, completedDeliveries]);

  // Breakdown by channel and payment method
  const salonCashSales = useMemo(() => {
    return paidOrders.reduce((sum, o) => {
      if (!o.paymentMethod || o.paymentMethod === 'EFECTIVO') return sum + (o.total || 0);
      if (o.paymentMethod === 'MIXTO' && o.mixedPayments) {
        const cashPart = o.mixedPayments.find(m => m.method.toLowerCase().includes('efectivo'))?.amount || 0;
        return sum + cashPart;
      }
      return sum;
    }, 0);
  }, [paidOrders]);

  const salonCardDigitalSales = useMemo(() => {
    return paidOrders.reduce((sum, o) => {
      if (o.paymentMethod === 'TARJETA' || o.paymentMethod === 'TRANSFERENCIA' || o.paymentMethod === 'DATAFONO') return sum + (o.total || 0);
      if (o.paymentMethod === 'MIXTO' && o.mixedPayments) {
        const digitalPart = o.mixedPayments.find(m => !m.method.toLowerCase().includes('efectivo'))?.amount || 0;
        return sum + digitalPart;
      }
      return sum;
    }, 0);
  }, [paidOrders]);

  const deliveryCashSales = useMemo(() => {
    return completedDeliveries.reduce((sum, d) => {
      if (!d.paymentMethod || d.paymentMethod === 'EFECTIVO') return sum + (d.total || 0);
      return sum;
    }, 0);
  }, [completedDeliveries]);

  const deliveryCardDigitalSales = useMemo(() => {
    return completedDeliveries.reduce((sum, d) => {
      if (d.paymentMethod === 'TARJETA' || d.paymentMethod === 'TRANSFERENCIA' || d.paymentMethod === 'DATAFONO') {
        return sum + (d.total || 0);
      }
      return sum;
    }, 0);
  }, [completedDeliveries]);

  // Totals for shift
  const cashSales = salonCashSales + deliveryCashSales;
  const cardDigitalSales = salonCardDigitalSales + deliveryCardDigitalSales;
  const totalTurnoSales = cashSales + cardDigitalSales;

  const totalTips = paidOrders.reduce((sum, o) => sum + (o.tip || 0), 0);

  // Desglose de Ventas: Restaurante vs Tienda
  const { restaurantSalesTotal, storeSalesTotal } = useMemo(() => {
    let restTotal = 0;
    let storeTotal = 0;

    paidOrders.forEach(o => {
      (o.items || []).forEach(it => {
        const itemAmount = Number(it.totalPrice) || ((Number(it.unitPrice) || 0) * (Number(it.quantity) || 1));
        if (isStoreProduct(it)) {
          storeTotal += itemAmount;
        } else {
          restTotal += itemAmount;
        }
      });
    });

    completedDeliveries.forEach(d => {
      (d.items || []).forEach(it => {
        const itemAmount = Number(it.totalPrice) || ((Number(it.unitPrice) || 0) * (Number(it.quantity) || 1));
        if (isStoreProduct(it)) {
          storeTotal += itemAmount;
        } else {
          restTotal += itemAmount;
        }
      });
    });

    return { restaurantSalesTotal: restTotal, storeSalesTotal: storeTotal };
  }, [paidOrders, completedDeliveries]);

  const manualIngresos = manualMovements
    .filter(m => m.amount > 0)
    .reduce((sum, m) => sum + m.amount, 0);

  const manualGastos = manualMovements
    .filter(m => m.amount < 0)
    .reduce((sum, m) => sum + Math.abs(m.amount), 0);

  const initialFloat = currentRegister?.initialAmount || 0;
  const expectedCashInBox = initialFloat + cashSales + manualIngresos - manualGastos;
  const difference = countedCash - expectedCashInBox;

  // Combine sales, deliveries, and manual movements for audit table
  const allHistoryMovements = useMemo(() => {
    interface MovementItem {
      id: string;
      date: number;
      type: string;
      category: string;
      reason: string;
      amount: number;
      paymentMethod: string;
      order?: Order;
    }
    const list: MovementItem[] = [
      ...manualMovements.map(m => ({
        id: m.id,
        date: parseDateOrTimestamp(m.date),
        type: m.type === 'INGRESO' ? 'INGRESO MANUAL' : 'GASTO / CAJA MENOR',
        category: 'MANUAL',
        reason: m.reason,
        amount: m.amount,
        paymentMethod: 'EFECTIVO'
      })),
      ...paidOrders.map(o => ({
        id: o.id,
        date: parseDateOrTimestamp(o.paidAt || o.createdAt),
        type: 'VENTA SALÓN',
        category: 'SALON',
        reason: `Mesa ${o.tableId || 'Barra'} • Orden #${o.orderNumber}${o.invoiceNumber ? ` • ${o.invoiceNumber}` : ''}`,
        amount: o.total,
        paymentMethod: o.paymentMethod || 'EFECTIVO',
        order: o
      })),
      ...completedDeliveries.map(d => ({
        id: d.id,
        date: parseDateOrTimestamp(d.deliveredAt || d.createdAt),
        type: 'VENTA DOMICILIO',
        category: 'DOMICILIO',
        reason: `Domicilio #${d.orderNumber} • ${d.customer?.name || 'Cliente'} (${d.deliveryAddress || 'Domicilio'})`,
        amount: d.total,
        paymentMethod: d.paymentMethod || 'EFECTIVO'
      }))
    ];

    return list.filter(item => {
      if (movementFilterType !== 'ALL' && item.type !== movementFilterType) return false;
      if (movementSearch) {
        const s = movementSearch.toLowerCase();
        return (item.reason || '').toLowerCase().includes(s) || (item.paymentMethod || '').toLowerCase().includes(s);
      }
      return true;
    }).sort((a, b) => b.date - a.date);
  }, [manualMovements, paidOrders, completedDeliveries, movementFilterType, movementSearch]);

  // Duration shift string
  const shiftDurationString = useMemo(() => {
    if (!currentRegister?.openedAt) return '';
    const diffMs = Date.now() - currentRegister.openedAt;
    const hours = Math.floor(diffMs / 3600000);
    const minutes = Math.floor((diffMs % 3600000) / 60000);
    return `${hours}h ${minutes}m de servicio`;
  }, [currentRegister]);

  return (
    <Box sx={{ pb: 6, maxWidth: 1600, mx: 'auto', p: { xs: 2, md: 3 } }}>
      {/* ═══════════════════════════════════════════════════════════ */}
      {/* HEADER SECTION                                             */}
      {/* ═══════════════════════════════════════════════════════════ */}
      <Box
        sx={{
          display: 'flex',
          flexDirection: { xs: 'column', lg: 'row' },
          justifyContent: 'space-between',
          alignItems: { xs: 'flex-start', lg: 'center' },
          gap: 2,
          mb: 3,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          <Box
            sx={{
              width: 52,
              height: 52,
              borderRadius: '16px',
              bgcolor: currentRegister ? '#1e290b' : '#fef2f2',
              color: currentRegister ? '#84cc16' : '#dc2626',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: currentRegister ? '0 8px 24px -4px rgba(30, 41, 11, 0.28)' : 'none',
              border: currentRegister ? '1.5px solid rgba(132, 204, 22, 0.3)' : '2px solid #fecaca',
              flexShrink: 0,
            }}
          >
            {currentRegister ? <LockOpenIcon sx={{ fontSize: 28 }} /> : <LockIcon sx={{ fontSize: 28 }} />}
          </Box>
          <Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.2, flexWrap: 'wrap' }}>
              <Typography variant="h5" sx={{ fontWeight: 900, color: '#1e290b', letterSpacing: -0.5, fontSize: { xs: '1.35rem', md: '1.6rem' } }}>
                Caja & Arqueo de Turno
              </Typography>
              <Chip
                label={currentRegister ? 'TURNO ACTIVO' : 'CAJA CERRADA'}
                size="small"
                icon={
                  <Box
                    sx={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      bgcolor: currentRegister ? '#22c55e' : '#ef4444',
                      ml: '6px !important',
                      boxShadow: currentRegister ? '0 0 8px #22c55e' : 'none',
                    }}
                  />
                }
                sx={{
                  bgcolor: currentRegister ? '#f0fdf4' : '#fef2f2',
                  color: currentRegister ? '#15803d' : '#b91c1c',
                  fontWeight: 900,
                  fontSize: '0.72rem',
                  height: 26,
                  borderRadius: '8px',
                  border: `1.5px solid ${currentRegister ? '#bbf7d0' : '#fecaca'}`,
                }}
              />
              {currentRegister && (
                <Chip
                  icon={<TimeIcon sx={{ fontSize: '14px !important', color: '#475569' }} />}
                  label={shiftDurationString}
                  size="small"
                  sx={{
                    fontWeight: 800,
                    color: '#334155',
                    height: 26,
                    bgcolor: '#f8fafc',
                    borderRadius: '8px',
                    border: '1px solid #e2e8f0',
                    fontSize: '0.74rem',
                  }}
                />
              )}
            </Box>
            <Typography variant="body2" sx={{ color: '#64748b', mt: 0.5, fontSize: '0.85rem' }}>
              Cajero responsable: <strong style={{ color: '#0f172a' }}>{currentRegister?.openedBy || user?.name || 'Administrador'}</strong> • Sésamo POS Punto de Venta
            </Typography>
          </Box>
        </Box>

        {/* Action Buttons Toolbar */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          <Button
            variant="outlined"
            size="small"
            startIcon={<RefreshIcon sx={{ fontSize: 17 }} />}
            onClick={() => loadData(true)}
            sx={{
              borderColor: '#e2e8f0',
              color: '#475569',
              fontWeight: 800,
              fontSize: '0.78rem',
              textTransform: 'none',
              borderRadius: '12px',
              px: 1.8,
              py: 0.8,
              bgcolor: '#ffffff',
              border: '1.5px solid #e2e8f0',
              boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
              transition: 'all 0.2s',
              '&:hover': { bgcolor: '#f8fafc', borderColor: '#cbd5e1' },
            }}
          >
            Actualizar
          </Button>

          {currentRegister ? (
            <>
              <Button
                variant="outlined"
                size="small"
                startIcon={<RemoveIcon sx={{ fontSize: 17, color: '#dc2626' }} />}
                onClick={() => {
                  setMovementType('GASTO');
                  setMovementDialogOpen(true);
                }}
                sx={{
                  fontWeight: 800,
                  fontSize: '0.78rem',
                  textTransform: 'none',
                  borderRadius: '12px',
                  px: 1.8,
                  py: 0.8,
                  bgcolor: '#fff5f5',
                  borderColor: '#fecaca',
                  border: '1.5px solid #fecaca',
                  color: '#dc2626',
                  boxShadow: '0 1px 3px rgba(220, 38, 38, 0.04)',
                  transition: 'all 0.2s',
                  '&:hover': { bgcolor: '#fee2e2', borderColor: '#f87171' },
                }}
              >
                Gasto Menor
              </Button>
              <Button
                variant="outlined"
                size="small"
                startIcon={<AddIcon sx={{ fontSize: 17, color: '#16a34a' }} />}
                onClick={() => {
                  setMovementType('INGRESO');
                  setMovementDialogOpen(true);
                }}
                sx={{
                  fontWeight: 800,
                  fontSize: '0.78rem',
                  textTransform: 'none',
                  borderRadius: '12px',
                  px: 1.8,
                  py: 0.8,
                  bgcolor: '#f0fdf4',
                  borderColor: '#bbf7d0',
                  border: '1.5px solid #bbf7d0',
                  color: '#15803d',
                  boxShadow: '0 1px 3px rgba(22, 163, 74, 0.04)',
                  transition: 'all 0.2s',
                  '&:hover': { bgcolor: '#dcfce7', borderColor: '#86efac' },
                }}
              >
                Ingreso Extra
              </Button>
              <Button
                variant="outlined"
                size="small"
                startIcon={<PdfIcon sx={{ fontSize: 17, color: '#0284c7' }} />}
                onClick={handleDownloadCurrentZPdf}
                sx={{
                  fontWeight: 800,
                  fontSize: '0.78rem',
                  textTransform: 'none',
                  borderRadius: '12px',
                  px: 1.8,
                  py: 0.8,
                  bgcolor: '#f0f9ff',
                  borderColor: '#bae6fd',
                  border: '1.5px solid #bae6fd',
                  color: '#0284c7',
                  boxShadow: '0 1px 3px rgba(2, 132, 199, 0.04)',
                  transition: 'all 0.2s',
                  '&:hover': { bgcolor: '#e0f2fe', borderColor: '#7dd3fc' },
                }}
              >
                Descargar Reporte Z (PDF)
              </Button>
              <Button
                variant="contained"
                size="small"
                startIcon={<LockIcon sx={{ fontSize: 17 }} />}
                onClick={() => {
                  setCountedCash(0);
                  setShowDenomCalc(true);
                  setCloseRegisterDialogOpen(true);
                }}
                sx={{
                  fontWeight: 900,
                  fontSize: '0.8rem',
                  textTransform: 'none',
                  borderRadius: '12px',
                  px: 2.4,
                  py: 0.85,
                  background: 'linear-gradient(135deg, #dc2626 0%, #b91c1c 100%)',
                  color: '#ffffff',
                  border: 'none',
                  boxShadow: '0 4px 16px rgba(220, 38, 38, 0.3)',
                  transition: 'all 0.2s',
                  '&:hover': {
                    background: 'linear-gradient(135deg, #b91c1c 0%, #991b1b 100%)',
                    boxShadow: '0 6px 20px rgba(220, 38, 38, 0.4)',
                    transform: 'translateY(-1px)',
                  },
                }}
              >
                Arqueo Z & Cerrar Turno
              </Button>
            </>
          ) : (
            <Button
              variant="contained"
              size="small"
              startIcon={<LockOpenIcon sx={{ fontSize: 18 }} />}
              onClick={() => setOpenRegisterDialogOpen(true)}
              sx={{
                background: 'linear-gradient(135deg, #65a30d 0%, #4d7c0f 100%)',
                '&:hover': { background: 'linear-gradient(135deg, #4d7c0f 0%, #3f6212 100%)', transform: 'translateY(-1px)' },
                color: '#ffffff',
                fontWeight: 900,
                fontSize: '0.82rem',
                textTransform: 'none',
                borderRadius: '12px',
                px: 2.8,
                py: 0.9,
                boxShadow: '0 4px 16px rgba(101, 163, 13, 0.35)',
              }}
            >
              Abrir Caja e Iniciar Turno
            </Button>
          )}
        </Box>
      </Box>

      {loading && <LinearProgress sx={{ mb: 2, height: 4, borderRadius: 2, '& .MuiLinearProgress-bar': { bgcolor: '#84cc16' } }} />}

      {/* ═══════════════════════════════════════════════════════════ */}
      {/* BANNER IF REGISTER IS CLOSED                               */}
      {/* ═══════════════════════════════════════════════════════════ */}
      {!currentRegister && (
        <Paper
          elevation={0}
          sx={{
            p: 6,
            textAlign: 'center',
            borderRadius: 4,
            border: '2px dashed #cbd5e1',
            bgcolor: '#ffffff',
            mb: 4,
            boxShadow: '0 4px 20px rgba(0,0,0,0.03)',
          }}
        >
          <Box
            sx={{
              width: 80,
              height: 80,
              borderRadius: '50%',
              bgcolor: '#f1f5f9',
              color: '#64748b',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              mx: 'auto',
              mb: 2,
            }}
          >
            <PosIcon sx={{ fontSize: 44 }} />
          </Box>
          <Typography variant="h5" sx={{ fontWeight: 900, color: '#1e290b', mb: 1 }}>
            No hay ningún turno de caja abierto actualmente
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 480, mx: 'auto', mb: 3 }}>
            Para registrar cobros en el POS, liquidar domicilios y llevar el control del dinero físico, debes iniciar turno e ingresar la base inicial de efectivo.
          </Typography>
          <Button
            variant="contained"
            size="large"
            startIcon={<LockOpenIcon />}
            onClick={() => setOpenRegisterDialogOpen(true)}
            sx={{
              bgcolor: '#65a30d',
              '&:hover': { bgcolor: '#4d7c0f' },
              color: '#ffffff',
              borderRadius: 2.5,
              fontWeight: 900,
              px: 4,
              py: 1.5,
              fontSize: '1rem',
              boxShadow: '0 6px 20px rgba(101, 163, 13, 0.35)',
            }}
          >
            Iniciar Turno de Caja con Base
          </Button>
        </Paper>
      )}

      {/* ═══════════════════════════════════════════════════════════ */}
      {/* EXECUTIVE KPI STRIP (WHEN ACTIVE)                          */}
      {/* ═══════════════════════════════════════════════════════════ */}
      {currentRegister && (
        <>
          <Grid container spacing={2.5} sx={{ mb: 3.5 }}>
            {/* ROW 1: Core Financial Balances (4 balanced cards - 3 cols each = 12 cols) */}

            {/* KPI 1: Efectivo Físico Esperado en Gaveta (HERO CARD) */}
            <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
              <Paper
                elevation={0}
                sx={{
                  p: 2.5,
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  borderRadius: '20px',
                  border: '1.5px solid #fed7aa',
                  background: 'linear-gradient(180deg, #fffaf5 0%, #ffffff 100%)',
                  boxShadow: '0 4px 20px -4px rgba(249, 115, 22, 0.12)',
                  position: 'relative',
                  overflow: 'hidden',
                  transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
                  '&:hover': {
                    transform: 'translateY(-3px)',
                    borderColor: '#f97316',
                    boxShadow: '0 12px 28px -6px rgba(249, 115, 22, 0.22)',
                  },
                }}
              >
                <Box
                  sx={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    height: '4px',
                    background: 'linear-gradient(90deg, #ea580c 0%, #f97316 100%)',
                  }}
                />
                <Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.2 }}>
                      <Box
                        sx={{
                          width: 36,
                          height: 36,
                          borderRadius: '10px',
                          bgcolor: '#ffedd5',
                          color: '#ea580c',
                          border: '1px solid #fed7aa',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <CalculateIcon sx={{ fontSize: 19 }} />
                      </Box>
                      <Typography variant="caption" sx={{ fontWeight: 900, color: '#c2410c', textTransform: 'uppercase', letterSpacing: 0.5, fontSize: '0.72rem' }}>
                        Efectivo en Gaveta
                      </Typography>
                    </Box>
                    <Chip
                      label="EN CAJA"
                      size="small"
                      sx={{
                        height: 22,
                        fontSize: '0.65rem',
                        fontWeight: 900,
                        bgcolor: '#ea580c',
                        color: '#ffffff',
                        borderRadius: '8px',
                        boxShadow: '0 2px 6px rgba(234, 88, 12, 0.25)',
                      }}
                    />
                  </Box>
                  <Typography variant="h4" sx={{ fontWeight: 900, color: '#7c2d12', mb: 0.5, letterSpacing: -0.8, fontSize: { xs: '1.75rem', sm: '1.95rem' } }}>
                    ${expectedCashInBox.toLocaleString()}
                  </Typography>
                </Box>
                <Typography variant="caption" sx={{ fontWeight: 700, color: '#c2410c', fontSize: '0.75rem' }}>
                  Físico esperado que debe haber en caja
                </Typography>
              </Paper>
            </Grid>

            {/* KPI 2: Ventas Totales del Turno */}
            <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
              <Paper
                elevation={0}
                sx={{
                  p: 2.5,
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  borderRadius: '20px',
                  border: '1.5px solid #e2e8f0',
                  background: 'linear-gradient(180deg, #fafffa 0%, #ffffff 100%)',
                  boxShadow: '0 4px 20px -4px rgba(0,0,0,0.04)',
                  position: 'relative',
                  overflow: 'hidden',
                  transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
                  '&:hover': {
                    borderColor: '#86efac',
                    transform: 'translateY(-3px)',
                    boxShadow: '0 12px 28px -6px rgba(22, 163, 74, 0.15)',
                  },
                }}
              >
                <Box
                  sx={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    height: '4px',
                    background: 'linear-gradient(90deg, #15803d 0%, #22c55e 100%)',
                  }}
                />
                <Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.2 }}>
                      <Box
                        sx={{
                          width: 36,
                          height: 36,
                          borderRadius: '10px',
                          bgcolor: '#dcfce7',
                          color: '#16a34a',
                          border: '1px solid #bbf7d0',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <MoneyIcon sx={{ fontSize: 19 }} />
                      </Box>
                      <Typography variant="caption" sx={{ fontWeight: 800, color: '#166534', textTransform: 'uppercase', letterSpacing: 0.5, fontSize: '0.72rem' }}>
                        Ventas del Turno
                      </Typography>
                    </Box>
                    <Chip
                      label={`${paidOrders.length + completedDeliveries.length} pedidos`}
                      size="small"
                      sx={{
                        height: 22,
                        fontSize: '0.68rem',
                        fontWeight: 800,
                        bgcolor: '#ecfdf5',
                        color: '#15803d',
                        borderRadius: '8px',
                        border: '1px solid #a7f3d0',
                      }}
                    />
                  </Box>
                  <Typography variant="h4" sx={{ fontWeight: 900, color: '#14532d', mb: 0.5, letterSpacing: -0.8, fontSize: { xs: '1.75rem', sm: '1.95rem' } }}>
                    ${totalTurnoSales.toLocaleString()}
                  </Typography>
                </Box>
                <Typography variant="caption" sx={{ color: '#64748b', fontWeight: 600, fontSize: '0.73rem' }}>
                  {paidOrders.length} salón • {completedDeliveries.length} domicilios
                </Typography>
                <Box sx={{ mt: 1, pt: 1, borderTop: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', gap: 1 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, bgcolor: '#f0fdf4', px: 1, py: 0.35, borderRadius: '6px', border: '1px solid #dcfce7' }}>
                    <Typography variant="caption" sx={{ fontWeight: 800, color: '#166534', fontSize: '0.71rem' }}>
                      🍽️ Rest: ${restaurantSalesTotal.toLocaleString()}
                    </Typography>
                  </Box>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, bgcolor: '#fffbeb', px: 1, py: 0.35, borderRadius: '6px', border: '1px solid #fef3c7' }}>
                    <Typography variant="caption" sx={{ fontWeight: 800, color: '#b45309', fontSize: '0.71rem' }}>
                      🛒 Tienda: ${storeSalesTotal.toLocaleString()}
                    </Typography>
                  </Box>
                </Box>
              </Paper>
            </Grid>

            {/* KPI 3: Cuentas Pendientes por Cobrar */}
            <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
              <Paper
                elevation={0}
                onClick={() => setCurrentTab(0)}
                sx={{
                  p: 2.5,
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  borderRadius: '20px',
                  border: requestedBillsCount > 0 ? '1.5px solid #fdba74' : '1.5px solid #e2e8f0',
                  background: requestedBillsCount > 0 ? 'linear-gradient(180deg, #fff7ed 0%, #ffffff 100%)' : '#ffffff',
                  boxShadow: requestedBillsCount > 0 ? '0 4px 20px -4px rgba(234, 88, 12, 0.14)' : '0 4px 20px -4px rgba(0,0,0,0.04)',
                  cursor: 'pointer',
                  position: 'relative',
                  overflow: 'hidden',
                  transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
                  '&:hover': {
                    borderColor: '#ea580c',
                    transform: 'translateY(-3px)',
                    boxShadow: '0 12px 28px -6px rgba(234, 88, 12, 0.18)',
                  },
                }}
              >
                <Box
                  sx={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    height: '4px',
                    background: requestedBillsCount > 0 ? 'linear-gradient(90deg, #ea580c 0%, #f97316 100%)' : 'linear-gradient(90deg, #64748b 0%, #94a3b8 100%)',
                  }}
                />
                <Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.2 }}>
                      <Box
                        sx={{
                          width: 36,
                          height: 36,
                          borderRadius: '10px',
                          bgcolor: requestedBillsCount > 0 ? '#fed7aa' : '#f1f5f9',
                          color: requestedBillsCount > 0 ? '#ea580c' : '#64748b',
                          border: requestedBillsCount > 0 ? '1px solid #fdba74' : '1px solid #e2e8f0',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        {requestedBillsCount > 0 ? <AlertBellIcon sx={{ fontSize: 19 }} /> : <ReceiptIcon sx={{ fontSize: 19 }} />}
                      </Box>
                      <Typography variant="caption" sx={{ fontWeight: 800, color: requestedBillsCount > 0 ? '#c2410c' : '#475569', textTransform: 'uppercase', letterSpacing: 0.5, fontSize: '0.72rem' }}>
                        Por Cobrar (Salón)
                      </Typography>
                    </Box>
                    {requestedBillsCount > 0 ? (
                      <Chip
                        label={`${requestedBillsCount} en caja`}
                        size="small"
                        sx={{
                          height: 22,
                          fontSize: '0.65rem',
                          fontWeight: 900,
                          bgcolor: '#ea580c',
                          color: '#ffffff',
                          borderRadius: '8px',
                          boxShadow: '0 2px 6px rgba(234, 88, 12, 0.25)',
                        }}
                      />
                    ) : (
                      <Chip
                        label={`${pendingAccounts.length} mesas`}
                        size="small"
                        sx={{
                          height: 22,
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          bgcolor: '#f1f5f9',
                          color: '#64748b',
                          borderRadius: '8px',
                          border: '1px solid #e2e8f0',
                        }}
                      />
                    )}
                  </Box>
                  <Typography variant="h4" sx={{ fontWeight: 900, color: requestedBillsCount > 0 ? '#c2410c' : '#0f172a', mb: 0.5, letterSpacing: -0.8, fontSize: { xs: '1.75rem', sm: '1.95rem' } }}>
                    ${pendingTotalVolume.toLocaleString()}
                  </Typography>
                </Box>
                <Typography variant="caption" sx={{ fontWeight: 700, color: requestedBillsCount > 0 ? '#ea580c' : '#64748b', fontSize: '0.74rem' }}>
                  {requestedBillsCount > 0 ? '⚠️ Cuentas listas para cobrar →' : 'Ver mesas activas →'}
                </Typography>
              </Paper>
            </Grid>

            {/* KPI 4: Tarjetas & Digital */}
            <Grid size={{ xs: 12, sm: 6, lg: 3 }}>
              <Paper
                elevation={0}
                sx={{
                  p: 2.5,
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  borderRadius: '20px',
                  border: '1.5px solid #e2e8f0',
                  background: 'linear-gradient(180deg, #fbfaff 0%, #ffffff 100%)',
                  boxShadow: '0 4px 20px -4px rgba(124, 58, 237, 0.04)',
                  position: 'relative',
                  overflow: 'hidden',
                  transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
                  '&:hover': {
                    borderColor: '#c4b5fd',
                    transform: 'translateY(-3px)',
                    boxShadow: '0 12px 28px -6px rgba(124, 58, 237, 0.16)',
                  },
                }}
              >
                <Box
                  sx={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    height: '4px',
                    background: 'linear-gradient(90deg, #7c3aed 0%, #a855f7 100%)',
                  }}
                />
                <Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.2 }}>
                      <Box
                        sx={{
                          width: 36,
                          height: 36,
                          borderRadius: '10px',
                          bgcolor: '#ede9fe',
                          color: '#7c3aed',
                          border: '1px solid #ddd6fe',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <CardIcon sx={{ fontSize: 19 }} />
                      </Box>
                      <Typography variant="caption" sx={{ fontWeight: 800, color: '#6d28d9', textTransform: 'uppercase', letterSpacing: 0.5, fontSize: '0.72rem' }}>
                        Tarjeta / Digital
                      </Typography>
                    </Box>
                    <Chip
                      label="DATÁFONO / NEQUI"
                      size="small"
                      sx={{
                        height: 22,
                        fontSize: '0.62rem',
                        fontWeight: 800,
                        bgcolor: '#f5f3ff',
                        color: '#7c3aed',
                        borderRadius: '8px',
                        border: '1px solid #ddd6fe',
                      }}
                    />
                  </Box>
                  <Typography variant="h4" sx={{ fontWeight: 900, color: '#581c87', mb: 0.5, letterSpacing: -0.8, fontSize: { xs: '1.75rem', sm: '1.95rem' } }}>
                    ${cardDigitalSales.toLocaleString()}
                  </Typography>
                </Box>
                <Typography variant="caption" sx={{ color: '#64748b', fontWeight: 600, fontSize: '0.74rem' }}>
                  Comprobantes bancarios y transferencias
                </Typography>
              </Paper>
            </Grid>

            {/* ROW 2: Audit & Operational Float (3 balanced cards - 4 cols each = 12 cols, 100% width) */}

            {/* KPI 5: Base Inicial */}
            <Grid size={{ xs: 12, sm: 4, lg: 4 }}>
              <Paper
                elevation={0}
                sx={{
                  p: 2.5,
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  borderRadius: '20px',
                  border: '1.5px solid #e2e8f0',
                  background: 'linear-gradient(180deg, #f8fcff 0%, #ffffff 100%)',
                  boxShadow: '0 4px 20px -4px rgba(2, 132, 199, 0.04)',
                  position: 'relative',
                  overflow: 'hidden',
                  transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
                  '&:hover': {
                    borderColor: '#7dd3fc',
                    transform: 'translateY(-3px)',
                    boxShadow: '0 12px 28px -6px rgba(2, 132, 199, 0.14)',
                  },
                }}
              >
                <Box
                  sx={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    height: '4px',
                    background: 'linear-gradient(90deg, #0284c7 0%, #38bdf8 100%)',
                  }}
                />
                <Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.2 }}>
                      <Box
                        sx={{
                          width: 34,
                          height: 34,
                          borderRadius: '10px',
                          bgcolor: '#e0f2fe',
                          color: '#0284c7',
                          border: '1px solid #bae6fd',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <WalletIcon sx={{ fontSize: 18 }} />
                      </Box>
                      <Typography variant="caption" sx={{ fontWeight: 800, color: '#0369a1', textTransform: 'uppercase', letterSpacing: 0.5, fontSize: '0.72rem' }}>
                        Base Inicial
                      </Typography>
                    </Box>
                    <Chip
                      label="FONDO DE APERTURA"
                      size="small"
                      sx={{
                        height: 22,
                        fontSize: '0.62rem',
                        fontWeight: 800,
                        bgcolor: '#f0f9ff',
                        color: '#0284c7',
                        borderRadius: '8px',
                        border: '1px solid #bae6fd',
                      }}
                    />
                  </Box>
                  <Typography variant="h5" sx={{ fontWeight: 900, color: '#0369a1', mb: 0.5, letterSpacing: -0.5, fontSize: '1.6rem' }}>
                    ${initialFloat.toLocaleString()}
                  </Typography>
                </Box>
                <Typography variant="caption" sx={{ color: '#64748b', fontWeight: 600, fontSize: '0.74rem' }}>
                  Fondo de sencillo entregado al iniciar el turno
                </Typography>
              </Paper>
            </Grid>

            {/* KPI 6: Propinas */}
            <Grid size={{ xs: 12, sm: 4, lg: 4 }}>
              <Paper
                elevation={0}
                sx={{
                  p: 2.5,
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  borderRadius: '20px',
                  border: '1.5px solid #e2e8f0',
                  background: 'linear-gradient(180deg, #fafdf6 0%, #ffffff 100%)',
                  boxShadow: '0 4px 20px -4px rgba(77, 124, 15, 0.04)',
                  position: 'relative',
                  overflow: 'hidden',
                  transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
                  '&:hover': {
                    borderColor: '#bef264',
                    transform: 'translateY(-3px)',
                    boxShadow: '0 12px 28px -6px rgba(77, 124, 15, 0.15)',
                  },
                }}
              >
                <Box
                  sx={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    height: '4px',
                    background: 'linear-gradient(90deg, #4d7c0f 0%, #84cc16 100%)',
                  }}
                />
                <Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.2 }}>
                      <Box
                        sx={{
                          width: 34,
                          height: 34,
                          borderRadius: '10px',
                          bgcolor: '#ecfccb',
                          color: '#4d7c0f',
                          border: '1px solid #d9f99d',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <MoneyIcon sx={{ fontSize: 18 }} />
                      </Box>
                      <Typography variant="caption" sx={{ fontWeight: 800, color: '#4d7c0f', textTransform: 'uppercase', letterSpacing: 0.5, fontSize: '0.72rem' }}>
                        Propinas Acumuladas
                      </Typography>
                    </Box>
                    <Chip
                      label="10% SERVICIO"
                      size="small"
                      sx={{
                        height: 22,
                        fontSize: '0.62rem',
                        fontWeight: 900,
                        bgcolor: '#f7fee7',
                        color: '#3f6212',
                        borderRadius: '8px',
                        border: '1px solid #d9f99d',
                      }}
                    />
                  </Box>
                  <Typography variant="h5" sx={{ fontWeight: 900, color: '#365314', mb: 0.5, letterSpacing: -0.5, fontSize: '1.6rem' }}>
                    ${totalTips.toLocaleString()}
                  </Typography>
                </Box>
                <Typography variant="caption" sx={{ color: '#64748b', fontWeight: 600, fontSize: '0.74rem' }}>
                  Fondo voluntario recaudado para el equipo de meseros
                </Typography>
              </Paper>
            </Grid>

            {/* KPI 7: Gastos Menores */}
            <Grid size={{ xs: 12, sm: 4, lg: 4 }}>
              <Paper
                elevation={0}
                sx={{
                  p: 2.5,
                  height: '100%',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  borderRadius: '20px',
                  border: '1.5px solid #e2e8f0',
                  background: 'linear-gradient(180deg, #fffafa 0%, #ffffff 100%)',
                  boxShadow: '0 4px 20px -4px rgba(220, 38, 38, 0.04)',
                  position: 'relative',
                  overflow: 'hidden',
                  transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
                  '&:hover': {
                    borderColor: '#fca5a5',
                    transform: 'translateY(-3px)',
                    boxShadow: '0 12px 28px -6px rgba(220, 38, 38, 0.14)',
                  },
                }}
              >
                <Box
                  sx={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    height: '4px',
                    background: 'linear-gradient(90deg, #dc2626 0%, #f87171 100%)',
                  }}
                />
                <Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.2 }}>
                      <Box
                        sx={{
                          width: 34,
                          height: 34,
                          borderRadius: '10px',
                          bgcolor: '#fee2e2',
                          color: '#dc2626',
                          border: '1px solid #fecaca',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <RemoveIcon sx={{ fontSize: 18 }} />
                      </Box>
                      <Typography variant="caption" sx={{ fontWeight: 800, color: '#dc2626', textTransform: 'uppercase', letterSpacing: 0.5, fontSize: '0.72rem' }}>
                        Gastos de Caja Menor
                      </Typography>
                    </Box>
                    <Chip
                      label={`${manualMovements.filter((m) => m.amount < 0).length} salidas`}
                      size="small"
                      sx={{
                        height: 22,
                        fontSize: '0.62rem',
                        fontWeight: 800,
                        bgcolor: '#fef2f2',
                        color: '#b91c1c',
                        borderRadius: '8px',
                        border: '1px solid #fca5a5',
                      }}
                    />
                  </Box>
                  <Typography variant="h5" sx={{ fontWeight: 900, color: '#991b1b', mb: 0.5, letterSpacing: -0.5, fontSize: '1.6rem' }}>
                    -${manualGastos.toLocaleString()}
                  </Typography>
                </Box>
                <Typography variant="caption" sx={{ color: '#64748b', fontWeight: 600, fontSize: '0.74rem' }}>
                  Egresos y compras operativas de urgencia
                </Typography>
              </Paper>
            </Grid>
          </Grid>

          {/* Pending Deliveries Alert Strip */}
          {pendingDeliveries.length > 0 && (
            <Paper
              elevation={0}
              sx={{
                p: 2,
                mb: 3,
                borderRadius: 3,
                bgcolor: '#f0f9ff',
                border: '1px solid #bae6fd',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 1.5,
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                <Avatar sx={{ bgcolor: '#0284c7', width: 38, height: 38 }}>
                  <DeliveryDiningIcon sx={{ fontSize: 20 }} />
                </Avatar>
                <Box>
                  <Typography variant="subtitle2" sx={{ fontWeight: 800, color: '#0369a1' }}>
                    {pendingDeliveries.length} Domicilio{pendingDeliveries.length > 1 ? 's' : ''} en Ruta ({pendingDeliveries.map(d => `#${d.orderNumber}`).join(', ')})
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Total en despacho: <strong>${pendingDeliveries.reduce((sum, d) => sum + (d.total || 0), 0).toLocaleString()} COP</strong>. El dinero en efectivo se sumará automáticamente a la caja cuando los repartidores regresen y se marquen como Entregados.
                  </Typography>
                </Box>
              </Box>
              <Chip
                label="Pendiente de Liquidar"
                size="small"
                sx={{ bgcolor: '#0284c7', color: '#ffffff', fontWeight: 800 }}
              />
            </Paper>
          )}
        </>
      )}

      {/* ═══════════════════════════════════════════════════════════ */}
      {/* MODULE NAVIGATION TABS                                     */}
      {/* ═══════════════════════════════════════════════════════════ */}
      <Paper elevation={0} sx={{ borderBottom: '1px solid #e2e8f0', mb: 3, borderRadius: '14px 14px 0 0', bgcolor: '#ffffff' }}>
        <Tabs
          value={currentTab}
          onChange={(_, v) => setCurrentTab(v)}
          variant="scrollable"
          scrollButtons="auto"
          sx={{
            '& .MuiTab-root': { fontWeight: 800, textTransform: 'none', minHeight: 52, fontSize: '0.95rem' },
            '& .Mui-selected': { color: '#65a30d !important' },
            '& .MuiTabs-indicator': { backgroundColor: '#65a30d', height: 3 },
          }}
        >
          <Tab
            icon={<PosIcon />}
            iconPosition="start"
            label={
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <span>Cuentas por Cobrar</span>
                <Chip
                  label={pendingAccounts.length}
                  size="small"
                  sx={{
                    fontWeight: 900,
                    height: 22,
                    fontSize: '0.75rem',
                    bgcolor: requestedBillsCount > 0 ? '#ea580c' : '#65a30d',
                    color: '#ffffff',
                    animation: requestedBillsCount > 0 ? 'pulse 1.5s infinite' : 'none',
                    '@keyframes pulse': {
                      '0%': { transform: 'scale(1)' },
                      '50%': { transform: 'scale(1.15)' },
                      '100%': { transform: 'scale(1)' },
                    }
                  }}
                />
              </Box>
            }
          />
          <Tab icon={<ReceiptIcon />} iconPosition="start" label={`Movimientos del Turno (${allHistoryMovements.length})`} />
          <Tab icon={<CardIcon />} iconPosition="start" label="Auditoría por Métodos de Pago" />
          <Tab icon={<HistoryIcon />} iconPosition="start" label={`Historial de Reportes Z (${closuresHistory.length})`} />
        </Tabs>
      </Paper>

      {/* ═══════════════════════════════════════════════════════════ */}
      {/* TAB 0: CUENTAS Y MESAS PENDIENTES DE COBRO                 */}
      {/* ═══════════════════════════════════════════════════════════ */}
      {currentTab === 0 && (
        <Box>
          {/* Header Banner & Quick Filter */}
          <Paper elevation={0} sx={{ p: 2.5, mb: 3, border: '1px solid #e2e8f0', borderRadius: 3, bgcolor: '#ffffff' }}>
            <Grid container spacing={2} sx={{ alignItems: 'center' }}>
              <Grid size={{ xs: 12, md: 6 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                  <Box sx={{ p: 1, bgcolor: '#f0fdf4', borderRadius: '12px', color: '#16a34a', display: 'flex' }}>
                    <PosIcon sx={{ fontSize: 24 }} />
                  </Box>
                  <Box>
                    <Typography variant="h6" sx={{ fontWeight: 900, color: '#1e290b', lineHeight: 1.2 }}>
                      Cuentas Pendientes por Cobrar
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      El mesero solicita la cuenta y la Caja es la única encargada de liquidar efectivo, tarjeta o transferencia.
                    </Typography>
                  </Box>
                </Box>
              </Grid>

              <Grid size={{ xs: 12, md: 6 }}>
                <TextField
                  fullWidth
                  size="small"
                  placeholder="Buscar por mesa, mesero o comanda..."
                  value={pendingSearch}
                  onChange={(e) => setPendingSearch(e.target.value)}
                  slotProps={{
                    input: {
                      startAdornment: (
                        <InputAdornment position="start">
                          <SearchIcon color="action" fontSize="small" />
                        </InputAdornment>
                      ),
                      sx: { borderRadius: '12px', bgcolor: '#f8fafc' }
                    }
                  }}
                />
              </Grid>
            </Grid>
          </Paper>

          {/* Cards Grid */}
          {pendingAccounts.length === 0 ? (
            <Paper
              elevation={0}
              sx={{
                p: 6,
                textAlign: 'center',
                borderRadius: 4,
                border: '2px dashed #cbd5e1',
                bgcolor: '#ffffff',
                mb: 4,
              }}
            >
              <Box
                sx={{
                  width: 72,
                  height: 72,
                  borderRadius: '50%',
                  bgcolor: '#f0fdf4',
                  color: '#16a34a',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  mx: 'auto',
                  mb: 2,
                }}
              >
                <CheckCircleIcon sx={{ fontSize: 40 }} />
              </Box>
              <Typography variant="h5" sx={{ fontWeight: 900, color: '#1e290b', mb: 1 }}>
                ✨ No hay cuentas pendientes de cobro
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 520, mx: 'auto' }}>
                Todas las mesas y pedidos están al día. Cuando los meseros envíen comandas o soliciten la cuenta ("Pedir Cuenta a Caja"), aparecerán listadas aquí con su botón directo para cobrar.
              </Typography>
            </Paper>
          ) : (
            <Grid container spacing={2.5}>
              {pendingAccounts.map(({ order, table, isBillRequested }) => {
                const tableName = table ? `Mesa ${table.number}` : (order.tableName || `Orden #${order.orderNumber || order.id.slice(-4)}`);
                const waiterName = order.waiterName || table?.currentWaiterName || 'Mesero Asignado';
                const timeMinutes = order.createdAt ? Math.round((Date.now() - parseDateOrTimestamp(order.createdAt)) / 60000) : 0;
                const itemsCount = (order.items || []).reduce((acc: number, it: any) => acc + (it.quantity || 1), 0);

                return (
                  <Grid key={order.id} size={{ xs: 12, sm: 6, lg: 4 }}>
                    <Paper
                      elevation={0}
                      sx={{
                        p: 2.5,
                        borderRadius: 3.5,
                        border: isBillRequested ? '2px solid #ea580c' : '1px solid #e2e8f0',
                        bgcolor: isBillRequested ? '#fffaf5' : '#ffffff',
                        boxShadow: isBillRequested
                          ? '0 6px 20px rgba(234, 88, 12, 0.15)'
                          : '0 4px 14px rgba(0,0,0,0.03)',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        height: '100%',
                        transition: 'transform 0.2s',
                        '&:hover': { transform: 'translateY(-2px)' }
                      }}
                    >
                      <Box>
                        {/* Header: Table & Status Tag */}
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 1.5 }}>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.2 }}>
                            <Avatar
                              sx={{
                                bgcolor: isBillRequested ? '#ea580c' : '#0284c7',
                                color: '#ffffff',
                                width: 44,
                                height: 44,
                                fontWeight: 900,
                                fontSize: '1.1rem'
                              }}
                            >
                              {table ? table.number : 'P'}
                            </Avatar>
                            <Box>
                              <Typography variant="subtitle1" sx={{ fontWeight: 900, color: '#0f172a', lineHeight: 1.2 }}>
                                {tableName}
                              </Typography>
                              <Typography variant="caption" color="text.secondary">
                                {table?.location || order.type || 'Consumo en Salón'}
                              </Typography>
                            </Box>
                          </Box>

                          {isBillRequested ? (
                            <Chip
                              icon={<AlertBellIcon sx={{ fontSize: '15px !important', color: '#ffffff !important' }} />}
                              label="CUENTA PEDIDA"
                              size="small"
                              sx={{
                                bgcolor: '#ea580c',
                                color: '#ffffff',
                                fontWeight: 900,
                                fontSize: '0.72rem',
                                boxShadow: '0 2px 8px rgba(234, 88, 12, 0.35)',
                              }}
                            />
                          ) : (
                            <Chip
                              label={order.status === 'LISTO' ? 'Listo' : 'En Consumo'}
                              size="small"
                              sx={{
                                bgcolor: '#f1f5f9',
                                color: '#475569',
                                fontWeight: 800,
                                fontSize: '0.72rem'
                              }}
                            />
                          )}
                        </Box>

                        {/* Meta info: Waiter, Time, Items */}
                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, mb: 2, fontSize: '0.78rem', color: '#64748b' }}>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                            <PersonIcon sx={{ fontSize: 15 }} />
                            <span>{waiterName}</span>
                          </Box>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                            <TimeIcon sx={{ fontSize: 15 }} />
                            <span>{timeMinutes > 0 ? `Hace ${timeMinutes} min` : 'Recién abierta'}</span>
                          </Box>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                            <RestaurantIcon sx={{ fontSize: 15 }} />
                            <span>{itemsCount} {itemsCount === 1 ? 'producto' : 'productos'}</span>
                          </Box>
                        </Box>

                        {/* Items list preview */}
                        <Box sx={{ p: 1.5, bgcolor: '#f8fafc', borderRadius: 2, border: '1px solid #e2e8f0', maxHeight: 120, overflowY: 'auto', mb: 2 }}>
                          {(order.items || []).map((it: any, idx: number) => (
                            <Box key={idx} sx={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', py: 0.25 }}>
                              <Typography variant="caption" sx={{ fontWeight: 700, color: '#334155' }}>
                                {it.quantity}x {it.productName}
                              </Typography>
                              <Typography variant="caption" sx={{ fontWeight: 800, color: '#0f172a' }}>
                                ${(it.totalPrice || it.price * it.quantity).toLocaleString()}
                              </Typography>
                            </Box>
                          ))}
                        </Box>
                      </Box>

                      {/* Bottom Pricing & Action Button */}
                      <Box sx={{ pt: 1.5, borderTop: '1px dashed #cbd5e1' }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
                          <Typography variant="caption" sx={{ fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>
                            Total a Cobrar
                          </Typography>
                          <Typography variant="h5" sx={{ fontWeight: 900, color: '#15803d' }}>
                            ${Number(order.total).toLocaleString()} COP
                          </Typography>
                        </Box>

                        <Button
                          fullWidth
                          variant="contained"
                          size="large"
                          startIcon={<PosIcon />}
                          onClick={() => {
                            setSelectedBillingOrder(order);
                            setSelectedBillingTable(table || null);
                            setBillingModalOpen(true);
                          }}
                          sx={{
                            bgcolor: isBillRequested ? '#ea580c' : '#65a30d',
                            color: '#ffffff',
                            fontWeight: 900,
                            py: 1.3,
                            fontSize: '0.95rem',
                            borderRadius: '12px',
                            boxShadow: isBillRequested
                              ? '0 4px 14px rgba(234, 88, 12, 0.35)'
                              : '0 4px 14px rgba(101, 163, 13, 0.35)',
                            '&:hover': {
                              bgcolor: isBillRequested ? '#c2410c' : '#4d7c0f'
                            }
                          }}
                        >
                          Cobrar en Caja
                        </Button>
                      </Box>
                    </Paper>
                  </Grid>
                );
              })}
            </Grid>
          )}
        </Box>
      )}

      {/* ═══════════════════════════════════════════════════════════ */}
      {/* TAB 1: MOVIMIENTOS DEL TURNO EN VIVO                       */}
      {/* ═══════════════════════════════════════════════════════════ */}
      {currentTab === 1 && (
        <Box>
          {/* Filter Toolbar */}
          <Paper elevation={0} sx={{ p: 2, mb: 3, border: '1px solid #e2e8f0', borderRadius: 2.5 }}>
            <Grid container spacing={2} sx={{ alignItems: 'center' }}>
              <Grid size={{ xs: 12, md: 5 }}>
                <TextField
                  fullWidth
                  size="small"
                  placeholder="Buscar movimiento por orden, concepto o método..."
                  value={movementSearch}
                  onChange={(e) => setMovementSearch(e.target.value)}
                  slotProps={{
                    input: {
                      startAdornment: (
                        <InputAdornment position="start">
                          <SearchIcon color="action" fontSize="small" />
                        </InputAdornment>
                      ),
                    },
                  }}
                />
              </Grid>

              <Grid size={{ xs: 12, sm: 6, md: 4 }}>
                <Stack direction="row" spacing={1} sx={{ overflowX: 'auto', pb: 0.5 }}>
                  <Chip
                    label="Todos"
                    clickable
                    onClick={() => setMovementFilterType('ALL')}
                    variant={movementFilterType === 'ALL' ? 'filled' : 'outlined'}
                    sx={{ fontWeight: 800, bgcolor: movementFilterType === 'ALL' ? '#1e290b' : undefined, color: movementFilterType === 'ALL' ? '#fff' : undefined }}
                  />
                  <Chip
                    label="Ventas Salón"
                    clickable
                    onClick={() => setMovementFilterType('VENTA SALÓN')}
                    variant={movementFilterType === 'VENTA SALÓN' ? 'filled' : 'outlined'}
                    sx={{ fontWeight: 800 }}
                  />
                  <Chip
                    label="Domicilios"
                    clickable
                    onClick={() => setMovementFilterType('VENTA DOMICILIO')}
                    variant={movementFilterType === 'VENTA DOMICILIO' ? 'filled' : 'outlined'}
                    sx={{ fontWeight: 800 }}
                  />
                  <Chip
                    label="Gastos"
                    clickable
                    onClick={() => setMovementFilterType('GASTO / CAJA MENOR')}
                    variant={movementFilterType === 'GASTO / CAJA MENOR' ? 'filled' : 'outlined'}
                    color="error"
                    sx={{ fontWeight: 800 }}
                  />
                </Stack>
              </Grid>
            </Grid>
          </Paper>

          {/* Transactions Table */}
          <TableContainer component={Paper} elevation={0} sx={{ borderRadius: 3, border: '1px solid #e2e8f0', overflowX: 'auto', maxWidth: '100%' }}>
            <Table>
              <TableHead sx={{ bgcolor: '#f8fafc' }}>
                <TableRow>
                  <TableCell sx={{ fontWeight: 800, color: '#334155' }}>Hora</TableCell>
                  <TableCell sx={{ fontWeight: 800, color: '#334155' }}>Tipo de Operación</TableCell>
                  <TableCell sx={{ fontWeight: 800, color: '#334155' }}>Concepto / Detalle</TableCell>
                  <TableCell sx={{ fontWeight: 800, color: '#334155' }}>Método de Pago</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 800, color: '#334155' }}>Monto</TableCell>
                  <TableCell align="center" sx={{ fontWeight: 800, color: '#334155' }}>Comprobante</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {allHistoryMovements.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} align="center" sx={{ py: 6 }}>
                      <Typography variant="body2" color="text.secondary">
                        No hay movimientos registrados en este turno que coincidan con los filtros.
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  allHistoryMovements.map((mov) => {
                    const isPositive = mov.amount > 0;
                    return (
                      <TableRow key={mov.id} hover sx={{ '&:last-child td, &:last-child th': { border: 0 } }}>
                        <TableCell sx={{ fontWeight: 700, color: '#64748b' }}>
                          {new Date(mov.date).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}
                        </TableCell>
                        <TableCell>
                          <Chip
                            icon={mov.category === 'DOMICILIO' ? <DeliveryDiningIcon sx={{ fontSize: '1rem !important' }} /> : undefined}
                            label={mov.type}
                            size="small"
                            sx={{
                              fontWeight: 800,
                              bgcolor:
                                mov.category === 'DOMICILIO' ? '#e0f2fe' :
                                mov.type.includes('GASTO') ? '#fee2e2' :
                                mov.type.includes('INGRESO') ? '#fef3c7' :
                                '#dcfce7',
                              color:
                                mov.category === 'DOMICILIO' ? '#0369a1' :
                                mov.type.includes('GASTO') ? '#b91c1c' :
                                mov.type.includes('INGRESO') ? '#92400e' :
                                '#15803d',
                            }}
                          />
                        </TableCell>
                        <TableCell sx={{ fontWeight: 700, color: '#0f172a' }}>
                          {mov.reason}
                        </TableCell>
                        <TableCell>
                          <Chip
                            label={mov.paymentMethod}
                            size="small"
                            variant="outlined"
                            sx={{ fontWeight: 700, borderColor: '#cbd5e1', color: '#475569' }}
                          />
                        </TableCell>
                        <TableCell align="right">
                          <Typography
                            variant="subtitle2"
                            sx={{
                              fontWeight: 900,
                              color: isPositive ? '#16a34a' : '#dc2626',
                            }}
                          >
                            {isPositive ? '+' : ''}${mov.amount.toLocaleString()} COP
                          </Typography>
                        </TableCell>
                        <TableCell align="center">
                          {mov.order ? (
                            <Button
                              size="small"
                              variant="outlined"
                              startIcon={<ReceiptIcon />}
                              onClick={() => {
                                const targetOrder = mov.order!;
                                setSelectedBillingOrder(targetOrder);
                                setSelectedBillingTable(tables.find(t => String(t.id) === String(targetOrder.tableId)) || null);
                                setBillingModalOpen(true);
                              }}
                              sx={{
                                borderRadius: '10px',
                                fontWeight: 800,
                                fontSize: '0.72rem',
                                py: 0.4,
                                px: 1.2,
                                borderColor: '#65a30d',
                                color: '#4d7c0f',
                                textTransform: 'none',
                                '&:hover': { bgcolor: '#f7fee7', borderColor: '#4d7c0f' }
                              }}
                            >
                              Ver Factura
                            </Button>
                          ) : (
                            <Typography variant="caption" color="text.secondary">—</Typography>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Box>
      )}

      {/* ═══════════════════════════════════════════════════════════ */}
      {/* TAB 2: AUDITORÍA POR MÉTODOS DE PAGO                       */}
      {/* ═══════════════════════════════════════════════════════════ */}
      {currentTab === 2 && (
        <Box>
          <Box sx={{ mb: 3 }}>
            <Typography variant="h6" sx={{ fontWeight: 800, color: '#1e290b' }}>
              Desglose y Conciliación por Formas de Pago
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Verifica los comprobantes físicos (vouchers de datáfono, transferencias Nequi/Bancolombia) contra el dinero en caja.
            </Typography>
          </Box>

          <Grid container spacing={3}>
            {/* Efectivo */}
            <Grid size={{ xs: 12, md: 6 }}>
              <Paper elevation={0} sx={{ p: 3, borderRadius: 3, border: '1px solid #bbf7d0', bgcolor: '#ffffff' }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 2 }}>
                  <Avatar sx={{ bgcolor: '#dcfce7', color: '#16a34a' }}>
                    <MoneyIcon />
                  </Avatar>
                  <Box>
                    <Typography variant="subtitle1" sx={{ fontWeight: 800, color: '#1e290b' }}>
                      Efectivo Físico
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      Moneda de curso legal en gaveta
                    </Typography>
                  </Box>
                </Box>
                <Divider sx={{ my: 1.5 }} />
                <Stack spacing={1}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                    <Typography variant="body2" color="text.secondary">Base Inicial de Cambio:</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>${initialFloat.toLocaleString()}</Typography>
                  </Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                    <Typography variant="body2" color="text.secondary">Ventas en Efectivo (Salón):</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 700, color: '#16a34a' }}>+${salonCashSales.toLocaleString()}</Typography>
                  </Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                    <Typography variant="body2" color="text.secondary">Ventas en Efectivo (Domicilios):</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 700, color: '#16a34a' }}>+${deliveryCashSales.toLocaleString()}</Typography>
                  </Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                    <Typography variant="body2" color="text.secondary">Ingresos Manuales de Sencillo:</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 700, color: '#16a34a' }}>+${manualIngresos.toLocaleString()}</Typography>
                  </Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                    <Typography variant="body2" color="text.secondary">Gastos / Compras de Caja Menor:</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 700, color: '#dc2626' }}>-${manualGastos.toLocaleString()}</Typography>
                  </Box>
                  <Divider sx={{ my: 1 }} />
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 900 }}>Efectivo Total a Entregar:</Typography>
                    <Typography variant="h6" sx={{ fontWeight: 900, color: '#ea580c' }}>${expectedCashInBox.toLocaleString()} COP</Typography>
                  </Box>
                </Stack>
              </Paper>
            </Grid>

            {/* Tarjetas & Digital */}
            <Grid size={{ xs: 12, md: 6 }}>
              <Paper elevation={0} sx={{ p: 3, borderRadius: 3, border: '1px solid #ddd6fe', bgcolor: '#ffffff' }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 2 }}>
                  <Avatar sx={{ bgcolor: '#ede9fe', color: '#7c3aed' }}>
                    <CardIcon />
                  </Avatar>
                  <Box>
                    <Typography variant="subtitle1" sx={{ fontWeight: 800, color: '#1e290b' }}>
                      Pagos Electrónicos & Vouchers
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      Datáfono, Tarjetas Débito/Crédito y Transferencias QR
                    </Typography>
                  </Box>
                </Box>
                <Divider sx={{ my: 1.5 }} />
                <Stack spacing={1}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                    <Typography variant="body2" color="text.secondary">Datáfono / Tarjetas en Salón:</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 700, color: '#7c3aed' }}>${salonCardDigitalSales.toLocaleString()}</Typography>
                  </Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                    <Typography variant="body2" color="text.secondary">Pagos Digitales en Domicilios:</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 700, color: '#7c3aed' }}>${deliveryCardDigitalSales.toLocaleString()}</Typography>
                  </Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                    <Typography variant="body2" color="text.secondary">Transacciones Electrónicas:</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>
                      {paidOrders.filter(o => o.paymentMethod !== 'EFECTIVO').length + completedDeliveries.filter(d => d.paymentMethod !== 'EFECTIVO').length} operaciones
                    </Typography>
                  </Box>
                  <Divider sx={{ my: 1 }} />
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 900 }}>Total Vouchers a Cuadrar:</Typography>
                    <Typography variant="h6" sx={{ fontWeight: 900, color: '#7c3aed' }}>${cardDigitalSales.toLocaleString()} COP</Typography>
                  </Box>
                </Stack>
              </Paper>
            </Grid>
          </Grid>
        </Box>
      )}

      {/* ═══════════════════════════════════════════════════════════ */}
      {/* TAB 3: HISTORIAL DE REPORTES Z (CIERRES ANTERIORES)        */}
      {/* ═══════════════════════════════════════════════════════════ */}
      {currentTab === 3 && (
        <Box>
          <Box sx={{ mb: 3 }}>
            <Typography variant="h6" sx={{ fontWeight: 800, color: '#1e290b' }}>
              Historial de Cierres de Turno & Reportes Fiscales Z
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Consulta, auditoría y reimpresión de las tirillas de cierre de caja de jornadas anteriores.
            </Typography>
          </Box>

          <TableContainer component={Paper} elevation={0} sx={{ border: '1px solid #e2e8f0', borderRadius: 3, overflowX: 'auto', maxWidth: '100%' }}>
            <Table>
              <TableHead sx={{ bgcolor: '#f8fafc' }}>
                <TableRow>
                  <TableCell sx={{ fontWeight: 800, color: '#334155' }}>Fecha & Hora Cierre</TableCell>
                  <TableCell sx={{ fontWeight: 800, color: '#334155' }}>Cajero</TableCell>
                  <TableCell sx={{ fontWeight: 800, color: '#334155' }} align="right">Base Inicial</TableCell>
                  <TableCell sx={{ fontWeight: 800, color: '#334155' }} align="right">Ventas Totales</TableCell>
                  <TableCell sx={{ fontWeight: 800, color: '#334155' }} align="right">Efectivo Contado</TableCell>
                  <TableCell sx={{ fontWeight: 800, color: '#334155' }} align="center">Diferencia (Cuadre)</TableCell>
                  <TableCell sx={{ fontWeight: 800, color: '#334155' }} align="center">Acciones</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {closuresHistory.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} align="center" sx={{ py: 6 }}>
                      <Typography variant="body2" color="text.secondary">
                        No hay cierres históricos registrados aún.
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  closuresHistory.map((h) => {
                    const diff = h.snapshot ? h.snapshot.difference : 0;
                    return (
                      <TableRow key={h.id} hover>
                        <TableCell>
                          <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
                            {new Date(h.closedAt).toLocaleDateString('es-CO')}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {new Date(h.closedAt).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}
                          </Typography>
                        </TableCell>
                        <TableCell sx={{ fontWeight: 700 }}>{h.openedBy || h.closedBy}</TableCell>
                        <TableCell align="right">${(h.initialAmount || 0).toLocaleString()}</TableCell>
                        <TableCell align="right" sx={{ fontWeight: 800, color: '#16a34a' }}>
                          ${(h.snapshot?.totalTurnoSales || 0).toLocaleString()}
                        </TableCell>
                        <TableCell align="right" sx={{ fontWeight: 800 }}>
                          ${(h.countedCash || 0).toLocaleString()}
                        </TableCell>
                        <TableCell align="center">
                          <Chip
                            label={diff === 0 ? 'Exacto ($0)' : diff > 0 ? `+${diff.toLocaleString()}` : `${diff.toLocaleString()}`}
                            size="small"
                            color={diff === 0 ? 'success' : diff > 0 ? 'info' : 'error'}
                            sx={{ fontWeight: 800 }}
                          />
                        </TableCell>
                        <TableCell align="center">
                          <Box sx={{ display: 'flex', justifyContent: 'center', gap: 0.5 }}>
                            <Tooltip title="Ver Tirilla Z de Cierre">
                              <IconButton
                                size="small"
                                onClick={() => setSelectedHistoricalZ(h)}
                                sx={{ color: '#0284c7' }}
                              >
                                <VisibilityIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="Descargar Reporte Z en PDF">
                              <IconButton
                                size="small"
                                onClick={() => handleDownloadHistoricalZPdf(h)}
                                sx={{ color: '#dc2626' }}
                              >
                                <PdfIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          </Box>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Box>
      )}

      {/* ═══════════════════════════════════════════════════════════ */}
      {/* DIALOG 1: APERTURA DE TURNO DE CAJA                         */}
      {/* ═══════════════════════════════════════════════════════════ */}
      <Dialog
        open={openRegisterDialogOpen}
        onClose={() => setOpenRegisterDialogOpen(false)}
        maxWidth="xs"
        fullWidth
        slotProps={{ paper: { sx: { borderRadius: 3, p: 1 } } }}
      >
        <DialogTitle sx={{ fontWeight: 900, display: 'flex', alignItems: 'center', gap: 1 }}>
          <LockOpenIcon sx={{ color: '#65a30d' }} /> Apertura de Turno de Caja
        </DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Ingresa la base inicial en efectivo entregada para cambio y el cajero responsable de la gaveta.
          </Typography>

          <TextField
            fullWidth
            size="small"
            label="Cajero Responsable"
            value={cashierNameInput}
            onChange={(e) => setCashierNameInput(e.target.value)}
            sx={{ mb: 2 }}
          />

          <TextField
            fullWidth
            type="number"
            label="Base Inicial de Efectivo ($ COP)"
            value={initialAmountInput}
            onChange={(e) => setInitialAmountInput(Math.max(0, Number(e.target.value)))}
            sx={{ mb: 2 }}
            slotProps={{ input: { startAdornment: <InputAdornment position="start">$</InputAdornment> } }}
          />

          <Typography variant="caption" sx={{ fontWeight: 700, color: '#64748b', display: 'block', mb: 1 }}>
            Montos comunes de sencillo:
          </Typography>
          <Stack direction="row" spacing={1}>
            {[100000, 200000, 300000, 500000].map(amt => (
              <Chip
                key={amt}
                label={`$${amt.toLocaleString()}`}
                clickable
                onClick={() => setInitialAmountInput(amt)}
                sx={{
                  bgcolor: initialAmountInput === amt ? '#65a30d' : undefined,
                  color: initialAmountInput === amt ? '#fff' : undefined,
                  fontWeight: 800,
                }}
              />
            ))}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={() => setOpenRegisterDialogOpen(false)}>Cancelar</Button>
          <Button
            variant="contained"
            onClick={handleOpenRegisterSubmit}
            sx={{ bgcolor: '#65a30d', '&:hover': { bgcolor: '#4d7c0f' }, fontWeight: 800, borderRadius: 2 }}
          >
            Abrir Caja e Iniciar
          </Button>
        </DialogActions>
      </Dialog>

      {/* ═══════════════════════════════════════════════════════════ */}
      {/* DIALOG 2: INGRESO MANUAL / GASTO DE CAJA MENOR              */}
      {/* ═══════════════════════════════════════════════════════════ */}
      <Dialog
        open={movementDialogOpen}
        onClose={() => setMovementDialogOpen(false)}
        maxWidth="xs"
        fullWidth
        slotProps={{ paper: { sx: { borderRadius: 3, p: 1 } } }}
      >
        <DialogTitle sx={{ fontWeight: 900, color: movementType === 'INGRESO' ? '#16a34a' : '#dc2626' }}>
          {movementType === 'INGRESO' ? 'Registrar Ingreso Extra de Sencillo' : 'Registrar Salida / Gasto de Caja Menor'}
        </DialogTitle>
        <DialogContent dividers>
          <TextField
            select
            fullWidth
            size="small"
            label="Categoría del Movimiento"
            value={movementCategory}
            onChange={(e) => setMovementCategory(e.target.value)}
            sx={{ mb: 2 }}
          >
            {movementType === 'GASTO' ? (
              [
                '🧊 Compra de Hielo / Urgencia',
                '🛒 Verduras / Frutas de mercado',
                '🧹 Aseo y Desinfección',
                '🛵 Pago de Combustible / Repartidor',
                '📦 Empaques de domicilio urgente',
                '🔧 Reparación técnica menor',
                '❓ Otro Gasto Menor',
              ].map(c => <MenuItem key={c} value={c}>{c}</MenuItem>)
            ) : (
              [
                '💵 Recarga de Fondo de Sencillo',
                '↩️ Reingreso de dinero no usado',
                '🎁 Ingreso extraordinario',
              ].map(c => <MenuItem key={c} value={c}>{c}</MenuItem>)
            )}
          </TextField>

          <TextField
            fullWidth
            type="number"
            label="Monto ($ COP)"
            value={movementAmount || ''}
            onChange={(e) => setMovementAmount(Number(e.target.value))}
            sx={{ mb: 2 }}
            slotProps={{ input: { startAdornment: <InputAdornment position="start">$</InputAdornment> } }}
          />

          <TextField
            fullWidth
            label="Detalle / Número de Factura o Proveedor"
            placeholder="Ej. Factura tienda D1 #4829, bolsa de hielo 5kg"
            value={movementReason}
            onChange={(e) => setMovementReason(e.target.value)}
          />
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={() => setMovementDialogOpen(false)}>Cancelar</Button>
          <Button
            variant="contained"
            color={movementType === 'INGRESO' ? 'success' : 'error'}
            onClick={handleAddMovementSubmit}
            sx={{ borderRadius: 2, fontWeight: 800 }}
          >
            Guardar Movimiento
          </Button>
        </DialogActions>
      </Dialog>

      {/* ═══════════════════════════════════════════════════════════ */}
      {/* DIALOG 3: ARQUEO CIEGO & CIERRE DE TURNO (REPORTE Z)        */}
      {/* ═══════════════════════════════════════════════════════════ */}
      <Dialog
        open={closeRegisterDialogOpen}
        onClose={() => setCloseRegisterDialogOpen(false)}
        maxWidth="sm"
        fullWidth
        slotProps={{ paper: { sx: { borderRadius: 3, p: 1 } } }}
      >
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <CalculateIcon sx={{ color: '#ea580c' }} />
            <Typography variant="h6" sx={{ fontWeight: 900 }}>
              {isRegisterClosedReport ? 'Tirilla Fiscal de Reporte Z' : 'Arqueo Físico & Cierre de Turno'}
            </Typography>
          </Box>
          <IconButton onClick={() => setCloseRegisterDialogOpen(false)}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>

        <DialogContent dividers>
          {isRegisterClosedReport ? (
            /* Printable Report Z (Thermal Ticket Simulation) */
            <Box sx={{ textAlign: 'center' }}>
              <Paper
                elevation={0}
                sx={{
                  p: 3,
                  maxWidth: 380,
                  mx: 'auto',
                  bgcolor: '#ffffff',
                  border: '2px dashed #334155',
                  borderRadius: 2,
                  textAlign: 'left',
                  fontFamily: 'monospace',
                  fontSize: '0.85rem',
                }}
              >
                <Box sx={{ textAlign: 'center', mb: 2 }}>
                  <Box
                    component="img"
                    src={SESAMO_TICKET_LOGO_DATA_URL}
                    alt="Sésamo Logo"
                    sx={{ width: 110, height: 'auto', mx: 'auto', mb: 1, display: 'block' }}
                  />
                  <Typography variant="subtitle1" sx={{ fontWeight: 900, fontFamily: 'monospace' }}>
                    {storeSettings?.storeName?.toUpperCase() || 'RESTAURANTE SÉSAMO'}
                  </Typography>
                  {storeSettings?.nit ? (
                    <Typography variant="caption" sx={{ display: 'block', fontFamily: 'monospace' }}>
                      NIT: {storeSettings.nit} • RÉGIMEN COMÚN
                    </Typography>
                  ) : null}
                  {storeSettings?.address ? (
                    <Typography variant="caption" sx={{ display: 'block', fontFamily: 'monospace' }}>
                      {storeSettings.address}
                    </Typography>
                  ) : null}
                  {storeSettings?.phone ? (
                    <Typography variant="caption" sx={{ display: 'block', fontFamily: 'monospace' }}>
                      Tel: {storeSettings.phone}
                    </Typography>
                  ) : null}
                  <Divider sx={{ my: 1, borderColor: '#000' }} />
                  <Typography variant="subtitle2" sx={{ fontWeight: 900, fontFamily: 'monospace' }}>
                    REPORTE Z - CIERRE DE CAJA
                  </Typography>
                  <Typography variant="caption" sx={{ display: 'block', fontFamily: 'monospace' }}>
                    Cajero: {currentRegister?.openedBy || user?.name}
                  </Typography>
                  <Typography variant="caption" sx={{ display: 'block', fontFamily: 'monospace' }}>
                    Apertura: {new Date(shiftStart).toLocaleString('es-CO')}
                  </Typography>
                  <Typography variant="caption" sx={{ display: 'block', fontFamily: 'monospace' }}>
                    Cierre: {new Date().toLocaleString('es-CO')}
                  </Typography>
                </Box>

                <Divider sx={{ my: 1, borderColor: '#000' }} />

                <Stack spacing={0.5}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>(+) Base Inicial:</span>
                    <span>${initialFloat.toLocaleString()}</span>
                  </Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>(+) Ventas Salón Efectivo:</span>
                    <span>${salonCashSales.toLocaleString()}</span>
                  </Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>(+) Domicilios Efectivo:</span>
                    <span>${deliveryCashSales.toLocaleString()}</span>
                  </Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>(+) Ingresos Manuales:</span>
                    <span>+${manualIngresos.toLocaleString()}</span>
                  </Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>(-) Gastos Caja Menor:</span>
                    <span>-${manualGastos.toLocaleString()}</span>
                  </Box>

                  <Divider sx={{ my: 0.5, borderColor: '#94a3b8' }} />

                  <Box sx={{ display: 'flex', justifyContent: 'space-between', fontWeight: 900 }}>
                    <span>(=) EFECTIVO TEÓRICO:</span>
                    <span>${expectedCashInBox.toLocaleString()}</span>
                  </Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', fontWeight: 900 }}>
                    <span>(=) EFECTIVO FÍSICO CONTADO:</span>
                    <span>${countedCash.toLocaleString()}</span>
                  </Box>

                  <Box sx={{ display: 'flex', justifyContent: 'space-between', fontWeight: 900, color: difference === 0 ? '#15803d' : '#b91c1c' }}>
                    <span>DIFERENCIA (CUADRE):</span>
                    <span>{difference >= 0 ? '+' : ''}${difference.toLocaleString()} COP</span>
                  </Box>

                  <Divider sx={{ my: 0.5, borderColor: '#94a3b8' }} />

                  <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>Ventas Datáfono/Nequi:</span>
                    <span>${cardDigitalSales.toLocaleString()}</span>
                  </Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', fontWeight: 900 }}>
                    <span>TOTAL VENTAS DEL TURNO:</span>
                    <span>${totalTurnoSales.toLocaleString()}</span>
                  </Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', pl: 1 }}>
                    <span>  • Ventas Restaurante (Cocina):</span>
                    <span>${restaurantSalesTotal.toLocaleString()}</span>
                  </Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', pl: 1 }}>
                    <span>  • Ventas Tienda / Despensa:</span>
                    <span>${storeSalesTotal.toLocaleString()}</span>
                  </Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>Total Propinas:</span>
                    <span>${totalTips.toLocaleString()}</span>
                  </Box>
                </Stack>

                <Divider sx={{ my: 1.5, borderColor: '#000' }} />

                <Box sx={{ textAlign: 'center', fontSize: '0.75rem' }}>
                  Firma Cajero: ______________________<br />
                  Firma Auditor: _____________________<br />
                  ¡Turno verificado y archivado!
                </Box>
              </Paper>

              <Box sx={{ mt: 3, display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 2 }}>
                <Button
                  variant="outlined"
                  startIcon={<PrintIcon />}
                  onClick={() => window.print()}
                  sx={{ borderRadius: 2, fontWeight: 800 }}
                >
                  Imprimir Tirilla Térmica
                </Button>
                <Button
                  variant="contained"
                  startIcon={<DownloadIcon />}
                  onClick={handleDownloadCurrentZPdf}
                  sx={{ borderRadius: 2, fontWeight: 900, bgcolor: '#0284c7', '&:hover': { bgcolor: '#0369a1' } }}
                >
                  Descargar Reporte Z (PDF)
                </Button>
                <Button
                  variant="contained"
                  color="error"
                  onClick={handleFinalizeClose}
                  sx={{ borderRadius: 2, fontWeight: 800 }}
                >
                  Confirmar y Finalizar Cierre
                </Button>
              </Box>
            </Box>
          ) : (
            /* Arqueo Form */
            <Box>
              <Paper elevation={0} sx={{ p: 2, bgcolor: '#f8fafc', borderRadius: 2.5, mb: 2.5, border: '1px solid #e2e8f0' }}>
                <Typography variant="caption" sx={{ fontWeight: 800, color: '#64748b', display: 'block', mb: 0.5 }}>
                  MODO ARQUEO FÍSICO CIEGO
                </Typography>
                <Typography variant="body2" sx={{ color: '#475569' }}>
                  Digita la cantidad de billetes y monedas que hay físicamente en la gaveta. El sistema calculará el total y contrastará con las ventas del turno.
                </Typography>
              </Paper>

              {/* Denominations Calculator */}
              {showDenomCalc && (
                <Paper elevation={0} sx={{ p: 2, mb: 2, bgcolor: '#ffffff', borderRadius: 2.5, border: '1px solid #e2e8f0' }}>
                  <Typography variant="caption" sx={{ fontWeight: 800, color: '#1e290b', display: 'block', mb: 1.5 }}>
                    💵 CONTEO DE BILLETES Y MONEDAS COLOMBIANAS:
                  </Typography>
                  <Grid container spacing={1.5}>
                    {[100000, 50000, 20000, 10000, 5000, 2000, 1000, 500, 200].map((denom) => (
                      <Grid size={{ xs: 6, sm: 4 }} key={denom}>
                        <TextField
                          size="small"
                          fullWidth
                          type="number"
                          label={`$${denom.toLocaleString()}`}
                          placeholder="0"
                          value={denomCounts[denom] || ''}
                          onChange={(e) => handleDenomChange(denom, Number(e.target.value))}
                          slotProps={{ htmlInput: { min: 0 } }}
                        />
                      </Grid>
                    ))}
                  </Grid>

                  <Box sx={{ mt: 2, p: 1.5, bgcolor: '#ecfccb', borderRadius: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 800, color: '#365314' }}>
                      Total Dinero Contado:
                    </Typography>
                    <Typography variant="h6" sx={{ fontWeight: 900, color: '#365314' }}>
                      ${countedCash.toLocaleString()} COP
                    </Typography>
                  </Box>
                </Paper>
              )}

              {/* Semáforo de Cuadre */}
              <Box
                sx={{
                  p: 2,
                  borderRadius: 2.5,
                  bgcolor: difference === 0 ? '#ecfccb' : difference > 0 ? '#e0f2fe' : '#fee2e2',
                  border: `1.5px solid ${difference === 0 ? '#84cc16' : difference > 0 ? '#38bdf8' : '#f87171'}`,
                  mb: 2,
                }}
              >
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Typography variant="caption" sx={{ fontWeight: 900, color: difference === 0 ? '#3f6212' : difference > 0 ? '#0369a1' : '#991b1b', textTransform: 'uppercase' }}>
                    Resultado del Cuadre:
                  </Typography>
                  <Typography variant="subtitle1" sx={{ fontWeight: 900, color: difference === 0 ? '#3f6212' : difference > 0 ? '#0369a1' : '#991b1b' }}>
                    {difference === 0 ? '✅ CUADRE EXACTO' : difference > 0 ? `🟢 Sobrante de +$${difference.toLocaleString()}` : `🔴 Faltante de -$${Math.abs(difference).toLocaleString()}`}
                  </Typography>
                </Box>
              </Box>

              <TextField
                fullWidth
                label="Observaciones / Justificación de Cierre"
                placeholder="Ej. Cuadre perfecto verificado con cajera entrante."
                multiline
                rows={2}
                value={closeNotes}
                onChange={(e) => setCloseNotes(e.target.value)}
              />
            </Box>
          )}
        </DialogContent>

        {!isRegisterClosedReport && (
          <DialogActions sx={{ p: 2 }}>
            <Button onClick={() => setCloseRegisterDialogOpen(false)}>Cancelar</Button>
            <Button
              variant="contained"
              color="error"
              onClick={() => setIsRegisterClosedReport(true)}
              sx={{ borderRadius: 2, fontWeight: 800 }}
            >
              Generar Tirilla Z & Proceder
            </Button>
          </DialogActions>
        )}
      </Dialog>

      {/* ═══════════════════════════════════════════════════════════ */}
      {/* DIALOG 4: HISTORICAL TICKET Z INSPECTION                    */}
      {/* ═══════════════════════════════════════════════════════════ */}
      <Dialog
        open={Boolean(selectedHistoricalZ)}
        onClose={() => setSelectedHistoricalZ(null)}
        maxWidth="xs"
        fullWidth
        slotProps={{ paper: { sx: { borderRadius: 3, p: 1 } } }}
      >
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 900 }}>
            Tirilla Z Histórica
          </Typography>
          <IconButton onClick={() => setSelectedHistoricalZ(null)}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers>
          {selectedHistoricalZ && (
            <Paper
              elevation={0}
              sx={{
                p: 2.5,
                bgcolor: '#ffffff',
                border: '1px dashed #334155',
                borderRadius: 2,
                fontFamily: 'monospace',
                fontSize: '0.8rem',
              }}
            >
              <Box sx={{ textAlign: 'center', mb: 1.5 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 900, fontFamily: 'monospace' }}>
                  {(selectedHistoricalZ.snapshot?.businessInfo?.storeName || storeSettings?.storeName || 'RESTAURANTE SÉSAMO').toUpperCase()}
                </Typography>
                {(selectedHistoricalZ.snapshot?.businessInfo?.nit || storeSettings?.nit) && (
                  <Typography variant="caption" sx={{ display: 'block', fontFamily: 'monospace' }}>
                    NIT: {selectedHistoricalZ.snapshot?.businessInfo?.nit || storeSettings?.nit}
                  </Typography>
                )}
                {(selectedHistoricalZ.snapshot?.businessInfo?.address || storeSettings?.address) && (
                  <Typography variant="caption" sx={{ display: 'block', fontFamily: 'monospace' }}>
                    {selectedHistoricalZ.snapshot?.businessInfo?.address || storeSettings?.address}
                  </Typography>
                )}
                <Typography variant="caption" sx={{ display: 'block', fontFamily: 'monospace' }}>
                  Cajero: {selectedHistoricalZ.openedBy || selectedHistoricalZ.closedBy}
                </Typography>
                <Typography variant="caption" sx={{ display: 'block', fontFamily: 'monospace' }}>
                  Fecha Cierre: {new Date(selectedHistoricalZ.closedAt).toLocaleString('es-CO')}
                </Typography>
              </Box>

              <Divider sx={{ my: 1, borderColor: '#000' }} />

              <Stack spacing={0.4}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Base Inicial:</span>
                  <span>${(selectedHistoricalZ.initialAmount || 0).toLocaleString()}</span>
                </Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Ventas Totales:</span>
                  <span>${(selectedHistoricalZ.snapshot?.totalTurnoSales || 0).toLocaleString()}</span>
                </Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Efectivo Contado:</span>
                  <span>${(selectedHistoricalZ.countedCash || 0).toLocaleString()}</span>
                </Box>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', fontWeight: 900 }}>
                  <span>Diferencia:</span>
                  <span>${(selectedHistoricalZ.snapshot?.difference || 0).toLocaleString()}</span>
                </Box>
              </Stack>

              {selectedHistoricalZ.notes && (
                <Box sx={{ mt: 1.5, p: 1, bgcolor: '#f1f5f9', borderRadius: 1 }}>
                  <span>Nota: {selectedHistoricalZ.notes}</span>
                </Box>
              )}
            </Paper>
          )}
        </DialogContent>
        <DialogActions sx={{ p: 2, gap: 1 }}>
          <Button onClick={() => setSelectedHistoricalZ(null)}>Cerrar</Button>
          <Button
            variant="outlined"
            startIcon={<PrintIcon />}
            onClick={() => window.print()}
            sx={{ borderRadius: 2, fontWeight: 800 }}
          >
            Imprimir Tirilla
          </Button>
          <Button
            variant="contained"
            startIcon={<DownloadIcon />}
            onClick={() => handleDownloadHistoricalZPdf(selectedHistoricalZ)}
            sx={{ bgcolor: '#dc2626', color: '#fff', borderRadius: 2, fontWeight: 800, '&:hover': { bgcolor: '#b91c1c' } }}
          >
            Descargar PDF Completo
          </Button>
        </DialogActions>
      </Dialog>

      {/* MODAL COBRAR EN CAJA */}
      {billingModalOpen && (
        <BillingModal
          open={billingModalOpen}
          onClose={() => {
            setBillingModalOpen(false);
            setSelectedBillingOrder(null);
            setSelectedBillingTable(null);
            loadData();
          }}
          order={selectedBillingOrder}
          table={selectedBillingTable}
          onPaymentSuccess={() => {
            // Keep billingModalOpen = true so cashier can view and print the invoice receipt
            setSnackbar({
              open: true,
              message: '¡Cuenta liquidada con éxito en Caja! Factura generada y lista para imprimir.',
              severity: 'success',
            });
            loadData();
          }}
        />
      )}

      {/* SNACKBAR NOTIFICATIONS */}
      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={() => setSnackbar({ ...snackbar, open: false })}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        <Alert
          onClose={() => setSnackbar({ ...snackbar, open: false })}
          severity={snackbar.severity}
          sx={{ fontWeight: 700, borderRadius: 2 }}
        >
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
