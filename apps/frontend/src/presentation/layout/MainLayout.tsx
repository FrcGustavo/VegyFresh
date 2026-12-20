import { Box, AppBar, Toolbar, IconButton, Tooltip, Chip } from "@mui/material";
import { Logout, Menu } from "@mui/icons-material";
import { useState, type ReactNode } from "react";
import Sidebar from "./Sidebar";
import { useAuth } from "@/auth/useAuth";

export default function MainLayout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
  };

  return (
    <Box sx={{ display: "flex" }}>
      <AppBar
        position="fixed"
        color="default"
        sx={{
          zIndex: (theme) => ({ xs: theme.zIndex.appBar, md: theme.zIndex.drawer + 1 }),
          color: "text.primary",
          borderBottom: "1px solid",
          borderColor: "divider",
        }}
        elevation={0}
      >
        <Toolbar sx={{ justifyContent: "space-between" }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <IconButton
              aria-label="Abrir navegación"
              aria-expanded={mobileOpen}
              aria-controls={mobileOpen ? "mobile-navigation" : undefined}
              onClick={() => setMobileOpen(true)}
              sx={{ display: { xs: "inline-flex", md: "none" } }}
            >
              <Menu />
            </IconButton>
            <Box sx={{ fontWeight: 600, fontSize: "1.2rem", color: "text.primary" }}>
              VegyFresh
            </Box>
          </Box>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            {user && (
              <Chip
                label={user.email}
                size="small"
                sx={{
                  display: { xs: "none", sm: "inline-flex" },
                  bgcolor: "action.selected",
                  color: "text.primary",
                  fontSize: "0.85rem",
                }}
              />
            )}
            {user && (
              <Tooltip title="Cerrar sesión">
                <IconButton
                  color="inherit"
                  aria-label="Cerrar sesión"
                  onClick={() => {
                    void handleLogout();
                  }}
                  size="small"
                >
                  <Logout fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
          </Box>
        </Toolbar>
      </AppBar>
      <Sidebar mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          p: 3,
          px: { xs: 1, sm: 2, lg: 3 },
          minWidth: 0,
          pt: { xs: "calc(56px + 16px)", sm: "calc(64px + 24px)" },
          bgcolor: "background.default",
          minHeight: "100vh",
        }}
      >
        <Box>
          {children}
        </Box>
      </Box>
    </Box>
  );
}
