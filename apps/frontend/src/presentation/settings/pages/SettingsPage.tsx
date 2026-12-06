import {
  Box,
  FormControl,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Typography,
} from "@mui/material";
import { Button } from "@mui/material";
import { useNavigate } from "@tanstack/react-router";
import { useAuth } from "@/auth/useAuth";
import { canAccessOrganizationResource, canAccessUsersResource } from "@/domain/auth/authorization";
import {
  useThemePreferenceStore,
  type ThemePreference,
} from "@/infrastructure/preferences/useThemePreferenceStore";
import { WhatsappOrderSettings } from "./WhatsappOrderSettings";

export default function SettingsPage() {
  const navigate = useNavigate();
  const { organization, role, user } = useAuth();
  const themePreference = useThemePreferenceStore(
    (state) => state.themePreference,
  );
  const setThemePreference = useThemePreferenceStore(
    (state) => state.setThemePreference,
  );

  return (
    <Box sx={{ p: 2 }}>
      <Typography variant="h5" gutterBottom>
        Configuración
      </Typography>

      <Paper sx={{ p: 2, maxWidth: 420 }}>
        <FormControl fullWidth size="small">
          <InputLabel id="settings-theme-mode-select-label">Tema</InputLabel>
          <Select
            labelId="settings-theme-mode-select-label"
            value={themePreference}
            label="Tema"
            onChange={(event) =>
              setThemePreference(event.target.value as ThemePreference)
            }
          >
            <MenuItem value="light">Claro</MenuItem>
            <MenuItem value="dark">Oscuro</MenuItem>
            <MenuItem value="system">Sistema</MenuItem>
          </Select>
        </FormControl>
      </Paper>

      <Paper sx={{ p: 2, maxWidth: 420, mt: 2 }}>
        <Typography variant="subtitle1" gutterBottom>
          Organización
        </Typography>
        <Button variant="contained" onClick={() => navigate({ to: "/organization" })}>
          Editar organización
        </Button>
      </Paper>
      {organization && user && canAccessOrganizationResource(role) && (
        <WhatsappOrderSettings
          key={`${organization.id}:${user.id}`}
          organizationId={organization.id}
          user={user}
          canListUsers={canAccessUsersResource(role)}
        />
      )}
    </Box>
  );
}
