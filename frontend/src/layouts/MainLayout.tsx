import { useState, useEffect, useMemo } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import {
  Box,
  Drawer,
  AppBar,
  Toolbar,
  List,
  Typography,
  Divider,
  IconButton,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Avatar,
  Menu,
  MenuItem,
  Breadcrumbs,
  Link,
  Collapse,
  Chip,
  Button,
  Badge,
  Popover,
  Tooltip,
  Paper,
  Stack,
  LinearProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  Snackbar,
  Alert,
  CircularProgress
} from '@mui/material';
import {
  Menu as MenuIcon,
  MenuOpen as MenuOpenIcon,
  ChevronLeft as ChevronLeftIcon,
  Dashboard as DashboardIcon,
  Restaurant as RestaurantIcon,
  Receipt as ReceiptIcon,
  People as PeopleIcon,
  Inventory as InventoryIcon,
  MenuBook as MenuBookIcon,
  BarChart as BarChartIcon,
  ExpandLess,
  ExpandMore,
  Logout,
  Settings as SettingsIcon,
  LocalShipping as DeliveryIcon,
  ShoppingCart as PurchasesIcon,
  GetApp as InstallIcon,
  Notifications as NotificationsIcon,
  WarningAmber as WarningAmberIcon,
  CheckCircle as CheckCircleIcon,
  ArrowForward as ArrowForwardIcon,
  ShoppingCartCheckout as OrderMoreIcon,
  Pause as PauseIcon,
  PlayArrow as PlayArrowIcon,
  StopCircle as StopCircleIcon,
  PhoneIphone as PhoneIphoneIcon,
  LaptopMac as LaptopMacIcon,
  IosShare as IosShareIcon,
} from '@mui/icons-material';
import { useAuthStore } from '../store/authStore';
import { usePosStore } from '../store/posStore';
import { mockApi } from '../services/mockApi';
import { InventoryItem } from '../types';
import { SESAMO_LOGO_DATA_URL } from '../assets/logoBase64';
import { useBarcodeScanner } from '../utils/useBarcodeScanner';
import { isStoreProduct, getDismissedRecipeProductIds } from '../utils/productUtils';

const drawerWidth = 260;

const fullMenuItems = [
  { text: '1. Dashboard Principal', icon: <DashboardIcon />, path: '/dashboard' },
  { text: '2. Caja y Apertura de Turno', icon: <ReceiptIcon />, path: '/cash-register' },
  { 
    text: '3. Operación y Servicio', 
    icon: <RestaurantIcon />,
    children: [
      { text: 'Plano de Mesas', path: '/tables' },
      { text: 'Punto de Venta (POS)', path: '/pos' },
      { text: 'Pantalla de Cocina (KDS)', path: '/kitchen' },
      { text: 'Gestion de Domicilios', path: '/delivery' },
    ]
  },
  { 
    text: '4. Menú y Clientes', 
    icon: <MenuBookIcon />,
    children: [
      { text: 'Catálogo de Menú', path: '/catalog' },
      { text: 'Ingeniería de Recetas', path: '/recipes' },
      { text: 'Directorio de Clientes', path: '/customers' },
      { text: 'Agenda de Reservas', path: '/reservations' },
    ]
  },
  { 
    text: '5. Stock y Abastecimiento', 
    icon: <InventoryIcon />,
    children: [
      { text: 'Control de Inventario', path: '/inventory' },
      { text: 'Compras y Proveedores', path: '/purchases' },
    ]
  },
  { text: '6. Reportes y Analítica', icon: <BarChartIcon />, path: '/reports' },
  { text: '7. Personal de Equipo', icon: <PeopleIcon />, path: '/staff' },
  { text: '8. Configuración del Sistema', icon: <SettingsIcon />, path: '/settings' },
];

export default function MainLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [desktopOpen, setDesktopOpen] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('sesamo_sidebar_open');
      return saved !== null ? saved === 'true' : true;
    } catch {
      return true;
    }
  });
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    '3. Operación y Servicio': true,
    '4. Menú y Clientes': true,
    '5. Stock y Abastecimiento': true,
  });
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const [notifAnchorEl, setNotifAnchorEl] = useState<null | HTMLElement>(null);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [installPrompt, setInstallPrompt] = useState<any>(null);
  const [isAppInstalled, setIsAppInstalled] = useState(false);
  const [installModalOpen, setInstallModalOpen] = useState(false);
  
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout, updateUser } = useAuthStore();

  // Gestión de turno personal (Pausa y Finalizar)
  const [clockOutDialogOpen, setClockOutDialogOpen] = useState(false);
  const [shiftActionLoading, setShiftActionLoading] = useState(false);
  const [shiftSnackbar, setShiftSnackbar] = useState<{
    open: boolean;
    message: string;
    severity: 'success' | 'info' | 'warning' | 'error';
  }>({
    open: false,
    message: '',
    severity: 'success',
  });

  const isBreak = user?.shiftStatus === 'DESCANSO';

  const handleToggleBreak = async () => {
    if (!user?.id) return;
    setShiftActionLoading(true);
    try {
      const updated = await mockApi.staff.setBreak(user.id);
      const newStatus = updated.shiftStatus || (isBreak ? 'EN_TURNO' : 'DESCANSO');
      updateUser({ shiftStatus: newStatus });
      setShiftSnackbar({
        open: true,
        message: newStatus === 'DESCANSO'
          ? '☕ Tu turno está en PAUSA (Descanso). Recuerda reanudarlo al retomar labores.'
          : '🟢 Turno REANUDADO con éxito. ¡A dar el mejor servicio!',
        severity: newStatus === 'DESCANSO' ? 'warning' : 'success',
      });
    } catch (err: any) {
      setShiftSnackbar({
        open: true,
        message: err.message || 'Error al cambiar estado de pausa',
        severity: 'error',
      });
    } finally {
      setShiftActionLoading(false);
      handleClose();
    }
  };

  const handleConfirmClockOut = async () => {
    if (!user?.id) return;
    setShiftActionLoading(true);
    try {
      await mockApi.staff.clockOut(user.id);
      updateUser({ shiftStatus: 'FUERA_DE_TURNO' });
      setClockOutDialogOpen(false);
      handleClose();
      // Cerrar sesión del colaborador
      logout();
      navigate('/login');
    } catch (err: any) {
      setShiftSnackbar({
        open: true,
        message: err.message || 'Error al finalizar turno',
        severity: 'error',
      });
      setShiftActionLoading(false);
    }
  };

  // Load and listen to live inventory changes
  useEffect(() => {
    let isMounted = true;
    const fetchInventory = async () => {
      try {
        const data = await mockApi.inventory.getAll();
        if (isMounted) {
          setInventory(data || []);
        }
      } catch (err) {
        console.warn('Error loading inventory alerts:', err);
      }
    };

    fetchInventory();

    const handleInvChange = () => fetchInventory();
    window.addEventListener('sesamo_inventory_updated', handleInvChange);
    window.addEventListener('sesamo_orders_updated', handleInvChange);
    window.addEventListener('sesamo_purchases_updated', handleInvChange);

    return () => {
      isMounted = false;
      window.removeEventListener('sesamo_inventory_updated', handleInvChange);
      window.removeEventListener('sesamo_orders_updated', handleInvChange);
      window.removeEventListener('sesamo_purchases_updated', handleInvChange);
    };
  }, []);

  // Monitor de recetas pendientes de platillos creados en el menú
  const [pendingRecipesCount, setPendingRecipesCount] = useState<number>(0);

  useEffect(() => {
    let isMounted = true;
    const fetchPendingRecipes = async () => {
      try {
        const [prods, recs, cats] = await Promise.all([
          mockApi.products.getAll(),
          mockApi.recipes.getAll(),
          mockApi.categories.getAll(),
        ]);
        if (isMounted) {
          const catMap = new Map((cats || []).map(c => [String(c.id), c.name]));
          const configuredProductIds = new Set(
            (recs || [])
              .filter(r => r.ingredients && Array.isArray(r.ingredients) && r.ingredients.length > 0 && (r as any).difficulty !== 'PENDIENTE')
              .map(r => String(r.productId))
          );
          // Los productos de Tienda y los que tuvieron su ficha eliminada/omitida no requieren receta
          const dismissedIds = getDismissedRecipeProductIds();
          const pending = (prods || []).filter(p => {
            if (!p || p.isActive === false) return false;
            if (dismissedIds.has(String(p.id))) return false;
            const catName = catMap.get(String(p.categoryId)) || '';
            if (isStoreProduct(p, catName)) return false;
            return !configuredProductIds.has(String(p.id));
          });
          setPendingRecipesCount(pending.length);
        }
      } catch (err) {
        console.warn('Error cargando recetas pendientes:', err);
      }
    };

    fetchPendingRecipes();
    const handleUpdate = () => fetchPendingRecipes();
    window.addEventListener('sesamo_catalog_updated', handleUpdate);
    window.addEventListener('sesamo_recipes_updated', handleUpdate);

    return () => {
      isMounted = false;
      window.removeEventListener('sesamo_catalog_updated', handleUpdate);
      window.removeEventListener('sesamo_recipes_updated', handleUpdate);
    };
  }, []);

  // Compute critical and warning items
  const criticalItems = useMemo(() => {
    return inventory.filter(i => (Number(i.currentStock) || 0) <= (Number(i.minStock) || 0));
  }, [inventory]);

  const warningItems = useMemo(() => {
    return inventory.filter(i => {
      const cur = Number(i.currentStock) || 0;
      const min = Number(i.minStock) || 0;
      return cur > min && cur <= min * 1.5;
    });
  }, [inventory]);

  useEffect(() => {
    // Check if app is already running in standalone desktop mode
    if (window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone) {
      setIsAppInstalled(true);
    }

    const handler = (e: any) => {
      e.preventDefault();
      setInstallPrompt(e);
    };

    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstallClick = async () => {
    if (installPrompt) {
      installPrompt.prompt();
      const { outcome } = await installPrompt.userChoice;
      if (outcome === 'accepted') {
        setInstallPrompt(null);
        setIsAppInstalled(true);
      }
    } else {
      setInstallModalOpen(true);
    }
  };

  // Redirect role-restricted users if accessing unauthorized route
  useEffect(() => {
    if (user?.role === 'COCINA') {
      const allowedPaths = ['/kitchen', '/recipes', '/inventory', '/catalog'];
      if (!allowedPaths.includes(location.pathname)) {
        navigate('/kitchen', { replace: true });
      }
    } else if (user?.role === 'MESERO') {
      const allowedPaths = ['/tables', '/pos', '/catalog'];
      if (!allowedPaths.includes(location.pathname)) {
        navigate('/tables', { replace: true });
      }
    } else if (user?.role === 'CAJERO') {
      const allowedPaths = ['/cash-register', '/tables', '/pos', '/catalog', '/delivery', '/customers', '/staff'];
      if (!allowedPaths.includes(location.pathname)) {
        navigate('/cash-register', { replace: true });
      }
    } else if (user?.role === 'REPARTIDOR') {
      const allowedPaths = ['/delivery'];
      if (!allowedPaths.includes(location.pathname)) {
        navigate('/delivery', { replace: true });
      }
    } else if (user?.role === 'INVENTARIO') {
      const allowedPaths = ['/inventory', '/purchases', '/recipes', '/catalog'];
      if (!allowedPaths.includes(location.pathname)) {
        navigate('/inventory', { replace: true });
      }
    }
  }, [user, location.pathname, navigate]);

  // Escáner global de código de barras: desde cualquier módulo redirige automáticamente la pantalla completa al POS y agrega el producto
  const canUsePosScanner = Boolean(user) && !['COCINA', 'REPARTIDOR', 'INVENTARIO'].includes(user?.role || '');
  useBarcodeScanner({
    enabled: canUsePosScanner && location.pathname !== '/pos',
    ignoreDialogInputs: true,
    onScan: (code) => {
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      setMobileOpen(false);
      usePosStore.getState().enqueueBarcodeScan(code);
      navigate('/pos');
      setTimeout(() => {
        if (!window.location.hash.includes('/pos')) {
          window.location.hash = '#/pos';
        }
      }, 10);
    },
  });

  const getMenuItemsForRole = () => {
    if (user?.role === 'COCINA') {
      return [
        { text: 'Pantalla de Cocina (KDS)', icon: <RestaurantIcon />, path: '/kitchen' },
        { text: 'Ingeniería de Recetas', icon: <MenuBookIcon />, path: '/recipes' },
        { text: 'Control de Inventario', icon: <InventoryIcon />, path: '/inventory' },
        { text: 'Catálogo de Menú', icon: <MenuBookIcon />, path: '/catalog' },
      ];
    }
    if (user?.role === 'MESERO') {
      return [
        { text: 'Plano y Panel de Meseros', icon: <RestaurantIcon />, path: '/tables' },
        { text: 'Punto de Venta (POS)', icon: <ReceiptIcon />, path: '/pos' },
        { text: 'Catálogo de Menú', icon: <MenuBookIcon />, path: '/catalog' },
      ];
    }
    if (user?.role === 'CAJERO') {
      return [
        { text: '1. Caja & Apertura de Turno', icon: <ReceiptIcon />, path: '/cash-register' },
        { text: '2. Plano de Mesas & Cobro', icon: <RestaurantIcon />, path: '/tables' },
        { text: '3. Punto de Venta (POS)', icon: <ReceiptIcon />, path: '/pos' },
        { text: '4. Catálogo de Menú', icon: <MenuBookIcon />, path: '/catalog' },
        { text: '5. Gestión de Domicilios', icon: <RestaurantIcon />, path: '/delivery' },
        { text: '6. Directorio de Clientes', icon: <PeopleIcon />, path: '/customers' },
        { text: '7. Liquidar Repartidores', icon: <DeliveryIcon />, path: '/staff?tab=repartidores' },
      ];
    }
    if (user?.role === 'REPARTIDOR') {
      return [
        { text: 'Rutas & Domicilios Asignados', icon: <DeliveryIcon />, path: '/delivery' },
      ];
    }
    if (user?.role === 'INVENTARIO') {
      return [
        { text: '1. Control de Inventario & Kardex', icon: <InventoryIcon />, path: '/inventory' },
        { text: '2. Compras & Proveedores', icon: <PurchasesIcon />, path: '/purchases' },
        { text: '3. Ingeniería de Recetas', icon: <MenuBookIcon />, path: '/recipes' },
        { text: '4. Catálogo de Menú', icon: <MenuBookIcon />, path: '/catalog' },
      ];
    }
    return fullMenuItems;
  };

  const activeMenuItems = getMenuItemsForRole();

  const handleDrawerToggle = () => {
    setMobileOpen(!mobileOpen);
  };

  const handleDesktopDrawerToggle = () => {
    setDesktopOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('sesamo_sidebar_open', String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  // Atajo de teclado Ctrl+B para mostrar/ocultar rápidamente el menú lateral
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement)?.isContentEditable) return;
        e.preventDefault();
        handleDesktopDrawerToggle();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const currentDrawerWidth = desktopOpen ? drawerWidth : 0;

  const handleGroupClick = (group: string) => {
    setOpenGroups(prev => ({ ...prev, [group]: !prev[group] }));
  };

  const handleMenu = (event: React.MouseEvent<HTMLElement>) => {
    setAnchorEl(event.currentTarget);
  };

  const handleClose = () => {
    setAnchorEl(null);
  };

  const handleLogout = () => {
    handleClose();
    logout();
    navigate('/login');
  };

  const drawer = (
    <div>
      <Toolbar sx={{ gap: 1.2, py: 1, pr: 1, justifyContent: 'space-between' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, minWidth: 0 }}>
          <Box component="img" src={SESAMO_LOGO_DATA_URL} alt="Sésamo Alimentos" sx={{ height: 46, width: 'auto', flexShrink: 0 }} />
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="subtitle1" noWrap component="div" sx={{ fontWeight: 800, color: 'primary.main', lineHeight: 1.1 }}>
              Sésamo
            </Typography>
            <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block', fontSize: '0.7rem' }}>
              {user?.role === 'COCINA'
                ? 'Módulo de Cocina 👨‍🍳'
                : user?.role === 'MESERO'
                ? 'Servicio & Comandas 🍽️'
                : user?.role === 'CAJERO'
                ? 'Caja & Facturación 💵'
                : user?.role === 'REPARTIDOR'
                ? 'Rutas & Domicilios 🛵'
                : user?.role === 'INVENTARIO'
                ? 'Almacén & Kardex 📦'
                : 'Alimentos & POS'}
            </Typography>
          </Box>
        </Box>

        {/* Botón para esconder el navegador desde adentro */}
        <Tooltip title="Esconder navegador de módulos (Ctrl+B)" placement="right">
          <IconButton
            size="small"
            onClick={handleDesktopDrawerToggle}
            sx={{
              display: { xs: 'none', sm: 'inline-flex' },
              color: '#64748b',
              bgcolor: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '10px',
              width: 32,
              height: 32,
              '&:hover': {
                bgcolor: '#f1f5f9',
                color: '#1e290b',
                borderColor: '#cbd5e1',
              },
            }}
          >
            <ChevronLeftIcon sx={{ fontSize: 20 }} />
          </IconButton>
        </Tooltip>

        <IconButton
          size="small"
          onClick={handleDrawerToggle}
          sx={{
            display: { xs: 'inline-flex', sm: 'none' },
            color: '#64748b',
            bgcolor: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '10px',
          }}
        >
          <ChevronLeftIcon sx={{ fontSize: 20 }} />
        </IconButton>
      </Toolbar>
      <Divider />
      <List>
        {activeMenuItems.map((item) => (
          <div key={item.text}>
            {item.children ? (
              <>
                <ListItem disablePadding>
                  <ListItemButton onClick={() => handleGroupClick(item.text)}>
                    <ListItemIcon>{item.icon}</ListItemIcon>
                    <ListItemText primary={item.text} />
                    {openGroups[item.text] ? <ExpandLess /> : <ExpandMore />}
                  </ListItemButton>
                </ListItem>
                <Collapse in={openGroups[item.text]} timeout="auto" unmountOnExit>
                  <List component="div" disablePadding>
                    {item.children.map((child) => (
                      <ListItemButton
                        key={child.text}
                        sx={{ pl: 4, display: 'flex', justifyContent: 'space-between' }}
                        selected={location.pathname === child.path}
                        onClick={() => {
                          navigate(child.path);
                          setMobileOpen(false);
                        }}
                      >
                        <ListItemText primary={child.text} />
                        {child.path === '/recipes' && pendingRecipesCount > 0 && (
                          <Chip
                            label={`${pendingRecipesCount} pend.`}
                            size="small"
                            sx={{
                              height: 18,
                              fontSize: '0.62rem',
                              fontWeight: 800,
                              bgcolor: '#fef3c7',
                              color: '#b45309',
                              border: '1px solid #fcd34d'
                            }}
                          />
                        )}
                      </ListItemButton>
                    ))}
                  </List>
                </Collapse>
              </>
            ) : (
              <ListItem disablePadding>
                <ListItemButton 
                  selected={location.pathname === item.path}
                  onClick={() => {
                    navigate(item.path);
                    setMobileOpen(false);
                  }}
                >
                  <ListItemIcon>{item.icon}</ListItemIcon>
                  <ListItemText primary={item.text} />
                  {item.path === '/recipes' && pendingRecipesCount > 0 && (
                    <Chip
                      label={`${pendingRecipesCount} pend.`}
                      size="small"
                      sx={{
                        height: 18,
                        fontSize: '0.62rem',
                        fontWeight: 800,
                        bgcolor: '#fef3c7',
                        color: '#b45309',
                        border: '1px solid #fcd34d'
                      }}
                    />
                  )}
                </ListItemButton>
              </ListItem>
            )}
          </div>
        ))}
      </List>
    </div>
  );

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      <AppBar
        position="fixed"
        elevation={0}
        sx={{
          width: { xs: '100%', sm: `calc(100% - ${currentDrawerWidth}px)` },
          ml: { xs: 0, sm: `${currentDrawerWidth}px` },
          backgroundColor: 'background.paper',
          borderBottom: '1px solid',
          borderColor: 'divider',
          color: 'text.primary',
          transition: 'width 0.25s cubic-bezier(0.4, 0, 0.2, 1), margin-left 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
        }}
      >
        <Toolbar sx={{ px: { xs: 1.5, sm: 2.5 } }}>
          {/* Botón Móvil */}
          <IconButton
            color="inherit"
            aria-label="open drawer"
            edge="start"
            onClick={handleDrawerToggle}
            sx={{ mr: 1, display: { xs: 'inline-flex', sm: 'none' } }}
          >
            <MenuIcon />
          </IconButton>

          {/* Control Escritorio / Tablet para Esconder o Mostrar Módulos */}
          {desktopOpen ? (
            <Tooltip title="Esconder navegador de módulos (Ctrl+B)">
              <IconButton
                color="inherit"
                aria-label="hide modules drawer"
                onClick={handleDesktopDrawerToggle}
                sx={{
                  mr: 1.5,
                  display: { xs: 'none', sm: 'inline-flex' },
                  width: 36,
                  height: 36,
                  borderRadius: '10px',
                  border: '1px solid #e2e8f0',
                  bgcolor: '#f8fafc',
                  color: '#475569',
                  transition: 'all 0.2s',
                  '&:hover': {
                    bgcolor: '#f1f5f9',
                    color: '#1e290b',
                    borderColor: '#cbd5e1',
                  },
                }}
              >
                <MenuOpenIcon sx={{ fontSize: 20 }} />
              </IconButton>
            </Tooltip>
          ) : (
            <Box sx={{ display: { xs: 'none', sm: 'flex' }, alignItems: 'center', gap: 1.2, mr: 2 }}>
              <Box
                component="img"
                src={SESAMO_LOGO_DATA_URL}
                alt="Sésamo"
                sx={{ height: 34, width: 'auto', cursor: 'pointer' }}
                onClick={handleDesktopDrawerToggle}
              />
              <Tooltip title="Mostrar navegador de módulos (Ctrl+B)">
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<MenuIcon sx={{ fontSize: 18 }} />}
                  onClick={handleDesktopDrawerToggle}
                  sx={{
                    borderRadius: '10px',
                    textTransform: 'none',
                    fontWeight: 800,
                    fontSize: '0.78rem',
                    px: 1.4,
                    py: 0.5,
                    color: '#1e290b',
                    bgcolor: '#f8fafc',
                    borderColor: '#cbd5e1',
                    '&:hover': {
                      bgcolor: '#ecfccb',
                      borderColor: '#84cc16',
                      color: '#1e290b',
                    },
                  }}
                >
                  Módulos
                </Button>
              </Tooltip>
            </Box>
          )}
          
          <Box sx={{ flexGrow: 1, display: 'flex', alignItems: 'center', gap: 1.5, overflow: 'hidden' }}>
            {/* Desktop Breadcrumbs */}
            <Breadcrumbs aria-label="breadcrumb" sx={{ display: { xs: 'none', sm: 'flex' } }}>
              <Link underline="hover" color="inherit" href="/">
                Sesamo
              </Link>
              <Typography color="text.primary">
                {location.pathname.replace(/^\//, '').split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') || 'Panel'}
              </Typography>
            </Breadcrumbs>

            {/* Mobile Page Title */}
            <Typography
              variant="subtitle1"
              sx={{
                fontWeight: 800,
                color: 'text.primary',
                display: { xs: 'block', sm: 'none' },
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                maxWidth: 180
              }}
            >
              {location.pathname.replace(/^\//, '').split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') || 'Sésamo'}
            </Typography>

            {user?.role === 'COCINA' && (
              <Chip
                label="👨‍🍳 Cocina"
                size="small"
                sx={{ display: { xs: 'none', md: 'inline-flex' }, bgcolor: 'rgba(234, 88, 12, 0.12)', color: '#ea580c', fontWeight: 800, border: '1px solid #ea580c' }}
              />
            )}
            {user?.role === 'MESERO' && (
              <Chip
                label="🛎️ Mesero"
                size="small"
                sx={{ display: { xs: 'none', md: 'inline-flex' }, bgcolor: 'rgba(101, 163, 13, 0.12)', color: '#65a30d', fontWeight: 800, border: '1px solid #65a30d' }}
              />
            )}
            {user?.role === 'CAJERO' && (
              <Chip
                label="💵 Caja"
                size="small"
                sx={{ display: { xs: 'none', md: 'inline-flex' }, bgcolor: 'rgba(2, 132, 199, 0.12)', color: '#0284c7', fontWeight: 800, border: '1px solid #0284c7' }}
              />
            )}
            {user?.role === 'REPARTIDOR' && (
              <Chip
                label="🛵 Repartidor"
                size="small"
                sx={{ display: { xs: 'none', md: 'inline-flex' }, bgcolor: 'rgba(217, 119, 6, 0.12)', color: '#d97706', fontWeight: 800, border: '1px solid #d97706' }}
              />
            )}
            {user?.role === 'INVENTARIO' && (
              <Chip
                label="📦 Almacén"
                size="small"
                sx={{ display: { xs: 'none', md: 'inline-flex' }, bgcolor: 'rgba(124, 58, 237, 0.12)', color: '#7c3aed', fontWeight: 800, border: '1px solid #7c3aed' }}
              />
            )}
            {user?.role === 'GERENTE' && (
              <Chip
                label="💼 Gerencia"
                size="small"
                sx={{ display: { xs: 'none', md: 'inline-flex' }, bgcolor: 'rgba(79, 70, 229, 0.12)', color: '#4f46e5', fontWeight: 800, border: '1px solid #4f46e5' }}
              />
            )}

            {pendingRecipesCount > 0 && (
              <Tooltip title={`Tienes ${pendingRecipesCount} platillo(s) en menú con receta pendiente de configurar. Haz clic para ir al Gestor de Recetas.`}>
                <Chip
                  icon={<MenuBookIcon sx={{ fontSize: '15px !important', color: '#b45309 !important' }} />}
                  label={`${pendingRecipesCount} Receta(s) Pend.`}
                  size="small"
                  onClick={() => navigate('/recipes')}
                  clickable
                  sx={{
                    display: { xs: 'none', sm: 'inline-flex' },
                    bgcolor: '#fffbeb',
                    color: '#b45309',
                    fontWeight: 800,
                    fontSize: '0.72rem',
                    border: '1px solid #fde68a',
                    cursor: 'pointer',
                    '&:hover': { bgcolor: '#fef3c7' }
                  }}
                />
              </Tooltip>
            )}
          </Box>

          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            {/* Control de Turno Personal (Pausar y Finalizar) */}
            {user && (
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: { xs: 0.5, sm: 1 },
                  p: 0.5,
                  pl: { xs: 1, sm: 1.5 },
                  pr: { xs: 0.6, sm: 0.8 },
                  borderRadius: '14px',
                  bgcolor: isBreak ? '#fff7ed' : '#f0fdf4',
                  border: isBreak ? '1px solid #fdba74' : '1px solid #bbf7d0',
                }}
              >
                {/* Indicador de estado */}
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.8 }}>
                  <Box
                    sx={{
                      width: 9,
                      height: 9,
                      borderRadius: '50%',
                      bgcolor: isBreak ? '#f97316' : '#22c55e',
                      boxShadow: isBreak ? '0 0 0 2px #ffedd5' : '0 0 0 2px #dcfce7',
                    }}
                  />
                  <Typography
                    variant="caption"
                    sx={{
                      fontWeight: 800,
                      color: isBreak ? '#c2410c' : '#15803d',
                      fontSize: '0.75rem',
                      display: { xs: 'none', md: 'inline' },
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {isBreak ? 'En Pausa' : 'En Turno'}
                  </Typography>
                </Box>

                {/* Botón Pausar / Reanudar */}
                <Tooltip title={isBreak ? 'Reanudar tu turno de trabajo' : 'Pausar turno para descanso / break'}>
                  <span>
                    <Button
                      size="small"
                      variant="outlined"
                      disabled={shiftActionLoading}
                      startIcon={isBreak ? <PlayArrowIcon sx={{ fontSize: 16 }} /> : <PauseIcon sx={{ fontSize: 16 }} />}
                      onClick={handleToggleBreak}
                      sx={{
                        fontSize: '0.72rem',
                        fontWeight: 800,
                        textTransform: 'none',
                        py: 0.3,
                        px: { xs: 0.8, sm: 1 },
                        borderRadius: '8px',
                        color: isBreak ? '#15803d' : '#ea580c',
                        borderColor: isBreak ? '#86efac' : '#fdba74',
                        bgcolor: isBreak ? '#f0fdf4' : '#fff7ed',
                        minWidth: { xs: 'auto', sm: 64 },
                        '&:hover': {
                          bgcolor: isBreak ? '#dcfce7' : '#ffedd5',
                          borderColor: isBreak ? '#22c55e' : '#f97316',
                        }
                      }}
                    >
                      {isBreak ? 'Reanudar' : 'Pausar'}
                    </Button>
                  </span>
                </Tooltip>

                {/* Botón Finalizar Turno */}
                <Tooltip title="Finalizar tu turno de trabajo de hoy">
                  <span>
                    <Button
                      size="small"
                      variant="contained"
                      disabled={shiftActionLoading}
                      startIcon={<StopCircleIcon sx={{ fontSize: 16 }} />}
                      onClick={() => setClockOutDialogOpen(true)}
                      sx={{
                        fontSize: '0.72rem',
                        fontWeight: 800,
                        textTransform: 'none',
                        py: 0.3,
                        px: { xs: 0.8, sm: 1 },
                        borderRadius: '8px',
                        color: '#ffffff',
                        bgcolor: '#dc2626',
                        minWidth: { xs: 'auto', sm: 64 },
                        '&:hover': { bgcolor: '#b91c1c' }
                      }}
                    >
                      Finalizar
                    </Button>
                  </span>
                </Tooltip>
              </Box>
            )}

            {!isAppInstalled && (
              <Button
                variant="outlined"
                size="small"
                startIcon={<InstallIcon sx={{ fontSize: 17 }} />}
                onClick={handleInstallClick}
                sx={{
                  borderRadius: 2,
                  fontWeight: 800,
                  textTransform: 'none',
                  fontSize: '0.78rem',
                  color: '#4d7c0f',
                  borderColor: '#bef264',
                  bgcolor: 'rgba(132, 204, 22, 0.1)',
                  px: 1.5,
                  py: 0.6,
                  display: { xs: 'none', md: 'inline-flex' },
                  '&:hover': {
                    bgcolor: 'rgba(132, 204, 22, 0.2)',
                    borderColor: '#84cc16',
                  }
                }}
              >
                Instalar App en PC
              </Button>
            )}

            {/* Campanita de Notificaciones de Inventario y Alertas */}
            <Tooltip title={criticalItems.length > 0 ? `${criticalItems.length} insumos en nivel crítico` : 'Alertas de inventario'}>
              <IconButton
                size="medium"
                aria-label="alertas de inventario"
                onClick={(e) => setNotifAnchorEl(e.currentTarget)}
                sx={{
                  color: criticalItems.length > 0 ? '#dc2626' : '#64748b',
                  bgcolor: criticalItems.length > 0 ? '#fee2e2' : 'transparent',
                  border: criticalItems.length > 0 ? '1px solid #fca5a5' : '1px solid transparent',
                  '&:hover': {
                    bgcolor: criticalItems.length > 0 ? '#fecaca' : 'rgba(0,0,0,0.05)',
                  },
                  transition: 'all 0.2s',
                  width: 38,
                  height: 38,
                }}
              >
                <Badge
                  badgeContent={criticalItems.length}
                  color="error"
                  overlap="circular"
                  sx={{
                    '& .MuiBadge-badge': {
                      fontWeight: 900,
                      fontSize: '0.7rem',
                      height: 18,
                      minWidth: 18,
                      bgcolor: '#dc2626',
                      color: '#ffffff',
                    }
                  }}
                >
                  <NotificationsIcon sx={{ fontSize: 21 }} />
                </Badge>
              </IconButton>
            </Tooltip>

            {/* Popover de Alertas de Inventario */}
            <Popover
              open={Boolean(notifAnchorEl)}
              anchorEl={notifAnchorEl}
              onClose={() => setNotifAnchorEl(null)}
              anchorOrigin={{
                vertical: 'bottom',
                horizontal: 'right',
              }}
              transformOrigin={{
                vertical: 'top',
                horizontal: 'right',
              }}
              slotProps={{
                paper: {
                  sx: {
                    width: { xs: '92vw', sm: 380 },
                    maxWidth: 400,
                    borderRadius: '16px',
                    boxShadow: '0 16px 40px rgba(0,0,0,0.18)',
                    overflow: 'hidden',
                    border: '1px solid #e2e8f0',
                    mt: 1.5,
                  }
                }
              }}
            >
              {/* Encabezado */}
              <Box sx={{ p: 2, bgcolor: criticalItems.length > 0 ? '#fef2f2' : '#f0fdf4', borderBottom: '1px solid #e2e8f0' }}>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                    {criticalItems.length > 0 ? (
                      <Avatar sx={{ bgcolor: '#fee2e2', color: '#dc2626', width: 34, height: 34 }}>
                        <WarningAmberIcon sx={{ fontSize: 20 }} />
                      </Avatar>
                    ) : (
                      <Avatar sx={{ bgcolor: '#dcfce7', color: '#16a34a', width: 34, height: 34 }}>
                        <CheckCircleIcon sx={{ fontSize: 20 }} />
                      </Avatar>
                    )}
                    <Box>
                      <Typography variant="subtitle2" sx={{ fontWeight: 900, color: '#1e290b' }}>
                        Alertas de Inventario
                      </Typography>
                      <Typography variant="caption" sx={{ color: '#64748b', fontWeight: 600 }}>
                        {criticalItems.length > 0
                          ? `${criticalItems.length} insumos bajo stock mínimo`
                          : 'Insumos en niveles óptimos'}
                      </Typography>
                    </Box>
                  </Box>

                  {criticalItems.length > 0 && (
                    <Chip
                      label={`${criticalItems.length} Críticos`}
                      size="small"
                      sx={{ bgcolor: '#dc2626', color: '#ffffff', fontWeight: 900, fontSize: '0.68rem', height: 22 }}
                    />
                  )}
                </Box>
              </Box>

              {/* Lista scrollable de insumos */}
              <Box sx={{ maxHeight: 340, overflowY: 'auto', p: 1.5 }}>
                {criticalItems.length === 0 && warningItems.length === 0 ? (
                  <Box sx={{ py: 4, textAlign: 'center', px: 2 }}>
                    <CheckCircleIcon sx={{ fontSize: 42, color: '#16a34a', mb: 1, opacity: 0.8 }} />
                    <Typography variant="subtitle2" sx={{ fontWeight: 800, color: '#1e290b' }}>
                      ¡Cocina y bodega al día!
                    </Typography>
                    <Typography variant="caption" sx={{ color: '#64748b' }}>
                      No hay insumos agotados ni bajo el stock de seguridad.
                    </Typography>
                  </Box>
                ) : (
                  <Stack spacing={1.2}>
                    {criticalItems.map((item) => {
                      const min = Number(item.minStock) || 0;
                      const cur = Number(item.currentStock) || 0;
                      const max = Number(item.maxStock) || Math.max(min * 4, 30);
                      const percent = Math.min(100, Math.round((cur / (max || 1)) * 100));

                      return (
                        <Paper
                          key={item.id}
                          elevation={0}
                          sx={{
                            p: 1.5,
                            borderRadius: '12px',
                            border: '1px solid #fecaca',
                            bgcolor: '#fff5f5',
                            transition: 'all 0.2s',
                            '&:hover': { bgcolor: '#fee2e2' }
                          }}
                        >
                          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 0.5 }}>
                            <Box sx={{ pr: 1 }}>
                              <Typography variant="body2" sx={{ fontWeight: 900, color: '#991b1b', lineHeight: 1.2 }}>
                                {item.name}
                              </Typography>
                              <Typography variant="caption" sx={{ color: '#b91c1c', fontWeight: 600 }}>
                                {item.category || 'Insumo'}
                              </Typography>
                            </Box>
                            <Chip
                              label="Agotado"
                              size="small"
                              sx={{
                                bgcolor: '#fee2e2',
                                color: '#b91c1c',
                                fontWeight: 900,
                                fontSize: '0.66rem',
                                height: 20,
                                border: '1px solid #fca5a5'
                              }}
                            />
                          </Box>

                          <Box sx={{ mt: 1 }}>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.4 }}>
                              <Typography variant="caption" sx={{ fontWeight: 800, color: '#7f1d1d' }}>
                                Stock: {cur} {item.unit}
                              </Typography>
                              <Typography variant="caption" sx={{ color: '#991b1b', fontWeight: 600 }}>
                                Mínimo: {min} {item.unit}
                              </Typography>
                            </Box>
                            <LinearProgress
                              variant="determinate"
                              value={percent}
                              sx={{
                                height: 5,
                                borderRadius: 3,
                                bgcolor: '#fecaca',
                                '& .MuiLinearProgress-bar': { bgcolor: '#dc2626' }
                              }}
                            />
                          </Box>
                        </Paper>
                      );
                    })}

                    {warningItems.slice(0, 3).map((item) => {
                      const min = Number(item.minStock) || 0;
                      const cur = Number(item.currentStock) || 0;

                      return (
                        <Paper
                          key={item.id}
                          elevation={0}
                          sx={{
                            p: 1.5,
                            borderRadius: '12px',
                            border: '1px solid #fef08a',
                            bgcolor: '#fefce8',
                          }}
                        >
                          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                            <Box>
                              <Typography variant="body2" sx={{ fontWeight: 800, color: '#854d0e', lineHeight: 1.2 }}>
                                {item.name}
                              </Typography>
                              <Typography variant="caption" sx={{ color: '#a16207', fontWeight: 600 }}>
                                {item.category || 'Insumo'} • Quedan: {cur} {item.unit} (Mín: {min})
                              </Typography>
                            </Box>
                            <Chip
                              label="Por agotarse"
                              size="small"
                              sx={{
                                bgcolor: '#fef08a',
                                color: '#854d0e',
                                fontWeight: 800,
                                fontSize: '0.66rem',
                                height: 20,
                              }}
                            />
                          </Box>
                        </Paper>
                      );
                    })}
                  </Stack>
                )}
              </Box>

              {/* Botones de acción */}
              <Divider />
              <Box sx={{ p: 1.5, bgcolor: '#f8fafc', display: 'flex', gap: 1 }}>
                {criticalItems.length > 0 && (
                  <Button
                    variant="contained"
                    fullWidth
                    size="small"
                    startIcon={<OrderMoreIcon sx={{ fontSize: 16 }} />}
                    onClick={() => {
                      setNotifAnchorEl(null);
                      const itemsToOrder = criticalItems.map((item) => ({
                        itemId: item.id,
                        quantity: Math.max(5, (Number(item.maxStock) || 20) - (Number(item.currentStock) || 0)),
                        unitCost: item.unitCost || 10000,
                      }));
                      sessionStorage.setItem('sesamo_suggested_po_items', JSON.stringify(itemsToOrder));
                      navigate('/purchases');
                    }}
                    sx={{
                      bgcolor: '#ea580c',
                      color: '#ffffff',
                      fontWeight: 800,
                      borderRadius: '10px',
                      textTransform: 'none',
                      fontSize: '0.78rem',
                      '&:hover': { bgcolor: '#c2410c' }
                    }}
                  >
                    Pedir Insumos
                  </Button>
                )}
                <Button
                  variant="outlined"
                  fullWidth
                  size="small"
                  endIcon={<ArrowForwardIcon sx={{ fontSize: 16 }} />}
                  onClick={() => {
                    setNotifAnchorEl(null);
                    navigate('/inventory');
                  }}
                  sx={{
                    color: '#1e290b',
                    borderColor: '#cbd5e1',
                    fontWeight: 800,
                    borderRadius: '10px',
                    textTransform: 'none',
                    fontSize: '0.78rem',
                    '&:hover': { bgcolor: '#f1f5f9', borderColor: '#94a3b8' }
                  }}
                >
                  Ver Inventario
                </Button>
              </Box>
            </Popover>

            <div>
              <IconButton
                size="large"
                aria-label="account of current user"
                aria-controls="menu-appbar"
                aria-haspopup="true"
                onClick={handleMenu}
                color="inherit"
              >
                <Avatar sx={{ bgcolor: user?.role === 'COCINA' ? '#ea580c' : user?.role === 'MESERO' ? '#65a30d' : 'secondary.main', width: 32, height: 32 }}>
                  {user?.name?.charAt(0) || 'U'}
                </Avatar>
              </IconButton>
              <Menu
                id="menu-appbar"
                anchorEl={anchorEl}
                anchorOrigin={{
                  vertical: 'bottom',
                  horizontal: 'right',
                }}
                keepMounted
                transformOrigin={{
                  vertical: 'top',
                  horizontal: 'right',
                }}
                open={Boolean(anchorEl)}
                onClose={handleClose}
              >
                <MenuItem disabled>
                  <Typography variant="body2">{user?.name} ({user?.role})</Typography>
                </MenuItem>
                
                {/* Control de Turno Personal en el Menú */}
                <Box sx={{ px: 2, py: 1.2, bgcolor: isBreak ? '#fff7ed' : '#f0fdf4', borderTop: '1px solid #e2e8f0', borderBottom: '1px solid #e2e8f0', minWidth: 230 }}>
                  <Typography variant="caption" sx={{ color: '#64748b', fontWeight: 800, textTransform: 'uppercase', letterSpacing: 0.5, display: 'block' }}>
                    Mi Turno Actual
                  </Typography>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, my: 0.6 }}>
                    <Box
                      sx={{
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        bgcolor: isBreak ? '#f97316' : '#22c55e',
                      }}
                    />
                    <Typography variant="body2" sx={{ fontWeight: 800, color: isBreak ? '#c2410c' : '#15803d' }}>
                      {isBreak ? 'Turno en Pausa (Descanso)' : 'Laborando en Turno'}
                    </Typography>
                  </Box>
                  <Box sx={{ display: 'flex', gap: 1, mt: 1 }}>
                    <Button
                      size="small"
                      variant="outlined"
                      fullWidth
                      disabled={shiftActionLoading}
                      startIcon={isBreak ? <PlayArrowIcon sx={{ fontSize: 15 }} /> : <PauseIcon sx={{ fontSize: 15 }} />}
                      onClick={handleToggleBreak}
                      sx={{
                        fontSize: '0.72rem',
                        fontWeight: 800,
                        textTransform: 'none',
                        borderRadius: '8px',
                        color: isBreak ? '#15803d' : '#ea580c',
                        borderColor: isBreak ? '#86efac' : '#fdba74',
                        bgcolor: '#ffffff',
                      }}
                    >
                      {isBreak ? 'Reanudar' : 'Pausar'}
                    </Button>
                    <Button
                      size="small"
                      variant="contained"
                      fullWidth
                      disabled={shiftActionLoading}
                      startIcon={<StopCircleIcon sx={{ fontSize: 15 }} />}
                      onClick={() => {
                        handleClose();
                        setClockOutDialogOpen(true);
                      }}
                      sx={{
                        fontSize: '0.72rem',
                        fontWeight: 800,
                        textTransform: 'none',
                        borderRadius: '8px',
                        bgcolor: '#dc2626',
                        '&:hover': { bgcolor: '#b91c1c' }
                      }}
                    >
                      Finalizar
                    </Button>
                  </Box>
                </Box>
                {!isAppInstalled && (
                  <MenuItem onClick={() => { handleClose(); handleInstallClick(); }}>
                    <ListItemIcon>
                      <InstallIcon fontSize="small" sx={{ color: '#4d7c0f' }} />
                    </ListItemIcon>
                    <Typography variant="body2" sx={{ fontWeight: 700, color: '#4d7c0f' }}>
                      Instalar en PC (Chrome)
                    </Typography>
                  </MenuItem>
                )}
                <Divider />
                <MenuItem onClick={handleLogout}>
                  <ListItemIcon>
                    <Logout fontSize="small" />
                  </ListItemIcon>
                  Cerrar Sesión
                </MenuItem>
              </Menu>
            </div>
          </Box>
        </Toolbar>
      </AppBar>
      <Box
        component="nav"
        sx={{
          width: { sm: currentDrawerWidth },
          flexShrink: { sm: 0 },
          transition: 'width 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
        }}
        aria-label="navegador de módulos"
      >
        <Drawer
          variant="temporary"
          open={mobileOpen}
          onClose={handleDrawerToggle}
          ModalProps={{
            keepMounted: true, // Better open performance on mobile.
          }}
          sx={{
            display: { xs: 'block', sm: 'none' },
            '& .MuiDrawer-paper': { boxSizing: 'border-box', width: drawerWidth },
          }}
        >
          {drawer}
        </Drawer>
        <Drawer
          variant="persistent"
          sx={{
            display: { xs: 'none', sm: 'block' },
            '& .MuiDrawer-paper': {
              boxSizing: 'border-box',
              width: drawerWidth,
              borderRight: '1px solid',
              borderColor: 'divider',
              transition: 'transform 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
            },
          }}
          open={desktopOpen}
        >
          {drawer}
        </Drawer>
      </Box>
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          p: { xs: 1.5, sm: 2, md: 3 },
          width: { xs: '100%', sm: `calc(100% - ${currentDrawerWidth}px)` },
          maxWidth: '100%',
          overflowX: 'hidden',
          mt: { xs: 7, sm: 8 },
          transition: 'width 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
        }}
      >
        <Outlet />
      </Box>

      {/* Diálogo de Confirmación para Finalizar Turno */}
      <Dialog
        open={clockOutDialogOpen}
        onClose={() => !shiftActionLoading && setClockOutDialogOpen(false)}
        maxWidth="xs"
        fullWidth
        slotProps={{
          paper: {
            sx: { borderRadius: '20px', p: 1 }
          }
        }}
      >
        <DialogTitle sx={{ fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 1.2 }}>
          <Box sx={{ width: 40, height: 40, borderRadius: '12px', bgcolor: '#fee2e2', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#dc2626' }}>
            <StopCircleIcon />
          </Box>
          Finalizar Turno de Trabajo
        </DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ color: '#475569', fontSize: '0.92rem', mb: 1 }}>
            Hola <b>{user?.name}</b>, ¿estás seguro de que deseas finalizar tu turno de trabajo de hoy?
          </DialogContentText>
          <Box sx={{ p: 1.5, bgcolor: '#f8fafc', borderRadius: '12px', border: '1px solid #e2e8f0', mt: 1 }}>
            <Typography variant="caption" sx={{ color: '#64748b', display: 'block', fontWeight: 600 }}>
              ⏱️ <b>Hora de salida:</b> {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </Typography>
            <Typography variant="caption" sx={{ color: '#64748b', display: 'block', fontWeight: 600, mt: 0.5 }}>
              🔒 <b>Cierre de sesión:</b> Tu salida quedará registrada en el sistema y se cerrará tu sesión de manera segura.
            </Typography>
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2, gap: 1 }}>
          <Button
            variant="outlined"
            onClick={() => setClockOutDialogOpen(false)}
            disabled={shiftActionLoading}
            sx={{ borderRadius: '10px', textTransform: 'none', fontWeight: 700, color: '#64748b', borderColor: '#cbd5e1' }}
          >
            Continuar en Turno
          </Button>
          <Button
            variant="contained"
            color="error"
            onClick={handleConfirmClockOut}
            disabled={shiftActionLoading}
            startIcon={shiftActionLoading ? <CircularProgress size={16} color="inherit" /> : <StopCircleIcon />}
            sx={{ borderRadius: '10px', textTransform: 'none', fontWeight: 800, bgcolor: '#dc2626', '&:hover': { bgcolor: '#b91c1c' } }}
          >
            {shiftActionLoading ? 'Finalizando...' : 'Sí, Finalizar mi Turno'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Modal Guía de Instalación para iPhone, Mac y Escritorio */}
      <Dialog
        open={installModalOpen}
        onClose={() => setInstallModalOpen(false)}
        maxWidth="sm"
        fullWidth
        slotProps={{
          paper: {
            sx: {
              borderRadius: '20px',
              p: 1,
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            }
          }
        }}
      >
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1.5, pb: 1 }}>
          <Avatar sx={{ bgcolor: '#ecfccb', color: '#4d7c0f' }}>
            <InstallIcon />
          </Avatar>
          <Box>
            <Typography variant="h6" sx={{ fontWeight: 800, color: '#1e290b' }}>
              Instalar Sésamo POS como Aplicación
            </Typography>
            <Typography variant="caption" sx={{ color: '#64748b' }}>
              Acceso directo rápido a pantalla completa sin barra de navegación
            </Typography>
          </Box>
        </DialogTitle>
        <DialogContent dividers sx={{ py: 2.5 }}>
          <Stack spacing={2.5}>
            {/* Opción 1: iPhone / iPad */}
            <Paper elevation={0} sx={{ p: 2, borderRadius: '14px', border: '1.5px solid #e2e8f0', bgcolor: '#f8fafc' }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.2, mb: 1 }}>
                <PhoneIphoneIcon sx={{ color: '#0284c7' }} />
                <Typography variant="subtitle2" sx={{ fontWeight: 800, color: '#0f172a' }}>
                  En iPhone / iPad (Safari)
                </Typography>
                <Chip size="small" label="iOS" sx={{ height: 20, fontSize: '0.7rem', fontWeight: 700, bgcolor: '#e0f2fe', color: '#0369a1' }} />
              </Box>
              <Typography variant="body2" sx={{ color: '#475569', fontSize: '0.85rem', lineHeight: 1.6 }}>
                1. Abre <b>https://sesamo.com.co/pos/</b> en <b>Safari</b>.<br />
                2. Toca el botón <b>Compartir</b> en la barra inferior (el ícono de un cuadrado con una flecha hacia arriba <IosShareIcon sx={{ fontSize: 14, verticalAlign: 'middle', color: '#0284c7' }} />).<br />
                3. Desliza hacia abajo en el menú y toca <b>"Agregar al inicio"</b> (o <i>"Añadir a pantalla de inicio"</i>).<br />
                4. Pulsa <b>"Agregar"</b> arriba a la derecha.<br />
                <b>¡Listo!</b> Se añadirá el ícono de Sésamo a tu pantalla y abrirá como app completa.
              </Typography>
            </Paper>

            {/* Opción 2: Mac Safari */}
            <Paper elevation={0} sx={{ p: 2, borderRadius: '14px', border: '1.5px solid #e2e8f0', bgcolor: '#f8fafc' }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.2, mb: 1 }}>
                <LaptopMacIcon sx={{ color: '#65a30d' }} />
                <Typography variant="subtitle2" sx={{ fontWeight: 800, color: '#0f172a' }}>
                  En Mac (Safari en macOS Sonoma o posterior)
                </Typography>
                <Chip size="small" label="Mac App" sx={{ height: 20, fontSize: '0.7rem', fontWeight: 700, bgcolor: '#ecfccb', color: '#365314' }} />
              </Box>
              <Typography variant="body2" sx={{ color: '#475569', fontSize: '0.85rem', lineHeight: 1.6 }}>
                1. Abre el sistema en <b>Safari</b> en tu Mac.<br />
                2. En la barra de menús superior de tu Mac, haz clic en <b>Archivo (File)</b>.<br />
                3. Selecciona <b>"Agregar al Dock..." (Add to Dock...)</b>.<br />
                4. Confirma haciendo clic en <b>"Agregar"</b>.<br />
                <b>¡Listo!</b> Quedará en tu Dock y abrirá en su propia ventana sin barras de navegador.
              </Typography>
            </Paper>

            {/* Opción 3: Mac o PC con Chrome / Edge */}
            <Paper elevation={0} sx={{ p: 2, borderRadius: '14px', border: '1.5px solid #e2e8f0', bgcolor: '#f8fafc' }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.2, mb: 1 }}>
                <DashboardIcon sx={{ color: '#ea580c' }} />
                <Typography variant="subtitle2" sx={{ fontWeight: 800, color: '#0f172a' }}>
                  En Mac / PC (Google Chrome o Microsoft Edge)
                </Typography>
                <Chip size="small" label="Chrome / Edge" sx={{ height: 20, fontSize: '0.7rem', fontWeight: 700, bgcolor: '#ffedd5', color: '#c2410c' }} />
              </Box>
              <Typography variant="body2" sx={{ color: '#475569', fontSize: '0.85rem', lineHeight: 1.6 }}>
                1. Mira la barra de direcciones arriba a la derecha.<br />
                2. Haz clic en el ícono de pantalla con una flecha hacia abajo (<b>"Instalar Sésamo POS"</b>).<br />
                3. O abre el menú de tres puntos (⋮) &gt; <b>"Guardar y compartir"</b> &gt; <b>"Instalar Sésamo POS"</b>.
              </Typography>
            </Paper>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button
            variant="contained"
            onClick={() => setInstallModalOpen(false)}
            sx={{
              borderRadius: '10px',
              textTransform: 'none',
              fontWeight: 800,
              bgcolor: '#1e290b',
              color: '#ffffff',
              '&:hover': { bgcolor: '#2e3e14' },
              px: 3,
            }}
          >
            Entendido
          </Button>
        </DialogActions>
      </Dialog>

      {/* Notificaciones Snackbar de Estado de Turno */}
      <Snackbar
        open={shiftSnackbar.open}
        autoHideDuration={4000}
        onClose={() => setShiftSnackbar(prev => ({ ...prev, open: false }))}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert
          onClose={() => setShiftSnackbar(prev => ({ ...prev, open: false }))}
          severity={shiftSnackbar.severity}
          variant="filled"
          sx={{ borderRadius: '12px', fontWeight: 700, boxShadow: '0 8px 24px rgba(0,0,0,0.2)' }}
        >
          {shiftSnackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
