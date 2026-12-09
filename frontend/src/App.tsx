import { useEffect, lazy, Suspense } from 'react';
import { HashRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider, CssBaseline, Box, CircularProgress, Typography } from '@mui/material';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import theme from './theme';
import MainLayout from './layouts/MainLayout';
import { useAuthStore } from './store/authStore';
import { getApiUrl } from './services/mockApi';
import InactivityTracker from './components/InactivityTracker';

const Login = lazy(() => import('./pages/Login'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const PosScreen = lazy(() => import('./pages/PosScreen'));
const KitchenScreen = lazy(() => import('./pages/KitchenScreen'));
const TablesScreen = lazy(() => import('./pages/TablesScreen'));
const CatalogScreen = lazy(() => import('./pages/CatalogScreen'));
const InventoryScreen = lazy(() => import('./pages/InventoryScreen'));
const PurchasesScreen = lazy(() => import('./pages/PurchasesScreen'));
const CashRegisterScreen = lazy(() => import('./pages/CashRegisterScreen'));
const DeliveryScreen = lazy(() => import('./pages/DeliveryScreen'));
const StaffScreen = lazy(() => import('./pages/StaffScreen'));
const CustomersScreen = lazy(() => import('./pages/CustomersScreen'));
const RecipesScreen = lazy(() => import('./pages/RecipesScreen'));
const ReservationsScreen = lazy(() => import('./pages/ReservationsScreen'));
const AdvancedReportsScreen = lazy(() => import('./pages/AdvancedReportsScreen'));
const SettingsScreen = lazy(() => import('./pages/SettingsScreen'));
const PublicMenu = lazy(() => import('./pages/PublicMenu'));

const queryClient = new QueryClient();

function PageLoader() {
  return (
    <Box
      sx={{
        minHeight: '60vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 1.5,
      }}
    >
      <CircularProgress size={34} sx={{ color: '#65a30d' }} />
      <Typography variant="caption" sx={{ color: '#64748b', fontWeight: 700 }}>
        Cargando módulo...
      </Typography>
    </Box>
  );
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function App() {
  useEffect(() => {
    // Despertar backend en segundo plano (útil para Render Free Tier)
    try {
      const url = getApiUrl();
      fetch(url, { method: 'GET', mode: 'no-cors' }).catch(() => {});
    } catch (e) {}

    // Si alguien entra por URL directa sin hash (ej. /pos/menu o /pos/menu/), redirigir limpiamente a #/menu
    const cleanPath = window.location.pathname.replace(/\/+$/, '');
    if (cleanPath.endsWith('/menu') && !window.location.hash.includes('menu')) {
      window.location.hash = '#/menu';
    }
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <Router>
          {/* Monitor de inactividad: Cierre de sesión automático tras 20 minutos sin interacción */}
          <InactivityTracker />
          <Suspense fallback={<PageLoader />}>
            <Routes>
              {/* Redirección directa al login para usuarios y colaboradores del sistema */}
              <Route path="/" element={<Navigate to="/login" replace />} />
              
              {/* Acceso exclusivo para clientes escaneando el código QR en mesa */}
              <Route path="/menu" element={<PublicMenu />} />
              <Route path="menu" element={<PublicMenu />} />
              
              {/* Inicio de sesión para personal administrativo / empleados */}
              <Route path="/login" element={<Login />} />
              
              {/* Rutas protegidas para personal del restaurante */}
              <Route element={<ProtectedRoute><MainLayout /></ProtectedRoute>}>
                <Route path="dashboard" element={<Dashboard />} />
                <Route path="pos" element={<PosScreen />} />
                <Route path="kitchen" element={<KitchenScreen />} />
                <Route path="tables" element={<TablesScreen />} />
                <Route path="catalog" element={<CatalogScreen />} />
                <Route path="inventory" element={<InventoryScreen />} />
                <Route path="purchases" element={<PurchasesScreen />} />
                <Route path="cash-register" element={<CashRegisterScreen />} />
                <Route path="delivery" element={<DeliveryScreen />} />
                <Route path="staff" element={<StaffScreen />} />
                <Route path="customers" element={<CustomersScreen />} />
                <Route path="recipes" element={<RecipesScreen />} />
                <Route path="reservations" element={<ReservationsScreen />} />
                <Route path="reports" element={<AdvancedReportsScreen />} />
                <Route path="settings" element={<SettingsScreen />} />
              </Route>
              
              <Route path="*" element={<Navigate to="/login" replace />} />
            </Routes>
          </Suspense>
        </Router>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
