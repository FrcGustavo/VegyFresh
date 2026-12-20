import {
  Box,
  useMediaQuery,
  useTheme,
  Drawer,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Toolbar,
  Divider,
  Typography,
} from "@mui/material";
import {
  ShoppingCart,
  Inventory,
  People,
  LocalShipping,
  AdminPanelSettings,
  LocalOffer,
  ReceiptLong,
  Settings,
  Warehouse,
  Store,
} from "@mui/icons-material";
import { useEffect } from "react";
import { useNavigate, useLocation } from "@tanstack/react-router";
import { useAuth } from "@/auth/useAuth";
import {
  canAccessUsersResource,
  canAccessOrganizationResource,
} from "@/domain/auth/authorization";

const drawerWidth = 260;

const menuItems = [
  { text: "Pedidos", icon: <ShoppingCart />, path: "/orders" },
  { text: "Productos", icon: <Inventory />, path: "/products" },
  { text: "Listas de Precios", icon: <LocalOffer />, path: "/price-lists" },
  { text: "Clientes", icon: <People />, path: "/clients" },
  { text: "Proveedores", icon: <LocalShipping />, path: "/suppliers" },
  { text: "Compras", icon: <ReceiptLong />, path: "/purchases" },
  { text: "Inventario", icon: <Warehouse />, path: "/inventory" },
  {
    text: "Usuarios y Roles",
    icon: <AdminPanelSettings />,
    path: "/users",
    canAccess: canAccessUsersResource,
  },
  {
    text: "Organización",
    icon: <Store />,
    path: "/organization",
    canAccess: canAccessOrganizationResource,
  },
  { text: "Configuración", icon: <Settings />, path: "/settings" },
];

export default function Sidebar({ mobileOpen, onClose }: { mobileOpen: boolean; onClose: () => void }) {
  const theme = useTheme();
  const desktop = useMediaQuery(theme.breakpoints.up("md"));
  useEffect(() => {
    if (desktop && mobileOpen) onClose();
  }, [desktop, mobileOpen, onClose]);
  const navigate = useNavigate();
  const location = useLocation();
  const { role, organization } = useAuth();

  const visibleMenuItems = menuItems.filter((item) => {
    if (!organization) {
      return item.path === "/organization";
    }

    if (!item.canAccess) {
      return true;
    }

    return item.canAccess(role);
  });

  const content = (
    <>
      <Toolbar>
        <Typography
          variant="h6"
          noWrap
          component="div"
          sx={{ fontWeight: "bold", color: "primary.main" }}
        >
          VegyFresh
        </Typography>
      </Toolbar>
      <Divider />
      <Box sx={{ overflow: "auto" }}>
        <List>
          {visibleMenuItems.map((item) => {
            const isSelected = location.pathname.startsWith(item.path);
            return (
              <ListItem key={item.text} disablePadding>
                <ListItemButton
                  selected={isSelected}
                  onClick={() => {
                    onClose();
                    void navigate({ to: item.path });
                  }}
                  aria-current={isSelected ? "page" : undefined}
                  sx={{
                    "&.Mui-selected": {
                      backgroundColor: "primary.main",
                      color: "primary.contrastText",
                      "& .MuiListItemIcon-root": {
                        color: "primary.contrastText",
                      },
                    },
                    "&.Mui-selected:hover": {
                      backgroundColor: "primary.dark",
                    },
                  }}
                >
                  <ListItemIcon
                    sx={{ color: isSelected ? "inherit" : "text.secondary" }}
                  >
                    {item.icon}
                  </ListItemIcon>
                  <ListItemText primary={item.text} />
                </ListItemButton>
              </ListItem>
            );
          })}
        </List>
      </Box>
    </>
  );

  return (
    <>
      <Drawer
        variant="permanent"
        sx={{
          display: { xs: "none", md: "block" },
          width: drawerWidth,
          flexShrink: 0,
          "& .MuiDrawer-paper": { width: drawerWidth, boxSizing: "border-box" },
        }}
      >
        <Box component="nav" aria-label="Navegación principal">{content}</Box>
      </Drawer>
      <Drawer
        variant="temporary"
        open={mobileOpen && !desktop}
        onClose={onClose}
        sx={{
          display: { xs: "block", md: "none" },
          "& .MuiDrawer-paper": { width: drawerWidth, maxWidth: "85vw", boxSizing: "border-box" },
        }}
      >
        <Box component="nav" id="mobile-navigation" aria-label="Navegación móvil">{content}</Box>
      </Drawer>
    </>
  );
}
